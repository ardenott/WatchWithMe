import { Router } from 'express';
import { randomInt, randomUUID } from 'crypto';
import { rateLimit } from 'express-rate-limit';
import { getAccountFor, requireAccount } from '../middleware/account.js';
import {
  createSession,
  getSession,
  getSessionsByOwner,
  getUser,
  updateSession,
  touchSession,
  touchUser,
  createSessionUser,
  getSessionUser,
  getSessionUsers,
  updateSessionUser,
  recordSwipe,
  undoSwipe,
  getLikes,
  getMovies,
  getMovieByKey,
  getPlexConfig,
} from '../db/index.js';
import {
  broadcastUsers,
  describeUsers,
  emit,
  endSession,
  evaluateMatch,
  getMatchedMovie,
  getResults,
  setMatch,
} from '../services/sessionState.js';
import { sanitizeFilters } from '../utils/filters.js';
import { toMovie } from '../utils/movie.js';

const router = Router();

const MAX_NAME = 30;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode() {
  return Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const cleanName = (name) => (typeof name === 'string' ? name.trim().slice(0, MAX_NAME) : '');

// Codes are short, so limit how fast someone without a token can guess them
const guestLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => !!req.user || req.isOwner,
  message: { error: 'Too many requests — slow down' },
});

// Resolve the caller and session for every /:code route
router.param('code', (req, res, next, code) => {
  const session = getSession(code.toUpperCase());
  const account = getAccountFor(req);
  req.isOwner = !!session && !!account && session.owner_user_id === account.userId;
  const user = getSessionUser(req.get('X-User-Token') || '');
  if (session && user?.session_id === session.id) req.user = user;

  guestLimiter(req, res, (err) => {
    if (err) return next(err);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    req.session = session;
    next();
  });
});

function requireMember(req, res, next) {
  if (!req.user) return res.status(403).json({ error: 'Not in this session' });
  next();
}

function requireHost(req, res, next) {
  if (!req.user?.is_admin) return res.status(403).json({ error: 'Only the host can do that' });
  next();
}

function requireActive(req, res, next) {
  if (req.session.status !== 'active') {
    return res.status(409).json({
      error: 'This session is not running',
      status: req.session.status,
      matchedMovie: getMatchedMovie(req.session),
    });
  }
  next();
}

const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many new sessions — try again later' },
});

// POST /api/sessions - Create a new session (admin or Plex user)
router.post('/', requireAccount, createLimiter, (req, res) => {
  if (!getPlexConfig()?.auth_token) {
    return res.status(401).json({ error: 'Plex not configured' });
  }

  const { matchPercentage = 1, previousCode, previousToken } = req.body;
  if (typeof matchPercentage !== 'number' || !(matchPercentage > 0 && matchPercentage <= 1)) {
    return res.status(400).json({ error: 'Invalid match threshold' });
  }
  const filterConfig = sanitizeFilters(req.body.filterConfig);
  const { userId: ownerId } = req.account;
  if (filterConfig.excludeWatched && ownerId && getUser(ownerId).watched_synced_at === null) {
    return res.status(400).json({ error: "Your watch history isn't available — turn off Hide watched" });
  }

  let code;
  let attempts = 0;
  do {
    code = generateCode();
    if (++attempts > 100) return res.status(500).json({ error: 'Could not generate unique code' });
  } while (getSession(code));

  const movies = getMovies(filterConfig, ownerId);
  if (movies.length === 0) {
    return res.status(400).json({ error: 'No movies match the selected filters' });
  }
  const movieOrder = shuffleArray(movies.map(m => m.plex_rating_key));

  const sessionId = createSession(code, filterConfig, matchPercentage, ownerId);
  updateSession(code, {
    movie_order: JSON.stringify(movieOrder),
    total_movies: movieOrder.length,
  });

  const userToken = randomUUID();
  const userId = createSessionUser(sessionId, cleanName(req.body.adminName) || 'Host', userToken, true);

  // Bring the previous group along to the new session
  if (typeof previousCode === 'string' && typeof previousToken === 'string') {
    const previous = getSession(previousCode.toUpperCase());
    const host = getSessionUser(previousToken);
    if (previous && host?.is_admin && host.session_id === previous.id
      && ['matched', 'ended'].includes(previous.status)) {
      updateSession(previous.code, { next_code: code });
      emit(previous.code, 'session:next', { code });
    }
  }

  res.json({ code, userToken, userId, totalMovies: movieOrder.length });
});

// GET /api/sessions - The signed-in account's own sessions
router.get('/', requireAccount, (req, res) => {
  const sessions = getSessionsByOwner(req.account.userId).map(s => {
    const movie = getMatchedMovie(s);
    return {
      id: s.id,
      code: s.code,
      status: s.status,
      created_at: s.created_at,
      users: getSessionUsers(s.id).map(u => ({ name: u.name, isAdmin: u.is_admin === 1 })),
      // What it takes to draw the movie's box
      matchedMovie: movie && {
        title: movie.title,
        year: movie.year,
        thumb: movie.thumb,
        genres: movie.genres,
        rating: movie.rating,
        audience_rating: movie.audience_rating,
        added_at: movie.added_at,
        plays: movie.plays,
      },
    };
  });
  res.json({ sessions });
});

// GET /api/sessions/:code - Session info. Names and results are for members only.
router.get('/:code', (req, res) => {
  const { session, user } = req;
  const info = {
    code: session.code,
    status: session.status,
    totalMovies: session.total_movies,
    userCount: getSessionUsers(session.id).length,
  };
  if (!user && !req.isOwner) return res.json(info);

  res.json({
    ...info,
    isOwner: req.isOwner,
    matchPercentage: session.match_percentage,
    users: describeUsers(session),
    matchedMovie: getMatchedMovie(session),
    nextCode: session.next_code,
    me: user ? { id: user.id, name: user.name, isAdmin: user.is_admin === 1, currentIndex: user.current_index } : null,
  });
});

// POST /api/sessions/:code/join - Join a session, before or after it starts
router.post('/:code/join', (req, res) => {
  const { session } = req;
  if (!['waiting', 'active'].includes(session.status)) {
    return res.status(409).json({ error: 'This session has already ended' });
  }
  const name = cleanName(req.body.name);
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const userToken = randomUUID();
  const userId = createSessionUser(session.id, name, userToken, false);
  touchSession(session.code);
  broadcastUsers(session.code);
  res.json({ userToken, userId });
});

// POST /api/sessions/:code/host - Let whoever created it resume as host on another device
router.post('/:code/host', (req, res) => {
  if (!req.isOwner) return res.status(403).json({ error: 'Only the host can do that' });
  const host = getSessionUsers(req.session.id).find(u => u.is_admin === 1);
  if (!host) return res.status(404).json({ error: 'Host not found' });
  res.json({ userToken: host.user_token });
});

// POST /api/sessions/:code/start - Leave the lobby and begin swiping
router.post('/:code/start', requireHost, (req, res) => {
  const { session } = req;
  if (session.status !== 'waiting') return res.status(409).json({ error: 'Session already started' });
  updateSession(session.code, { status: 'active' });
  touchSession(session.code);
  emit(session.code, 'session:started');
  res.json({ status: 'active' });
});

// GET /api/sessions/:code/movies - Get movies for the session (paginated)
router.get('/:code/movies', requireMember, requireActive, (req, res) => {
  const start = Math.max(parseInt(req.query.start) || 0, 0);
  const count = Math.min(Math.max(parseInt(req.query.count) || 20, 1), 50);
  const movieOrder = JSON.parse(req.session.movie_order);

  // One entry per key, always: the client relies on positions lining up
  const movies = movieOrder.slice(start, start + count).map(key =>
    toMovie(getMovieByKey(key)) || { plex_rating_key: key, title: 'No longer available' }
  );
  res.json({ movies, start, total: movieOrder.length, hasMore: start + count < movieOrder.length });
});

// POST /api/sessions/:code/swipe - Record a swipe
router.post('/:code/swipe', requireMember, requireActive, (req, res) => {
  const { session, user } = req;
  const { movieKey, liked } = req.body;
  if (typeof movieKey !== 'string' || typeof liked !== 'boolean') {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const index = JSON.parse(session.movie_order).indexOf(movieKey);
  if (index === -1) return res.status(400).json({ error: 'Movie is not in this session' });
  // Earlier movies are fine (a retry after a lost reply); skipping ahead is not
  if (index > user.current_index) return res.status(409).json({ error: 'Out of order swipe' });

  recordSwipe(session.id, user, movieKey, liked, index);
  touchSession(session.code);
  touchUser(user.id);

  const match = evaluateMatch(session.code);
  if (!match && index + 1 >= session.total_movies) broadcastUsers(session.code);
  res.json({ match });
});

// POST /api/sessions/:code/undo - Take back the last swipe
router.post('/:code/undo', requireMember, requireActive, (req, res) => {
  const { session, user } = req;
  if (user.current_index < 1) return res.status(400).json({ error: 'Nothing to undo' });
  undoSwipe(session.id, user, JSON.parse(session.movie_order)[user.current_index - 1]);
  touchSession(session.code);
  touchUser(user.id);
  if (user.current_index >= session.total_movies) broadcastUsers(session.code);
  res.json({ currentIndex: user.current_index - 1 });
});

// GET /api/sessions/:code/results - Most-liked movies so far
router.get('/:code/results', (req, res) => {
  if (!req.user && !req.isOwner) return res.status(403).json({ error: 'Not in this session' });
  res.json({ results: getResults(req.session) });
});

// POST /api/sessions/:code/pick - Host settles on a liked movie without a match
router.post('/:code/pick', requireHost, requireActive, (req, res) => {
  const { movieKey } = req.body;
  if (!getLikes(req.session.id).some(l => l.movieKey === movieKey)) {
    return res.status(400).json({ error: 'Nobody has liked that movie' });
  }
  res.json({ match: setMatch(req.session, movieKey, { picked: true }) });
});

// POST /api/sessions/:code/leave - Leave for good; no longer counted in votes
router.post('/:code/leave', requireMember, (req, res) => {
  const { session, user } = req;
  if (user.is_admin) return res.status(400).json({ error: 'The host must end the session instead' });
  updateSessionUser(user.user_token, { left_at: Math.floor(Date.now() / 1000) });
  broadcastUsers(session.code);
  evaluateMatch(session.code);
  res.json({ message: 'Left session' });
});

// DELETE /api/sessions/:code - End a session
router.delete('/:code', requireHost, (req, res) => {
  if (['waiting', 'active'].includes(req.session.status)) endSession(req.session.code, 'host');
  res.json({ message: 'Session ended' });
});

export default router;
