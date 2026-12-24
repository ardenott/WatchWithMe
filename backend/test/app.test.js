import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wwm-test-'));
process.env.DATA_DIR = dataDir;
process.env.PRESENCE_GRACE_SECONDS = '1000';

// Stand-in for plex.tv. Each PIN logs in as the token it is given in `pins`.
const pins = {};
const accounts = {
  friend: { user: { id: 11, title: 'Friend' }, servers: [{ clientIdentifier: 'srv', provides: 'server', owned: false, accessToken: 'friend-server-token' }] },
  owner: { user: { id: 1, title: 'Owner' }, servers: [{ clientIdentifier: 'srv', provides: 'server', owned: true }] },
  stranger: { user: { id: 99, title: 'Stranger' }, servers: [{ clientIdentifier: 'other', provides: 'server', owned: true }] },
};
let nextPin = 1;
const plexTv = http.createServer((req, res) => {
  const { user, servers } = accounts[req.headers['x-plex-token']] || {};
  const pin = req.url.match(/^\/pins\/(\d+)/)?.[1];
  const body = req.method === 'POST' ? { id: nextPin, code: `code${nextPin++}` }
    : pin ? { authToken: pins[pin] || null }
    : req.url.startsWith('/user') ? user : servers;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
});
await new Promise(resolve => plexTv.listen(0, '127.0.0.1', resolve));
process.env.PLEX_TV_URL = `http://127.0.0.1:${plexTv.address().port}`;

const { httpServer, io } = await import('../src/app.js');
const db = await import('../src/db/index.js');
const { likesRequired, evaluateMatch } = await import('../src/services/sessionState.js');
const { sweepSessions } = await import('../src/services/sessionCleanup.js');
const { startSync, getSyncState, nextNightlySync } = await import('../src/services/librarySync.js');
const WebSocket = createRequire(createRequire(import.meta.url).resolve('engine.io'))('ws');

let base;
let cookie;

const movie = (key, extra = {}) => ({
  plex_rating_key: String(key), title: `Movie ${key}`, year: 2000, summary: null, tagline: null,
  rating: 7, audience_rating: 8, content_rating: 'PG', duration: 100, studio: null,
  thumb: `/library/metadata/${key}/thumb/1`, art: null, genres: '["Drama"]', directors: '[]',
  writers: '[]', actors: '[]', countries: '[]', view_count: 0, ...extra,
});

async function call(method, url, { body, token, admin, headers } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { 'X-User-Token': token }),
      ...(admin && { Cookie: cookie }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

/** Create a session with a host and `guests` guests; started unless told otherwise. */
async function setup({ guests = 1, matchPercentage = 1, start = true } = {}) {
  const { body } = await call('POST', '/api/sessions', { admin: true, body: { adminName: 'Host', matchPercentage } });
  const url = `/api/sessions/${body.code}`;
  const tokens = [body.userToken];
  const join = async (name) => {
    const res = await call('POST', `${url}/join`, { admin: true, body: { name } });
    tokens.push(res.body.userToken);
    return res;
  };
  for (let i = 0; i < guests; i++) await join(`Guest ${i + 1}`);
  if (start) await call('POST', `${url}/start`, { token: tokens[0] });
  const order = JSON.parse(db.getSession(body.code).movie_order);
  const swipe = (who, index, liked) =>
    call('POST', `${url}/swipe`, { token: tokens[who], body: { movieKey: order[index], liked } });
  return { code: body.code, url, tokens, order, swipe, join };
}

const goAway = (token) => db.updateSessionUser(token, { last_seen_at: 1 });

before(async () => {
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${httpServer.address().port}`;
  const res = await call('POST', '/api/admin/setup', { body: { username: 'admin', password: 'test-only-pw' } });
  cookie = res.headers.get('set-cookie').split(';')[0];
});

beforeEach(() => {
  db.updatePlexConfig({ auth_token: 'fake', server_url: 'http://127.0.0.1:9', library_section_id: '1', machine_identifier: 'srv' });
  db.replaceMovies([1, 2, 3, 4].map(k => movie(k)));
});

after(() => {
  plexTv.close();
  io.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('required likes: never one, and no float rounding', () => {
  assert.equal(likesRequired(1, 1), 2);
  assert.equal(likesRequired(2, 0.5), 2);
  assert.equal(likesRequired(10, 0.7), 7);
  assert.equal(likesRequired(3, 0.5), 2);
  assert.equal(likesRequired(4, 1), 4);
});

test('a lobby blocks swiping until the host starts', async () => {
  const s = await setup({ start: false });
  assert.equal((await s.swipe(0, 0, true)).status, 409);
  assert.equal((await call('POST', `${s.url}/start`, { token: s.tokens[1] })).status, 403);
  assert.equal((await call('POST', `${s.url}/start`, { token: s.tokens[0] })).status, 200);
  assert.equal((await s.swipe(0, 0, true)).status, 200);
});

test('a host alone cannot match; everyone agreeing does', async () => {
  const s = await setup({ guests: 0 });
  assert.equal((await s.swipe(0, 0, true)).body.match, null);
  await s.join('Late');
  const { body } = await s.swipe(1, 0, true);
  assert.equal(body.match.plex_rating_key, s.order[0]);
  assert.deepEqual(body.match.likedBy, ['Host', 'Late']);
  assert.match(body.match.plexUrl, /server\/srv\/details/);
});

test('a late joiner counts toward the vote', async () => {
  const s = await setup({ guests: 1 });
  await s.swipe(0, 0, true);
  await s.join('Late');
  assert.equal((await s.swipe(1, 0, true)).body.match, null);
  assert.ok((await s.swipe(2, 0, true)).body.match);
});

test('people who go away stop blocking a match', async () => {
  const s = await setup({ guests: 2 });
  await s.swipe(0, 0, true);
  assert.equal((await s.swipe(1, 0, true)).body.match, null);

  const startedAt = Date.now;
  goAway(s.tokens[2]);
  Date.now = () => startedAt() + 2_000_000; // past the grace period
  try {
    // Host and first guest are still around
    db.updateSessionUser(s.tokens[0], { last_seen_at: Math.floor(Date.now() / 1000) });
    db.updateSessionUser(s.tokens[1], { last_seen_at: Math.floor(Date.now() / 1000) });
    assert.equal(evaluateMatch(s.code).plex_rating_key, s.order[0]);
  } finally {
    Date.now = startedAt;
  }
});

test('leaving removes someone from the vote at once', async () => {
  const s = await setup({ guests: 2 });
  await s.swipe(0, 0, true);
  await s.swipe(1, 0, true);
  await call('POST', `${s.url}/leave`, { token: s.tokens[2] });
  assert.equal(db.getSession(s.code).status, 'matched');
  assert.equal((await call('GET', s.url, { token: s.tokens[2], admin: true })).body.me, null);
});

test('progress is saved, resumable and undoable', async () => {
  const s = await setup();
  await s.swipe(0, 0, true);
  await s.swipe(0, 1, false);
  assert.equal((await s.swipe(0, 1, false)).status, 200, 'retry is harmless');
  assert.equal((await s.swipe(0, 3, true)).status, 409, 'cannot skip ahead');
  const me = async () => (await call('GET', s.url, { token: s.tokens[0] })).body.me;
  assert.equal((await me()).currentIndex, 2);
  await call('POST', `${s.url}/undo`, { token: s.tokens[0] });
  await call('POST', `${s.url}/undo`, { token: s.tokens[0] });
  assert.equal((await me()).currentIndex, 0);
  assert.equal((await call('POST', `${s.url}/undo`, { token: s.tokens[0] })).status, 400);
  assert.equal((await s.swipe(1, 0, true)).body.match, null, 'undone like no longer counts');
});

test('ended and matched sessions reject joins and swipes', async () => {
  const s = await setup();
  await call('DELETE', s.url, { token: s.tokens[0] });
  assert.equal((await s.join('Too late')).status, 409);
  const ended = await s.swipe(0, 0, true);
  assert.equal(ended.status, 409);
  assert.equal(ended.body.status, 'ended');

  const m = await setup();
  await m.swipe(0, 0, true);
  await m.swipe(1, 0, true);
  const late = await m.swipe(1, 1, true);
  assert.equal(late.status, 409);
  assert.equal(late.body.matchedMovie.title, `Movie ${m.order[0]}`);
});

test('no match: ranked results, and the host can pick', async () => {
  const s = await setup({ guests: 2 });
  await s.swipe(0, 0, false); await s.swipe(1, 0, true); await s.swipe(2, 0, false);
  await s.swipe(0, 1, true); await s.swipe(1, 1, true); await s.swipe(2, 1, false);
  const { results } = (await call('GET', `${s.url}/results`, { token: s.tokens[2] })).body;
  assert.deepEqual(results.map(r => r.plex_rating_key), [s.order[1], s.order[0]]);
  assert.deepEqual(results[0].likedBy, ['Host', 'Guest 1']);
  const pick = (token, movieKey) => call('POST', `${s.url}/pick`, { token, body: { movieKey } });
  assert.equal((await pick(s.tokens[1], s.order[1])).status, 403);
  assert.equal((await pick(s.tokens[0], s.order[2])).status, 400);
  assert.equal((await pick(s.tokens[0], s.order[1])).body.match.plex_rating_key, s.order[1]);
});

test('a new session is linked from the old one, by its host only', async () => {
  const s = await setup();
  await call('DELETE', s.url, { token: s.tokens[0] });
  const create = (previousToken) => call('POST', '/api/sessions', {
    admin: true, body: { adminName: 'Host', previousCode: s.code, previousToken },
  });
  const next = async () => (await call('GET', s.url, { token: s.tokens[1] })).body.nextCode;
  await create(s.tokens[1]);
  assert.equal(await next(), null);
  const { body } = await create(s.tokens[0]);
  assert.equal(await next(), body.code);
});

test('strangers see no names; host token needs the owner', async () => {
  const s = await setup();
  const { body } = await call('GET', s.url);
  assert.deepEqual(Object.keys(body).sort(), ['code', 'status', 'totalMovies', 'userCount']);
  assert.equal((await call('GET', `${s.url}/results`)).status, 403);
  assert.equal((await call('POST', `${s.url}/host`)).status, 403);
  assert.equal((await call('POST', `${s.url}/host`, { admin: true })).body.userToken, s.tokens[0]);
});

test('idle sessions end; recent ones survive', async () => {
  const idle = await setup();
  const live = await setup();
  db.updateSession(idle.code, { last_activity_at: Math.floor(Date.now() / 1000) - 3 * 3600 });
  db.updateSession(live.code, { last_activity_at: Math.floor(Date.now() / 1000) - 600 });
  sweepSessions();
  assert.equal(db.getSession(idle.code).status, 'ended');
  assert.equal(db.getSession(live.code).status, 'active');
});

test('sync drops removed movies but running sessions still resolve them', async () => {
  let reply = [{ ratingKey: 3, title: 'Three' }, { ratingKey: 9, title: 'Nine' }];
  const plex = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ MediaContainer: { Metadata: reply } }));
  });
  await new Promise(resolve => plex.listen(0, '127.0.0.1', resolve));
  db.updatePlexConfig({ server_url: `http://127.0.0.1:${plex.address().port}` });
  try {
    const s = await setup();
    await startSync();
    assert.deepEqual(getSyncState(), { status: 'done', count: 2, error: null });
    assert.deepEqual(db.getMovies().map(m => m.title).sort(), ['Nine', 'Three']);
    const { body } = await call('GET', `${s.url}/movies`, { token: s.tokens[0] });
    assert.equal(body.movies.length, 4);

    reply = [];
    await startSync();
    assert.equal(getSyncState().status, 'error');
    assert.equal(db.countMovies(), 2, 'an empty reply keeps the cache');
  } finally {
    plex.close();
  }
});

test('minimum rating falls back to the audience rating', () => {
  db.replaceMovies([movie(1, { rating: null, audience_rating: 8 }), movie(2, { rating: 3, audience_rating: 9 })]);
  assert.deepEqual(db.getMovies({ minRating: 5 }).map(m => m.plex_rating_key), ['1']);
});

test('image proxy refuses unknown paths and sizes', async () => {
  const get = (p, w, h) => call('GET', `/api/proxy/image?path=${encodeURIComponent(p)}&w=${w}&h=${h}`);
  assert.equal((await get('http://example.com/x', 400, 600)).status, 404);
  assert.equal((await get(movie(1).thumb, 401, 600)).status, 400);
  assert.equal((await get(movie(1).thumb, 400, 600)).status, 502, 'allowed, but fake Plex is down');
});

test('malformed socket messages do not crash the server', async () => {
  const s = await setup({ guests: 0 });
  const ws = new WebSocket(`${base.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`);
  const joined = new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('no session:users received')), 3000).unref();
    ws.on('message', (data) => {
      const m = String(data);
      if (m[0] === '0') ws.send('40');
      else if (m.startsWith('40')) {
        ws.send('42["session:join"]');
        ws.send('42["session:join",{"sessionCode":{},"userToken":[]}]');
        ws.send(`42${JSON.stringify(['session:join', { sessionCode: s.code, userToken: s.tokens[0] }])}`);
      } else if (m.includes('session:users')) resolve(m);
    });
  });
  assert.match(await joined, /"online":true/);
  ws.close();
});

test('anonymous logout leaves the admin signed in; devices are independent', async () => {
  const login = await call('POST', '/api/admin/login', { body: { username: 'admin', password: 'test-only-pw' } });
  const other = login.headers.get('set-cookie').split(';')[0];
  const loggedIn = async (c) => (await call('GET', '/api/admin/status', { headers: { Cookie: c } })).body.loggedIn;
  await call('POST', '/api/admin/logout');
  assert.equal(await loggedIn(cookie), true);
  await call('POST', '/api/admin/logout', { headers: { Cookie: other } });
  assert.equal(await loggedIn(other), false);
  assert.equal(await loggedIn(cookie), true);
});

const cookieFrom = (res, name) =>
  res.headers.getSetCookie().find(c => c.startsWith(`${name}=`) && !c.startsWith(`${name}=;`))?.split(';')[0];

/** Sign in through the fake plex.tv. Returns the final status and session cookies. */
async function plexLogin(who) {
  const start = await call('POST', '/api/account/login', { headers: { Origin: base } });
  const login = { Cookie: cookieFrom(start, 'watchwithme_login') };
  const pending = await call('POST', '/api/account/login/check', { headers: login });
  assert.equal(pending.body.status, 'pending');
  pins[nextPin - 1] = who;
  const done = await call('POST', '/api/account/login/check', { headers: login });
  return {
    status: done.body.status,
    authUrl: start.body.authUrl,
    login,
    user: cookieFrom(done, 'watchwithme_user'),
    admin: cookieFrom(done, 'watchwithme_admin'),
  };
}

test('people with access to the Plex server can sign in; others cannot', async () => {
  const friend = await plexLogin('friend');
  assert.equal(friend.status, 'ok');
  assert.equal(friend.admin, undefined);
  assert.ok(decodeURIComponent(friend.authUrl).includes(`forwardUrl=${base}/login`));
  const me = await call('GET', '/api/account', { headers: { Cookie: friend.user } });
  assert.deepEqual([me.body.account.isAdmin, me.body.account.name], [false, 'Friend']);

  const replay = await call('POST', '/api/account/login/check', { headers: friend.login });
  assert.equal(replay.body.status, 'expired', 'a login works once');
  assert.equal((await call('POST', '/api/account/login/check')).body.status, 'expired', 'needs the browser secret');

  const stranger = await plexLogin('stranger');
  assert.equal(stranger.status, 'denied');
  assert.equal(stranger.user, undefined);

  const owner = await plexLogin('owner');
  assert.ok(owner.admin, 'the server owner becomes admin');
});

test('sign-in never returns to another site', async () => {
  const { body } = await call('POST', '/api/account/login', { headers: { Origin: 'https://evil.example' } });
  assert.ok(!body.authUrl.includes('evil'));
});

test('users run their own sessions, and nothing else', async () => {
  const headers = { Cookie: (await plexLogin('friend')).user };
  const created = await call('POST', '/api/sessions', { headers, body: { adminName: 'Friend' } });
  assert.equal(created.status, 200);

  const codes = async (h) => (await call('GET', '/api/sessions', { headers: h })).body.sessions.map(s => s.code);
  assert.deepEqual(await codes(headers), [created.body.code]);
  assert.ok(!(await codes({ Cookie: cookie })).includes(created.body.code));

  const adminSession = await setup();
  assert.equal((await call('POST', `/api/sessions/${created.body.code}/host`, { headers })).status, 200);
  assert.equal((await call('POST', `/api/sessions/${created.body.code}/host`, { admin: true })).status, 403);
  assert.equal((await call('POST', `${adminSession.url}/host`, { headers })).status, 403);

  assert.equal((await call('GET', '/api/movies/genres', { headers })).status, 200);
  for (const [method, url] of [
    ['POST', '/api/movies/sync'], ['POST', '/api/auth/pin'], ['POST', '/api/auth/logout'], ['GET', '/api/account/users'],
  ]) {
    assert.equal((await call(method, url, { headers })).status, 401, url);
  }
});

test('hide watched uses each person\'s own history', async () => {
  let up = true;
  const seen = { 'friend-server-token': [2, 3] };
  const plex = http.createServer((req, res) => {
    if (!up) return req.socket.destroy();
    const watched = seen[req.headers['x-plex-token']] || [];
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ MediaContainer: { Metadata: [1, 2, 3, 4].map(k => ({
      ratingKey: k, title: `Movie ${k}`, ...(watched.includes(k) && { viewCount: 1 }),
    })) } }));
  });
  await new Promise(resolve => plex.listen(0, '127.0.0.1', resolve));
  db.updatePlexConfig({ server_url: `http://127.0.0.1:${plex.address().port}` });
  db.replaceMovies([movie(1, { view_count: 1 }), movie(2), movie(3), movie(4)]); // the admin has seen 1
  try {
    const headers = { Cookie: (await plexLogin('friend')).user };
    const { id } = db.getUsers().find(u => u.name === 'Friend');
    const expireCache = () => db.getDb().prepare('UPDATE users SET watched_synced_at = 1 WHERE id = ?').run(id);
    expireCache();
    const available = async () => (await call('GET', '/api/movies/watched', { headers })).body.available;
    const filterConfig = { excludeWatched: true };
    const deck = async (opts) => {
      const { body } = await call('POST', '/api/sessions', { ...opts, body: { filterConfig } });
      return JSON.parse(db.getSession(body.code).movie_order).sort();
    };

    assert.equal(await available(), true);
    const count = await call('GET', `/api/movies/count?filters=${encodeURIComponent(JSON.stringify(filterConfig))}`, { headers });
    assert.equal(count.body.count, 2);
    assert.deepEqual(await deck({ headers }), ['1', '4']);
    assert.deepEqual(await deck({ admin: true }), ['2', '3', '4']);

    seen['friend-server-token'] = [4];
    expireCache();
    await available();
    assert.deepEqual(await deck({ headers }), ['1', '2', '3'], 'picks up new viewing');

    up = false;
    expireCache();
    assert.equal(await available(), true, 'keeps the last copy when Plex is down');

    assert.equal(db.getUser(id).server_token, 'friend-server-token');
    db.deleteAllUserSessions();
    assert.equal(db.getUser(id).server_token, null, 'token is forgotten at sign-out');
  } finally {
    plex.close();
  }
});

test('blocking signs a user out and keeps them out', async () => {
  const headers = { Cookie: (await plexLogin('friend')).user };
  const { users } = (await call('GET', '/api/account/users', { admin: true })).body;
  const { id } = users.find(u => u.name === 'Friend');
  const setBlocked = (blocked) => call('POST', `/api/account/users/${id}/blocked`, { admin: true, body: { blocked } });
  await setBlocked(true);
  assert.equal((await call('GET', '/api/account', { headers })).body.account, null);
  assert.equal((await plexLogin('friend')).status, 'denied');
  await setBlocked(false);
  assert.equal((await plexLogin('friend')).status, 'ok');
});

test('login limit cannot be dodged with a forged IP header', async () => {
  const codes = [];
  for (let i = 0; i < 12; i++) {
    codes.push((await call('POST', '/api/admin/login', {
      body: { username: 'admin', password: 'wrong' }, headers: { 'X-Forwarded-For': `10.0.0.${i}` },
    })).status);
  }
  assert.equal(codes.at(-1), 429);
});

test('the library syncs at 4am, tonight or tomorrow', () => {
  assert.deepEqual(nextNightlySync(new Date(2026, 11, 24, 1, 30)), new Date(2026, 11, 24, 4));
  assert.deepEqual(nextNightlySync(new Date(2026, 11, 24, 4)), new Date(2026, 11, 25, 4));
  assert.deepEqual(nextNightlySync(new Date(2026, 11, 31, 20)), new Date(2027, 0, 1, 4));
});

test('syncing stores when Plex added each movie', () => {
  db.upsertMovies([movie(1, { added_at: 1790000000 })]);
  assert.equal(db.getMovieByKey('1').added_at, 1790000000);
});

test('syncing counts plays by everyone, and survives without them', async () => {
  let history = true;
  const plex = http.createServer((req, res) => {
    if (req.url.startsWith('/status') && !history) return req.socket.destroy();
    const Metadata = req.url.startsWith('/status')
      ? [{ ratingKey: '1', accountID: 1 }, { ratingKey: '1', accountID: 2 }, { ratingKey: '77', accountID: 2 }]
      : [{ ratingKey: 1, title: 'Movie 1' }, { ratingKey: 2, title: 'Movie 2' }];
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ MediaContainer: { Metadata } }));
  });
  await new Promise(resolve => plex.listen(0, '127.0.0.1', resolve));
  db.updatePlexConfig({ server_url: `http://127.0.0.1:${plex.address().port}` });
  try {
    for (const available of [true, false]) {
      history = available;
      await startSync();
      assert.equal(getSyncState().status, 'done');
      assert.equal(db.getMovieByKey('1').plays, 2);
      assert.equal(db.getMovieByKey('2').plays, 0);
    }
  } finally {
    plex.close();
  }
});
