import { getPlexConfig, getUser, setWatched } from '../db/index.js';
import { fetchWatchedKeys } from './plex.js';

const FRESH_SECONDS = 5 * 60;
const running = new Map(); // userId -> promise, so overlapping requests share one fetch

/**
 * Bring a user's watch history up to date from Plex. Returns whether there is
 * any history to use: if Plex can't be reached, an earlier copy still counts.
 */
export async function refreshWatched(userId) {
  const user = getUser(userId);
  if (user.watched_synced_at > Date.now() / 1000 - FRESH_SECONDS) return true;
  if (!user.server_token) return user.watched_synced_at !== null;

  if (!running.has(userId)) {
    running.set(userId, load(userId, user.server_token).finally(() => running.delete(userId)));
  }
  try {
    await running.get(userId);
    return true;
  } catch (err) {
    console.error('Watch history sync failed:', err.message);
    return user.watched_synced_at !== null;
  }
}

async function load(userId, token) {
  const { server_url: serverUrl, library_section_id: sectionId } = getPlexConfig();
  setWatched(userId, await fetchWatchedKeys(serverUrl, token, sectionId));
}
