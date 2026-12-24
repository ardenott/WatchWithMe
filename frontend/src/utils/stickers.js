// Which stickers a movie's box has, and where. A movie always gets the same ones.

// Each genre's own color and font. Fonts are loaded in index.html, with only the letters used here.
// `size` fits the name to a circle 100 wide; `drop` (em) centers it.
export const GENRES = {
  Action: { color: '#e0261b', ink: '#ffe14d', font: 'Bangers', size: 32.3, drop: 0.37 },
  Adventure: { color: '#b5471b', ink: '#ffeccb', font: 'Trade Winds', size: 14.8, drop: 0.29 },
  Animation: { color: '#0086c4', ink: '#ffffff', font: 'Luckiest Guy', size: 15.4, drop: 0.36 },
  Anime: { color: '#ff6fb1', ink: '#17171a', font: 'Dela Gothic One', size: 20.5, drop: 0.41 },
  Biography: { color: '#6b4a2b', ink: '#fbeed3', font: 'Playfair Display', size: 16.5, drop: 0.3, weight: 800, style: 'italic' },
  Children: { color: '#ffe14d', ink: '#2257c9', font: 'Baloo 2', size: 20.5, drop: 0.35, weight: 800 },
  Comedy: { color: '#ffc524', ink: '#17171a', font: 'Chango', size: 15, drop: 0.27 },
  Crime: { color: '#d8d8d2', ink: '#a3121a', font: 'Special Elite', size: 26.4, drop: 0.33 },
  Documentary: { color: '#e8e4d8', ink: '#1f3b63', font: 'Oswald', size: 14.9, drop: 0.32, weight: 600 },
  Drama: { color: '#7a1f3d', ink: '#ffffff', font: 'Abril Fatface', size: 24.3, drop: 0.34 },
  Family: { color: '#2e8540', ink: '#ffffff', font: 'Fredoka', size: 25.9, drop: 0.25, weight: 600 },
  Fantasy: { color: '#5b2a91', ink: '#ffe08a', font: 'Uncial Antiqua', size: 16.7, drop: 0.22 },
  'Film-Noir': { color: '#ffffff', ink: '#17171a', font: 'Limelight', size: 15.9, drop: 0.37 },
  History: { color: '#b8933f', ink: '#1d1608', font: 'Cinzel', size: 18, drop: 0.34, weight: 800 },
  Horror: { color: '#0d0d0d', ink: '#6be03a', font: 'Creepster', size: 27.7, drop: 0.35 },
  Indie: { color: '#f7efd9', ink: '#d92c26', font: 'Permanent Marker', size: 31.6, drop: 0.36 },
  Kids: { color: '#ff8a1f', ink: '#17171a', font: 'Bubblegum Sans', size: 36, drop: 0.32 },
  Music: { color: '#c92574', ink: '#ffffff', font: 'Righteous', size: 28.9, drop: 0.37 },
  Musical: { color: '#12263f', ink: '#ffd166', font: 'Fontdiner Swanky', size: 19.2, drop: 0.39 },
  Mystery: { color: '#0f4c4a', ink: '#e9f5d0', font: 'IM Fell English SC', size: 21.7, drop: 0.32 },
  Romance: { color: '#f7a8b8', ink: '#8c1132', font: 'Pacifico', size: 20.5, drop: 0.42 },
  'Science Fiction': { label: 'Sci-fi', color: '#0a1a3c', ink: '#39e0ff', font: 'Orbitron', size: 26.4, drop: 0.39, weight: 800 },
  Short: { color: '#00a878', ink: '#10231c', font: 'Bungee', size: 22.3, drop: 0.36 },
  Sport: { color: '#1d5fd0', ink: '#ffffff', font: 'Graduate', size: 24.7, drop: 0.38 },
  Thriller: { color: '#ff4b1f', ink: '#17171a', font: 'Anton', size: 26.9, drop: 0.46 },
  'TV Movie': { color: '#3b3b3b', ink: '#7cfc9a', font: 'VT323', size: 24.6, drop: 0.28 },
  War: { color: '#4b5320', ink: '#f0ead0', font: 'Black Ops One', size: 35.6, drop: 0.32 },
  Western: { color: '#c58b4a', ink: '#2b1507', font: 'Rye', size: 17.8, drop: 0.36 },
};

const PRICES = ['$0.99', '$1.49', '$1.99', '$2.49', '$2.99', '$3.99'];
const NEW_FOR_MONTHS = 2;
const STAFF_PICK = { critics: 9.5, audience: 9 }; // needs both; about 1 movie in 9
const PEELING = 0.25; // share of stickers with a corner coming up
const MAX_TILT = 16; // degrees, so every sticker still reads upright

// Spots around the edge of the cover, as % of its width and height, far enough
// apart that stickers never overlap. Titles are mostly along the bottom, so only
// the small stickers go there, right in the corners.
const SPOTS = [[17, 11], [83, 11], [15, 37], [85, 37], [15, 63], [85, 63]];
const LOW_SPOTS = [[15, 94], [85, 94]];
const LARGE = ['genre', 'new'];

export function hashMovie(movie) {
  let hash = 0;
  for (const char of `${movie.title}${movie.year ?? ''}`) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
}

/** Repeatable random numbers from 0 to 1 (mulberry32). */
function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isNewArrival(movie, now = new Date()) {
  if (!movie.added_at) return false;
  const since = new Date(now);
  since.setMonth(since.getMonth() - NEW_FOR_MONTHS);
  return movie.added_at * 1000 >= since.getTime();
}

export function genreStyle(genre) {
  if (GENRES[genre]) return { label: genre, ...GENRES[genre] };
  // A genre we haven't met: a color of its own, in the app's font
  const hue = hashMovie({ title: genre }) % 360;
  return { label: genre, color: `hsl(${hue} 60% 32%)`, ink: '#ffffff', font: 'Archivo', weight: 900, size: Math.min(28, 125 / genre.length), drop: 0.35 };
}

/** 0 (new) to 4 (rented a lot), by how often the movie has been played on the Plex server. */
export function getWear(movie, now) {
  if (isNewArrival(movie, now)) return 0;
  const plays = movie.plays || 0;
  return plays >= 6 ? 4 : plays >= 3 ? 3 : plays >= 1 ? 2 : 1;
}

/**
 * The movie's stickers: [{ kind, text, x, y, tilt, peel }], with x and y in % of the cover.
 * `peel` is null, or the corner coming up and by how much: { right, bottom, amount }.
 */
export function getStickers(movie, now) {
  const random = randomFrom(hashMovie(movie));
  const price = PRICES[Math.floor(random() * PRICES.length)];
  const hasPrice = random() < 0.7;
  const hasRewind = random() < 0.2;

  const stickers = [
    movie.genres?.[0] && { kind: 'genre', text: movie.genres[0] },
    isNewArrival(movie, now) && { kind: 'new' },
    hasPrice && { kind: 'price', text: price },
    movie.rating >= STAFF_PICK.critics && movie.audience_rating >= STAFF_PICK.audience ? { kind: 'staff' } : hasRewind && { kind: 'rewind' },
  ].filter(Boolean).slice(0, 3); // any more would hide the poster

  const peelRandom = randomFrom(hashMovie(movie) ^ 0x5bd1e995);
  const taken = [];
  return stickers.map(sticker => {
    const spots = (LARGE.includes(sticker.kind) ? SPOTS : [...SPOTS, ...LOW_SPOTS]).filter(s => !taken.includes(s));
    const spot = spots[Math.floor(random() * spots.length)];
    taken.push(spot);
    const inset = sticker.kind === 'staff' ? 5 : 0; // it's the widest, so keep it off the edge
    const x = spot[0] + (spot[0] < 50 ? inset : -inset);
    const y = spot[1];
    const [peels, right, bottom, amount] = [peelRandom(), peelRandom(), peelRandom(), peelRandom()];
    return {
      ...sticker,
      x: x + (random() - 0.5) * 3,
      y: y + (random() - 0.5) * 4,
      tilt: (random() - 0.5) * 2 * MAX_TILT,
      peel: peels < PEELING ? { right: right < 0.5, bottom: bottom < 0.5, amount: 1 + amount * 0.2 } : null,
    };
  });
}
