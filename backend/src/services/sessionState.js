import {
  getLikes,
  getLiveSessions,
  getMovieByKey,
  getPlexConfig,
  getSession,
  getSessionUsers,
  updateSession,
} from '../db/index.js';
import { getIo } from '../socket/index.js';
import { toMovie } from '../utils/movie.js';
import { isOnline, isPresent } from './presence.js';

const MIN_LIKES = 2;
const MAX_RESULTS = 10;

export function emit(code, event, payload = {}) {
  getIo()?.to(`session:${code}`).emit(event, payload);
}

const hasFinished = (session, user) =>
  session.status !== 'waiting' && user.current_index >= session.total_movies;

/**
 * People whose agreement is needed: everyone present, plus anyone who swiped the
 * whole deck and then put their phone down. Others rejoin the vote on return.
 */
const isVoting = (session, user) => hasFinished(session, user) || isPresent(user);

export function describeUsers(session) {
  return getSessionUsers(session.id).map(u => ({
    id: u.id,
    name: u.name,
    isAdmin: u.is_admin === 1,
    joinedAt: u.joined_at,
    online: isOnline(u.id),
    voting: isVoting(session, u),
    finished: hasFinished(session, u),
  }));
}

export function broadcastUsers(code) {
  const session = getSession(code);
  if (session) emit(code, 'session:users', { users: describeUsers(session) });
}

export function likesRequired(voterCount, matchPercentage) {
  // The epsilon keeps float error (e.g. 0.7 * 10) from rounding up an extra vote
  return Math.max(MIN_LIKES, Math.ceil(voterCount * matchPercentage - 1e-9));
}

export function findMatch(session) {
  const voters = new Set(
    getSessionUsers(session.id).filter(u => isVoting(session, u)).map(u => u.id)
  );
  const required = likesRequired(voters.size, session.match_percentage);

  const counts = new Map();
  for (const like of getLikes(session.id)) {
    if (voters.has(like.userId)) counts.set(like.movieKey, (counts.get(like.movieKey) || 0) + 1);
  }
  return JSON.parse(session.movie_order).find(key => counts.get(key) >= required) || null;
}

/** End the session on `movieKey` and tell everyone. Returns the match. */
export function setMatch(session, movieKey, { picked = false } = {}) {
  const { machine_identifier: serverId } = getPlexConfig();
  const match = {
    ...toMovie(getMovieByKey(movieKey)),
    likedBy: getLikes(session.id).filter(l => l.movieKey === movieKey).map(l => l.name),
    picked, // chosen by the host rather than matched
    plexUrl: serverId
      ? `https://app.plex.tv/desktop/#!/server/${serverId}/details?key=${encodeURIComponent(`/library/metadata/${movieKey}`)}`
      : null,
  };
  // Snapshot the movie so history survives library or server changes
  updateSession(session.code, {
    status: 'matched',
    matched_movie_key: movieKey,
    matched_movie: JSON.stringify(match),
    matched_at: Math.floor(Date.now() / 1000),
  });
  emit(session.code, 'session:match', { movie: match });
  return match;
}

/** Declare a match if one now exists. Safe to call at any time. */
export function evaluateMatch(code) {
  const session = getSession(code);
  if (session?.status !== 'active') return null;
  const key = findMatch(session);
  return key ? setMatch(session, key) : null;
}

export function getMatchedMovie(session) {
  if (session.matched_movie) return JSON.parse(session.matched_movie);
  return session.matched_movie_key ? toMovie(getMovieByKey(session.matched_movie_key)) : null;
}

/** Most-liked movies, best first; ties keep deck order. */
export function getResults(session) {
  const likedBy = new Map();
  for (const { movieKey, name } of getLikes(session.id)) {
    if (!likedBy.has(movieKey)) likedBy.set(movieKey, []);
    likedBy.get(movieKey).push(name);
  }
  return JSON.parse(session.movie_order)
    .filter(key => likedBy.has(key))
    .sort((a, b) => likedBy.get(b).length - likedBy.get(a).length)
    .slice(0, MAX_RESULTS)
    .map(key => ({ ...toMovie(getMovieByKey(key)), likedBy: likedBy.get(key) }));
}

export function endSession(code, reason) {
  updateSession(code, { status: 'ended' });
  emit(code, 'session:ended', { reason });
}

export function endAllSessions() {
  for (const { code } of getLiveSessions()) endSession(code, 'library');
}
