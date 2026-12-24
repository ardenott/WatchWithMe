import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { randomUUID, scrypt, randomBytes, timingSafeEqual, createHash } from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(scrypt);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '../../../data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'watchwithme.db');
let db;

export function getDb() {
  return db;
}

export function initDatabase() {
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS plex_config (
      id INTEGER PRIMARY KEY,
      client_id TEXT NOT NULL,
      auth_token TEXT,
      server_url TEXT,
      machine_identifier TEXT,
      server_name TEXT,
      library_section_id TEXT,
      admin_username TEXT,
      admin_password_hash TEXT,
      admin_session_token TEXT,
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS movies_cache (
      id INTEGER PRIMARY KEY,
      plex_rating_key TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      year INTEGER,
      summary TEXT,
      tagline TEXT,
      rating REAL,
      audience_rating REAL,
      content_rating TEXT,
      duration INTEGER,
      studio TEXT,
      thumb TEXT,
      art TEXT,
      genres TEXT DEFAULT '[]',
      directors TEXT DEFAULT '[]',
      writers TEXT DEFAULT '[]',
      actors TEXT DEFAULT '[]',
      countries TEXT DEFAULT '[]',
      view_count INTEGER DEFAULT 0,
      available INTEGER DEFAULT 1,
      cached_at INTEGER DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      status TEXT DEFAULT 'waiting',
      movie_order TEXT DEFAULT '[]',
      filter_config TEXT DEFAULT '{}',
      match_percentage REAL DEFAULT 1.0,
      matched_movie_key TEXT,
      matched_at INTEGER,
      total_movies INTEGER DEFAULT 0,
      last_activity_at INTEGER DEFAULT (strftime('%s', 'now')),
      matched_movie TEXT,
      next_code TEXT,
      owner_user_id INTEGER -- users.id, or NULL for the admin
    );

    CREATE TABLE IF NOT EXISTS session_users (
      id INTEGER PRIMARY KEY,
      session_id INTEGER NOT NULL,
      user_token TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      socket_id TEXT,
      joined_at INTEGER DEFAULT (strftime('%s', 'now')),
      is_admin INTEGER DEFAULT 0,
      current_index INTEGER DEFAULT 0,
      last_seen_at INTEGER,
      left_at INTEGER,
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE TABLE IF NOT EXISTS swipes (
      id INTEGER PRIMARY KEY,
      session_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      movie_plex_key TEXT NOT NULL,
      liked INTEGER NOT NULL,
      swiped_at INTEGER DEFAULT (strftime('%s', 'now')),
      UNIQUE(session_id, user_id, movie_plex_key),
      FOREIGN KEY (session_id) REFERENCES sessions(id),
      FOREIGN KEY (user_id) REFERENCES session_users(id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      plex_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      blocked INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s', 'now')),
      last_login_at INTEGER,
      server_token TEXT, -- only valid for this Plex server, not the person's account
      watched_synced_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS user_watched (
      user_id INTEGER NOT NULL,
      movie_key TEXT NOT NULL,
      PRIMARY KEY (user_id, movie_key),
      FOREIGN KEY (user_id) REFERENCES users(id)
    ) WITHOUT ROWID;

    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
  `);

  // Migrate existing databases
  for (const col of [
    'ALTER TABLE movies_cache ADD COLUMN view_count INTEGER DEFAULT 0',
    'ALTER TABLE plex_config ADD COLUMN admin_username TEXT',
    'ALTER TABLE plex_config ADD COLUMN admin_password_hash TEXT',
    'ALTER TABLE plex_config ADD COLUMN admin_session_token TEXT',
    'ALTER TABLE sessions ADD COLUMN last_activity_at INTEGER',
    'ALTER TABLE movies_cache ADD COLUMN available INTEGER DEFAULT 1',
    'ALTER TABLE movies_cache ADD COLUMN added_at INTEGER',
    'ALTER TABLE movies_cache ADD COLUMN plays INTEGER',
    'ALTER TABLE sessions ADD COLUMN matched_movie TEXT',
    'ALTER TABLE sessions ADD COLUMN next_code TEXT',
    'ALTER TABLE sessions ADD COLUMN owner_user_id INTEGER',
    'ALTER TABLE users ADD COLUMN server_token TEXT',
    'ALTER TABLE users ADD COLUMN watched_synced_at INTEGER',
    'ALTER TABLE session_users ADD COLUMN last_seen_at INTEGER',
    'ALTER TABLE session_users ADD COLUMN left_at INTEGER',
  ]) {
    try {
      db.exec(col);
    } catch (err) {
      if (!/duplicate column name/i.test(err.message)) throw err;
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_movies_thumb ON movies_cache(thumb);
    CREATE INDEX IF NOT EXISTS idx_session_users_session ON session_users(session_id);
  `);

  const existing = db.prepare('SELECT id FROM plex_config WHERE id = 1').get();
  if (!existing) {
    const clientId = randomUUID();
    db.prepare('INSERT INTO plex_config (id, client_id) VALUES (1, ?)').run(clientId);
  }

  console.log(`Database initialized at ${DB_PATH}`);
  return db;
}

// --- Plex Config ---
export function getPlexConfig() {
  return db.prepare('SELECT * FROM plex_config WHERE id = 1').get();
}

export function updatePlexConfig(fields) {
  const sets = Object.keys(fields).map(k => `${k} = ?`).join(', ');
  const values = Object.values(fields);
  db.prepare(`UPDATE plex_config SET ${sets}, updated_at = strftime('%s', 'now') WHERE id = 1`).run(...values);
}

// --- Admin Auth ---
export function getAdminCredentials() {
  return db.prepare('SELECT admin_username, admin_password_hash FROM plex_config WHERE id = 1').get();
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scryptAsync(password, salt, 64);
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = await scryptAsync(password, salt, 64);
  return timingSafeEqual(Buffer.from(hash, 'hex'), candidate);
}

export function setAdminCredentials(username, passwordHash) {
  db.prepare('UPDATE plex_config SET admin_username = ?, admin_password_hash = ? WHERE id = 1').run(username, passwordHash);
}

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Each signed-in device gets its own session, so signing in on one device
// does not sign out another.
export function createAdminSession(ttlSeconds) {
  const token = randomBytes(32).toString('hex');
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)').run(hashToken(token), now + ttlSeconds);
  return token;
}

export function isValidAdminSession(token) {
  if (!token) return false;
  return !!db.prepare('SELECT 1 FROM admin_sessions WHERE token_hash = ? AND expires_at > ?')
    .get(hashToken(token), Math.floor(Date.now() / 1000));
}

export function deleteAdminSession(token) {
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(token));
}

// --- Plex Users ---
export function upsertUser(plexId, name) {
  return db.prepare(`
    INSERT INTO users (plex_id, name, last_login_at) VALUES (?, ?, strftime('%s', 'now'))
    ON CONFLICT(plex_id) DO UPDATE SET name = excluded.name, last_login_at = excluded.last_login_at
    RETURNING *
  `).get(plexId, name);
}

export function getUser(userId) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

export function setServerToken(userId, token) {
  db.prepare('UPDATE users SET server_token = ? WHERE id = ?').run(token, userId);
}

/** Forget the Plex tokens of anyone who is no longer signed in anywhere. */
function dropUnusedTokens() {
  db.prepare('UPDATE users SET server_token = NULL WHERE id NOT IN (SELECT user_id FROM user_sessions)').run();
}

export const setWatched = (userId, movieKeys) => db.transaction(() => {
  db.prepare('DELETE FROM user_watched WHERE user_id = ?').run(userId);
  const insert = db.prepare('INSERT OR IGNORE INTO user_watched (user_id, movie_key) VALUES (?, ?)');
  for (const key of movieKeys) insert.run(userId, key);
  db.prepare("UPDATE users SET watched_synced_at = strftime('%s', 'now') WHERE id = ?").run(userId);
})();

export function getUsers() {
  return db.prepare(`
    SELECT u.id, u.name, u.blocked, u.last_login_at,
      (SELECT COUNT(*) FROM sessions s WHERE s.owner_user_id = u.id) AS session_count
    FROM users u ORDER BY u.name COLLATE NOCASE
  `).all().map(u => ({ ...u, blocked: u.blocked === 1 }));
}

export const setUserBlocked = (userId, blocked) => db.transaction(() => {
  db.prepare('UPDATE users SET blocked = ? WHERE id = ?').run(blocked ? 1 : 0, userId);
  if (blocked) db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId);
  dropUnusedTokens();
})();

export function createUserSession(userId, ttlSeconds) {
  const token = randomBytes(32).toString('hex');
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM user_sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(hashToken(token), userId, now + ttlSeconds);
  dropUnusedTokens();
  return token;
}

export function getUserBySession(token) {
  return db.prepare(`
    SELECT u.* FROM user_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.blocked = 0
  `).get(hashToken(token), Math.floor(Date.now() / 1000));
}

export function deleteUserSession(token) {
  db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(hashToken(token));
  dropUnusedTokens();
}

/** Sign out all Plex users, e.g. because access depended on a server no longer in use. */
export function deleteAllUserSessions() {
  db.transaction(() => {
    db.prepare('DELETE FROM user_sessions').run();
    // Movie IDs belong to one server, so watch history can't carry over either
    db.prepare('DELETE FROM user_watched').run();
    db.prepare('UPDATE users SET server_token = NULL, watched_synced_at = NULL').run();
  })();
}

// --- Movies Cache ---
/**
 * Replace the active library with `movies`. Titles no longer in Plex are marked
 * unavailable rather than deleted, so running sessions and history still resolve.
 */
export function replaceMovies(movies) {
  db.transaction(() => {
    db.prepare('UPDATE movies_cache SET available = 0').run();
    upsertMovies(movies);
  })();
}

export function upsertMovies(movies) {
  const stmt = db.prepare(`
    INSERT INTO movies_cache (
      plex_rating_key, title, year, summary, tagline, rating, audience_rating,
      content_rating, duration, studio, thumb, art, genres, directors,
      writers, actors, countries, view_count, added_at, plays, cached_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%s', 'now'))
    ON CONFLICT(plex_rating_key) DO UPDATE SET
      title = excluded.title, year = excluded.year, summary = excluded.summary,
      tagline = excluded.tagline, rating = excluded.rating,
      audience_rating = excluded.audience_rating,
      content_rating = excluded.content_rating, duration = excluded.duration,
      studio = excluded.studio, thumb = excluded.thumb, art = excluded.art,
      genres = excluded.genres, directors = excluded.directors,
      writers = excluded.writers, actors = excluded.actors,
      countries = excluded.countries, view_count = excluded.view_count,
      added_at = excluded.added_at, plays = COALESCE(excluded.plays, plays),
      available = 1,
      cached_at = strftime('%s', 'now')
  `);
  const insertMany = db.transaction((movies) => {
    for (const m of movies) {
      stmt.run(
        m.plex_rating_key, m.title, m.year, m.summary, m.tagline,
        m.rating, m.audience_rating, m.content_rating, m.duration, m.studio,
        m.thumb, m.art, m.genres, m.directors, m.writers, m.actors, m.countries,
        m.view_count ?? 0, m.added_at ?? null, m.plays ?? null
      );
    }
  });
  insertMany(movies);
}

/** "Watched" means by `userId`, or by the admin when that is null. */
function buildMovieQuery(columns, filters, userId) {
  let query = `SELECT ${columns} FROM movies_cache WHERE available = 1`;
  const params = [];

  if (filters.genres && filters.genres.length > 0) {
    const genreConditions = filters.genres.map(() => `genres LIKE ?`).join(' OR ');
    query += ` AND (${genreConditions})`;
    filters.genres.forEach(g => params.push(`%"${g}"%`));
  }
  if (filters.decades && filters.decades.length > 0) {
    const clauses = [];
    for (const d of filters.decades) {
      const startYear = parseInt(d);
      if (startYear === 1940) {
        clauses.push('year < 1950');
      } else {
        clauses.push('(year >= ? AND year < ?)');
        params.push(startYear, startYear + 10);
      }
    }
    query += ` AND (${clauses.join(' OR ')})`;
  }
  if (filters.excludeWatched && userId) {
    query += ' AND plex_rating_key NOT IN (SELECT movie_key FROM user_watched WHERE user_id = ?)';
    params.push(userId);
  } else if (filters.excludeWatched) {
    query += ` AND (view_count = 0 OR view_count IS NULL)`;
  }
  if (filters.minRating) {
    query += ` AND COALESCE(rating, audience_rating) >= ?`;
    params.push(parseFloat(filters.minRating));
  }
  if (filters.contentRatings && filters.contentRatings.length > 0) {
    query += ` AND content_rating IN (${filters.contentRatings.map(() => '?').join(',')})`;
    params.push(...filters.contentRatings);
  }

  return { query, params };
}

export function getMovies(filters = {}, userId = null) {
  const { query, params } = buildMovieQuery('*', filters, userId);
  return db.prepare(query).all(...params);
}

export function countMovies(filters = {}, userId = null) {
  const { query, params } = buildMovieQuery('COUNT(*) AS count', filters, userId);
  return db.prepare(query).get(...params).count;
}

export function isKnownImage(imagePath) {
  return !!db.prepare('SELECT 1 FROM movies_cache WHERE thumb = ? LIMIT 1').get(imagePath);
}

export function getMovieByKey(key) {
  return db.prepare('SELECT * FROM movies_cache WHERE plex_rating_key = ?').get(key);
}

export function getMoviesLastCached() {
  const row = db.prepare('SELECT MAX(cached_at) as last FROM movies_cache').get();
  return row?.last || 0;
}

export function getDistinctGenres() {
  const movies = db.prepare('SELECT genres FROM movies_cache WHERE available = 1').all();
  const genreSet = new Set();
  for (const m of movies) {
    try {
      JSON.parse(m.genres).forEach(g => genreSet.add(g));
    } catch {}
  }
  return [...genreSet].sort();
}

export function getDistinctContentRatings() {
  const rows = db.prepare('SELECT DISTINCT content_rating FROM movies_cache WHERE available = 1 AND content_rating IS NOT NULL').all();
  return rows.map(r => r.content_rating).filter(Boolean).sort();
}

// --- Sessions ---
export function createSession(code, filterConfig, matchPercentage, ownerUserId = null) {
  const result = db.prepare(`
    INSERT INTO sessions (code, filter_config, match_percentage, owner_user_id)
    VALUES (?, ?, ?, ?)
  `).run(code, JSON.stringify(filterConfig), matchPercentage, ownerUserId);
  return result.lastInsertRowid;
}

export function getSession(code) {
  return db.prepare('SELECT * FROM sessions WHERE code = ?').get(code);
}

/** One account's sessions. A null owner means the admin. */
export function getSessionsByOwner(ownerUserId) {
  return db.prepare('SELECT * FROM sessions WHERE owner_user_id IS ? ORDER BY created_at DESC, id DESC LIMIT 100').all(ownerUserId);
}

export function updateSession(code, fields) {
  const sets = Object.keys(fields).map(k => `${k} = ?`).join(', ');
  const values = Object.values(fields);
  db.prepare(`UPDATE sessions SET ${sets} WHERE code = ?`).run(...values, code);
}

export function touchSession(code) {
  db.prepare(`UPDATE sessions SET last_activity_at = strftime('%s', 'now') WHERE code = ?`).run(code);
}

export function getLiveSessions() {
  return db.prepare("SELECT * FROM sessions WHERE status IN ('waiting', 'active')").all();
}

export function getExpiredSessions(timeoutSeconds) {
  const cutoff = Math.floor(Date.now() / 1000) - timeoutSeconds;
  return db.prepare(`
    SELECT code FROM sessions
    WHERE status IN ('waiting', 'active')
    AND (last_activity_at IS NULL OR last_activity_at < ?)
  `).all(cutoff);
}

// --- Session Users ---
export function createSessionUser(sessionId, name, userToken, isAdmin = 0) {
  const result = db.prepare(`
    INSERT INTO session_users (session_id, name, user_token, is_admin, last_seen_at)
    VALUES (?, ?, ?, ?, strftime('%s', 'now'))
  `).run(sessionId, name, userToken, isAdmin ? 1 : 0);
  return result.lastInsertRowid;
}

export function getSessionUser(userToken) {
  return db.prepare('SELECT * FROM session_users WHERE user_token = ? AND left_at IS NULL').get(userToken);
}

export function getSessionUsers(sessionId) {
  return db.prepare('SELECT * FROM session_users WHERE session_id = ? AND left_at IS NULL').all(sessionId);
}

export function updateSessionUser(userToken, fields) {
  const sets = Object.keys(fields).map(k => `${k} = ?`).join(', ');
  const values = Object.values(fields);
  db.prepare(`UPDATE session_users SET ${sets} WHERE user_token = ?`).run(...values, userToken);
}

export function touchUser(userId) {
  db.prepare("UPDATE session_users SET last_seen_at = strftime('%s', 'now') WHERE id = ?").run(userId);
}

// --- Swipes ---
export const recordSwipe = (sessionId, user, movieKey, liked, index) => db.transaction(() => {
  db.prepare(`
    INSERT INTO swipes (session_id, user_id, movie_plex_key, liked)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(session_id, user_id, movie_plex_key) DO UPDATE SET liked = excluded.liked
  `).run(sessionId, user.id, movieKey, liked ? 1 : 0);
  db.prepare('UPDATE session_users SET current_index = MAX(current_index, ?) WHERE id = ?').run(index + 1, user.id);
})();

export const undoSwipe = (sessionId, user, movieKey) => db.transaction(() => {
  db.prepare('DELETE FROM swipes WHERE session_id = ? AND user_id = ? AND movie_plex_key = ?').run(sessionId, user.id, movieKey);
  db.prepare('UPDATE session_users SET current_index = current_index - 1 WHERE id = ?').run(user.id);
})();

/** Every like in the session from people who haven't left. */
export function getLikes(sessionId) {
  return db.prepare(`
    SELECT s.movie_plex_key AS movieKey, u.id AS userId, u.name
    FROM swipes s JOIN session_users u ON u.id = s.user_id
    WHERE s.session_id = ? AND s.liked = 1 AND u.left_at IS NULL
    ORDER BY u.id
  `).all(sessionId);
}
