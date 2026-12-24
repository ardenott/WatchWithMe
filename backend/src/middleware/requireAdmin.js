import { isValidAdminSession } from '../db/index.js';

export const ADMIN_COOKIE = 'watchwithme_admin';

export function getCookie(req, name) {
  const cookies = req.headers.cookie?.split(';') || [];
  for (const c of cookies) {
    const [k, v] = c.trim().split('=');
    if (k === name) {
      try {
        return decodeURIComponent(v || '');
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function isAdminRequest(req) {
  return isValidAdminSession(getCookie(req, ADMIN_COOKIE));
}

export function requireAdmin(req, res, next) {
  if (!isAdminRequest(req)) return res.status(401).json({ error: 'Authentication required' });
  next();
}
