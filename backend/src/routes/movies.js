import { Router } from 'express';
import {
  countMovies,
  getMoviesLastCached,
  getDistinctGenres,
  getDistinctContentRatings,
  getPlexConfig,
} from '../db/index.js';
import { getSyncState, startSync } from '../services/librarySync.js';
import { sanitizeFilters } from '../utils/filters.js';

const router = Router();

// GET /api/movies/count - Count cached movies. `filters` is optional JSON.
router.get('/count', (req, res) => {
  let filters = {};
  if (req.query.filters) {
    try {
      filters = sanitizeFilters(JSON.parse(req.query.filters));
    } catch {
      return res.status(400).json({ error: 'Invalid filters' });
    }
  }
  res.json({ count: countMovies(filters), lastCached: getMoviesLastCached() });
});

// GET /api/movies/genres - Get distinct genres
router.get('/genres', (req, res) => {
  res.json({ genres: getDistinctGenres() });
});

// GET /api/movies/content-ratings - Get distinct content ratings
router.get('/content-ratings', (req, res) => {
  res.json({ ratings: getDistinctContentRatings() });
});

// GET /api/movies/sync - Progress of the current or most recent sync
router.get('/sync', (req, res) => {
  res.json(getSyncState());
});

// POST /api/movies/sync - Re-sync the Plex library
router.post('/sync', (req, res) => {
  const config = getPlexConfig();
  if (!config?.auth_token || !config?.server_url || !config?.library_section_id) {
    return res.status(400).json({ error: 'Plex not fully configured' });
  }
  if (getSyncState().status !== 'running') startSync();
  res.json(getSyncState());
});

export default router;
