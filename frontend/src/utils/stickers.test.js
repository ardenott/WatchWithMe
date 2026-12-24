import test from 'node:test';
import assert from 'node:assert/strict';
import { GENRES, getStickers, getWear, isNewArrival } from './stickers.js';

const now = new Date('2026-12-24T12:00:00Z');
const seconds = (date) => Date.parse(date) / 1000;
const movies = Array.from({ length: 500 }, (_, i) => ({ title: `Movie ${i}`, year: 1990, genres: ['Drama'], added_at: seconds('2026-12-01') }));

test('new arrivals were added in the last two months', () => {
  assert.equal(isNewArrival({ added_at: seconds('2026-10-25T00:00:00Z') }, now), true);
  assert.equal(isNewArrival({ added_at: seconds('2026-10-23T00:00:00Z') }, now), false);
  assert.equal(isNewArrival({ added_at: null }, now), false);
  assert.ok(movies.every(m => getStickers(m, now).some(s => s.kind === 'new')));
});

test('a movie keeps its stickers', () => {
  assert.deepEqual(getStickers(movies[3], now), getStickers({ ...movies[3] }, now));
});

test('stickers stay near an edge, upright and apart', () => {
  for (const movie of movies) {
    const stickers = getStickers(movie, now);
    for (const { x, y, tilt } of stickers) {
      assert.ok(Math.min(x, 100 - x) < 22 || Math.min(y, 100 - y) < 14);
      assert.ok(Math.abs(tilt) <= 16);
    }
    for (const a of stickers) for (const b of stickers) {
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, (a.y - b.y) * 1.5) > 25, `${movie.title} overlaps`);
    }
  }
});

test('every genre has its own color and its own font', () => {
  const all = Object.values(GENRES);
  assert.equal(new Set(all.map(g => g.color)).size, all.length);
  assert.equal(new Set(all.map(g => g.font)).size, all.length);
});

test('staff picks need both critics and audiences', () => {
  const picked = (rating, audience_rating) => getStickers({ title: 'Movie', genres: [], rating, audience_rating }, now).some(s => s.kind === 'staff');
  assert.equal(picked(9.6, 9.1), true);
  assert.equal(picked(9.6, 8), false);
  assert.equal(picked(null, 9.5), false);
});

test('about a quarter of stickers peel', () => {
  const all = movies.flatMap(m => getStickers(m, now));
  const share = all.filter(s => s.peel).length / all.length;
  assert.ok(share > 0.2 && share < 0.3, `${share}`);
});

test('boxes wear with plays, but new arrivals are pristine', () => {
  assert.deepEqual([undefined, 0, 1, 2, 3, 5, 6, 60].map(plays => getWear({ plays }, now)), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(getWear({ plays: 60, added_at: seconds('2026-12-01') }, now), 0);
});
