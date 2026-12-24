import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAdminSession, createUserSession, deleteUserSession, getPlexConfig, getUsers, setUserBlocked } from '../db/index.js';
import { getAccountFor, USER_COOKIE } from '../middleware/account.js';
import { ADMIN_COOKIE, getCookie, requireAdmin } from '../middleware/requireAdmin.js';
import { finishLogin, startLogin } from '../services/userLogin.js';
import { refreshWatched } from '../services/watched.js';
import { ADMIN_SESSION_SECONDS } from './admin.js';

const router = Router();

const LOGIN_COOKIE = 'watchwithme_login';
const USER_SESSION_SECONDS = 30 * 24 * 60 * 60;

const startLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts — try again later' },
});

function setCookie(req, res, name, value, seconds) {
  res.cookie(name, value, { httpOnly: true, secure: req.secure, sameSite: 'strict', maxAge: seconds * 1000, path: '/' });
}

/** The address the browser is using, so Plex returns to it. Never another site. */
function getOrigin(req) {
  try {
    const origin = new URL(req.get('Origin'));
    const isDevServer = process.env.NODE_ENV !== 'production' && origin.origin === 'http://localhost:5173';
    if (origin.host === req.get('host') || isDevServer) return origin.origin;
  } catch {
    // no usable Origin header
  }
  return `${req.protocol}://${req.get('host')}`;
}

// GET /api/account - Who is signed in
router.get('/', (req, res) => {
  res.json({ account: getAccountFor(req) });
});

// POST /api/account/login - Start signing in with Plex
router.post('/login', startLimiter, async (req, res) => {
  if (!getPlexConfig()?.machine_identifier) {
    return res.status(400).json({ error: 'This server is not set up yet' });
  }
  try {
    const { secret, authUrl } = await startLogin(getOrigin(req));
    setCookie(req, res, LOGIN_COOKIE, secret, 10 * 60);
    res.json({ authUrl });
  } catch (err) {
    console.error('Plex sign-in failed to start:', err.message);
    res.status(502).json({ error: 'Could not reach Plex' });
  }
});

// POST /api/account/login/check - Poll until Plex confirms
router.post('/login/check', async (req, res) => {
  try {
    const result = await finishLogin(getCookie(req, LOGIN_COOKIE));
    if (result.status !== 'pending') res.clearCookie(LOGIN_COOKIE, { path: '/' });
    if (result.owner) {
      setCookie(req, res, ADMIN_COOKIE, createAdminSession(ADMIN_SESSION_SECONDS), ADMIN_SESSION_SECONDS);
    } else if (result.user) {
      setCookie(req, res, USER_COOKIE, createUserSession(result.user.id, USER_SESSION_SECONDS), USER_SESSION_SECONDS);
      refreshWatched(result.user.id); // in the background, so it's ready when they need it
    }
    res.json({ status: result.status });
  } catch (err) {
    console.error('Plex sign-in check failed:', err.message);
    res.status(502).json({ error: 'Could not reach Plex' });
  }
});

// POST /api/account/logout
router.post('/logout', (req, res) => {
  const token = getCookie(req, USER_COOKIE);
  if (token) deleteUserSession(token);
  res.clearCookie(USER_COOKIE, { path: '/' });
  res.json({ message: 'Signed out' });
});

// GET /api/account/users - Everyone who has signed in (admin only)
router.get('/users', requireAdmin, (req, res) => {
  res.json({ users: getUsers() });
});

// POST /api/account/users/:id/blocked - Block or unblock someone (admin only)
router.post('/users/:id/blocked', requireAdmin, (req, res) => {
  if (typeof req.body.blocked !== 'boolean') return res.status(400).json({ error: 'Missing required fields' });
  setUserBlocked(Number(req.params.id), req.body.blocked);
  res.json({ users: getUsers() });
});

export default router;
