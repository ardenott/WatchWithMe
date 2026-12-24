// Which users have a live socket. In memory only: sockets reconnect after a restart.
const sockets = new Map(); // userId -> Set of socket ids

const GRACE_SECONDS = parseInt(process.env.PRESENCE_GRACE_SECONDS || '180');
const BOOTED_AT = Math.floor(Date.now() / 1000);

export function connect(userId, socketId) {
  if (!sockets.has(userId)) sockets.set(userId, new Set());
  sockets.get(userId).add(socketId);
}

export function disconnect(userId, socketId) {
  const ids = sockets.get(userId);
  ids?.delete(socketId);
  if (ids?.size === 0) sockets.delete(userId);
}

export const isOnline = (userId) => sockets.has(userId);

/**
 * Online, or gone only briefly (locked phone, reload, server restart).
 */
export function isPresent(user) {
  if (isOnline(user.id)) return true;
  const lastSeen = Math.max(user.last_seen_at || 0, BOOTED_AT);
  return Date.now() / 1000 - lastSeen < GRACE_SECONDS;
}
