import { getPlexConfig, replaceMovies } from '../db/index.js';
import { fetchAllMovies, fetchPlayCounts } from './plex.js';

let state = { status: 'idle', count: null, error: null };
let requested = 0;

export const getSyncState = () => state;

/** Start a sync in the background. Progress is reported by getSyncState(). */
export function startSync() {
  const run = ++requested;
  state = { status: 'running', count: null, error: null };
  return sync(run);
}

async function sync(run) {
  try {
    const { server_url, auth_token, library_section_id } = getPlexConfig();
    const movies = await fetchAllMovies(server_url, auth_token, library_section_id);
    try {
      const plays = await fetchPlayCounts(server_url, auth_token, library_section_id);
      for (const movie of movies) movie.plays = plays.get(movie.plex_rating_key) || 0;
    } catch (err) {
      // Only used to wear out the boxes, so carry on with the counts from last time
      console.error('Could not get play counts:', err.message);
    }
    if (run !== requested) return; // a newer sync (e.g. another library) took over
    // Don't wipe a good cache because of an odd empty reply
    if (movies.length === 0) throw new Error('Plex returned no movies for this library');
    replaceMovies(movies);
    state = { status: 'done', count: movies.length, error: null };
    console.log(`Synced ${movies.length} movies`);
  } catch (err) {
    if (run !== requested) return;
    console.error('Library sync failed:', err.message);
    state = { status: 'error', count: null, error: err.message };
  }
}

const SYNC_HOUR = 4; // local time, so set TZ in Docker

/** The next time it is SYNC_HOUR o'clock after `now`. */
export function nextNightlySync(now = new Date()) {
  const next = new Date(now);
  next.setHours(SYNC_HOUR, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

/** Sync every night, so new movies turn up without anyone pressing the button. */
export function startNightlySync() {
  setTimeout(() => {
    if (getPlexConfig()?.library_section_id && state.status !== 'running') startSync();
    startNightlySync();
  }, nextNightlySync() - Date.now());
}
