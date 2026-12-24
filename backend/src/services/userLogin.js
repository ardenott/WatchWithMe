import { randomBytes } from 'crypto';
import { getPlexConfig, setServerToken, upsertUser } from '../db/index.js';
import { buildAuthUrl, checkPin, getAccount, getServers, requestPin } from './plex.js';

const LOGIN_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING = 1000;

// Plex PIN ids are guessable, and whoever checks a PIN gets the login. So the PIN
// stays here, tied to a random secret only the browser that started it has.
const pending = new Map(); // secret -> { pinId, expires }

function prune() {
  const now = Date.now();
  for (const [secret, login] of pending) if (login.expires < now) pending.delete(secret);
  while (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value);
}

export async function startLogin(origin) {
  const { client_id: clientId } = getPlexConfig();
  const pin = await requestPin(clientId);
  prune();
  const secret = randomBytes(32).toString('hex');
  pending.set(secret, { pinId: pin.id, expires: Date.now() + LOGIN_TTL_MS });
  return { secret, authUrl: buildAuthUrl(clientId, pin.code, `${origin}/login?plex=1`) };
}

/**
 * Check on a login. Status is 'expired', 'pending', 'denied' (no access to this
 * Plex server, or blocked), or 'ok' with the account. The person's own Plex token
 * is never stored, only the one Plex issues them for this server, which is what
 * lets us read their watch history.
 */
export async function finishLogin(secret) {
  const login = pending.get(secret);
  if (!login || login.expires < Date.now()) return { status: 'expired' };

  const { client_id: clientId, machine_identifier: serverId } = getPlexConfig();
  const { authToken } = await checkPin(clientId, login.pinId);
  if (!authToken) return { status: 'pending' };

  const [account, servers] = await Promise.all([
    getAccount(clientId, authToken),
    getServers(clientId, authToken),
  ]);
  // Two polls can overlap: only the first to get here may finish the login
  if (!pending.delete(secret)) return { status: 'expired' };

  const server = serverId && servers.find(s => s.clientIdentifier === serverId);
  if (!server) return { status: 'denied' };
  if (server.owned) return { status: 'ok', owner: true };

  const user = upsertUser(String(account.id), account.title || account.username || 'Plex user');
  if (user.blocked) return { status: 'denied' };
  setServerToken(user.id, server.accessToken || null);
  return { status: 'ok', user };
}
