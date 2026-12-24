import { getUserBySession } from '../db/index.js';
import { getCookie, isAdminRequest } from './requireAdmin.js';

export const USER_COOKIE = 'watchwithme_user';

/** Who is signed in: { isAdmin: true, userId: null }, { isAdmin: false, userId, name }, or null. */
export function getAccountFor(req) {
  if (isAdminRequest(req)) return { isAdmin: true, userId: null };
  const token = getCookie(req, USER_COOKIE);
  const user = token && getUserBySession(token);
  return user ? { isAdmin: false, userId: user.id, name: user.name } : null;
}

/** The admin or any signed-in Plex user. */
export function requireAccount(req, res, next) {
  req.account = getAccountFor(req);
  if (!req.account) return res.status(401).json({ error: 'Please sign in' });
  next();
}
