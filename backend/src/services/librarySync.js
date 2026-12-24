import { getPlexConfig, replaceMovies } from '../db/index.js';
import { fetchAllMovies } from './plex.js';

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
