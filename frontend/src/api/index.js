const BASE = '/api';

async function request(method, path, body, userToken) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (userToken) opts.headers['X-User-Token'] = userToken;
  if (body !== undefined) opts.body = JSON.stringify(body);

  const res = await fetch(`${BASE}${path}`, opts);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const get = (path, userToken) => request('GET', path, undefined, userToken);
const post = (path, body, userToken) => request('POST', path, body, userToken);

// Admin auth
export const admin = {
  status: () => get('/admin/status'),
  setup: (data) => post('/admin/setup', data),
  login: (data) => post('/admin/login', data),
  logout: () => post('/admin/logout'),
};

// Signed-in account (admin or Plex user)
export const account = {
  get: () => get('/account'),
  login: () => post('/account/login', {}),
  checkLogin: () => post('/account/login/check', {}),
  logout: () => post('/account/logout'),
  users: () => get('/account/users'),
  setBlocked: (id, blocked) => post(`/account/users/${id}/blocked`, { blocked }),
};

// Auth
export const auth = {
  status: () => get('/auth/status'),
  requestPin: (forwardUrl) => post('/auth/pin', { forwardUrl }),
  pollPin: (pinId) => get(`/auth/pin/${pinId}`),
  saveServer: (data) => post('/auth/server', data),
  saveLibrary: (librarySectionId) => post('/auth/library', { librarySectionId }),
  logout: () => post('/auth/logout'),
};

// Movies
export const movies = {
  count: (filters) => get(`/movies/count${filters ? `?filters=${encodeURIComponent(JSON.stringify(filters))}` : ''}`),
  watched: () => get('/movies/watched'),
  genres: () => get('/movies/genres'),
  contentRatings: () => get('/movies/content-ratings'),
  sync: () => post('/movies/sync'),
  syncStatus: () => get('/movies/sync'),
};

/** Wait for the running library sync. Resolves with its count or throws its error. */
export async function waitForSync() {
  for (;;) {
    const { status, count, error } = await movies.syncStatus();
    if (status === 'error') throw new Error(error);
    if (status !== 'running') return count;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

// Sessions
export const sessions = {
  create: (data) => post('/sessions', data),
  list: () => get('/sessions'),
  get: (code, token) => get(`/sessions/${code}`, token),
  join: (code, name) => post(`/sessions/${code}/join`, { name }),
  host: (code) => post(`/sessions/${code}/host`),
  start: (code, token) => post(`/sessions/${code}/start`, {}, token),
  swipe: (code, token, data) => post(`/sessions/${code}/swipe`, data, token),
  undo: (code, token) => post(`/sessions/${code}/undo`, {}, token),
  pick: (code, token, movieKey) => post(`/sessions/${code}/pick`, { movieKey }, token),
  leave: (code, token) => post(`/sessions/${code}/leave`, {}, token),
  results: (code, token) => get(`/sessions/${code}/results`, token),
  getMovies: (code, start, count, token) =>
    get(`/sessions/${code}/movies?start=${start}&count=${count}`, token),
  end: (code, token) => request('DELETE', `/sessions/${code}`, undefined, token),
};
