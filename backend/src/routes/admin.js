import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  getAdminCredentials,
  hashPassword,
  verifyPassword,
  setAdminCredentials,
  createAdminSession,
  deleteAdminSession,
} from '../db/index.js';
import { ADMIN_COOKIE, getCookie, isAdminRequest } from '../middleware/requireAdmin.js';

const router = Router();

export const ADMIN_SESSION_SECONDS = 7 * 24 * 60 * 60;

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts — try again later' },
});

function setAuthCookie(res, token, req) {
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: req.secure,
    sameSite: 'strict',
    maxAge: ADMIN_SESSION_SECONDS * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie(ADMIN_COOKIE, { path: '/' });
}

// GET /api/admin/status
router.get('/status', (req, res) => {
  const config = getAdminCredentials();
  res.json({
    loggedIn: isAdminRequest(req),
    hasPassword: !!(config?.admin_password_hash),
  });
});

// POST /api/admin/setup - Create admin credentials (only when none exist)
router.post('/setup', loginLimiter, async (req, res) => {
  const config = getAdminCredentials();
  if (config?.admin_password_hash) {
    return res.status(403).json({ error: 'Admin credentials already set' });
  }

  const { username, password } = req.body;
  if (!username || typeof username !== 'string' || username.trim().length < 1) {
    return res.status(400).json({ error: 'Username is required' });
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  try {
    const hash = await hashPassword(password);
    // Hashing is async: re-check so two simultaneous setups can't both succeed
    if (getAdminCredentials()?.admin_password_hash) {
      return res.status(403).json({ error: 'Admin credentials already set' });
    }
    setAdminCredentials(username.trim(), hash);

    setAuthCookie(res, createAdminSession(ADMIN_SESSION_SECONDS), req);

    res.json({ message: 'Admin account created' });
  } catch (err) {
    console.error('Admin setup failed:', err);
    res.status(500).json({ error: 'Failed to create admin account' });
  }
});

// POST /api/admin/login
router.post('/login', loginLimiter, async (req, res) => {
  const config = getAdminCredentials();
  if (!config?.admin_password_hash) {
    return res.status(400).json({ error: 'No admin account configured' });
  }

  const { username, password } = req.body;
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  try {
    const usernameMatch = config.admin_username === username.trim();
    const passwordMatch = await verifyPassword(password, config.admin_password_hash);

    if (!usernameMatch || !passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    setAuthCookie(res, createAdminSession(ADMIN_SESSION_SECONDS), req);

    res.json({ message: 'Logged in' });
  } catch (err) {
    console.error('Admin login failed:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/admin/logout
router.post('/logout', (req, res) => {
  const token = getCookie(req, ADMIN_COOKIE);
  if (token) deleteAdminSession(token);
  clearAuthCookie(res);
  res.json({ message: 'Logged out' });
});

export default router;
