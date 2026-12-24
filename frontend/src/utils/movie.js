// Sizes the image proxy accepts. Keep in step with backend/src/routes/proxy.js
export const POSTER_SIZES = {
  card: [400, 600],
  match: [300, 450],
  small: [120, 180],
  tiny: [88, 132],
};

export function imageUrl(thumb, size = 'card') {
  if (!thumb) return null;
  const [w, h] = POSTER_SIZES[size];
  return `/api/proxy/image?path=${encodeURIComponent(thumb)}&w=${w}&h=${h}`;
}

/** Critic rating, or the audience rating when there isn't one. */
export function formatRating(movie) {
  const rating = movie?.rating ?? movie?.audience_rating;
  return rating ? `★ ${rating.toFixed(1)}` : null;
}

export function formatDuration(minutes) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
