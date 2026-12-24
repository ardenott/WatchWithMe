const LIST_FIELDS = ['genres', 'directors', 'writers', 'actors', 'countries'];

function parseList(str) {
  try { return JSON.parse(str) || []; } catch { return []; }
}

/** Convert a movies_cache row into the shape the client uses. */
export function toMovie(row) {
  if (!row) return null;
  const movie = { ...row };
  for (const field of LIST_FIELDS) movie[field] = parseList(row[field]);
  return movie;
}
