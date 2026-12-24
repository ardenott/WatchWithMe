const strings = (value) =>
  Array.isArray(value) ? value.filter(v => typeof v === 'string' && v).slice(0, 200) : [];

/** Reduce client-supplied filters to the known fields and types. */
export function sanitizeFilters(input) {
  const f = input && typeof input === 'object' ? input : {};
  const minRating = Number(f.minRating);
  return {
    genres: strings(f.genres),
    decades: strings(f.decades).filter(d => /^\d{4}$/.test(d)),
    contentRatings: strings(f.contentRatings),
    minRating: minRating > 0 && minRating <= 10 ? minRating : null,
    excludeWatched: f.excludeWatched === true,
  };
}
