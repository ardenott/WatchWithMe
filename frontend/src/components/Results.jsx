import { useEffect, useState } from 'react';
import { sessions } from '../api/index.js';
import { formatRating, imageUrl } from '../utils/movie.js';

/** Most-liked movies. Reloads whenever `refreshKey` changes. */
export function Results({ code, userToken, refreshKey, onPick }) {
  const [results, setResults] = useState(null);

  useEffect(() => {
    let current = true;
    sessions.results(code, userToken)
      .then(d => { if (current) setResults(d.results); })
      .catch(() => { if (current) setResults(r => r || []); });
    return () => { current = false; };
  }, [code, userToken, refreshKey]);

  if (!results) return <div className="spinner" />;
  if (results.length === 0) {
    return <p className="hint">Nobody liked anything yet.</p>;
  }
  return (
    <div className="results">
      <h2>Most liked</h2>
      {results.map(movie => (
        <div key={movie.plex_rating_key} className="list-item">
          {movie.thumb
            ? <img src={imageUrl(movie.thumb, 'tiny')} alt="" className="list-thumb" />
            : <div className="list-thumb" />}
          <div className="list-text">
            <div className="list-title">{movie.title}</div>
            <div className="list-meta">
              {[movie.year, formatRating(movie)].filter(Boolean).join(', ')}
            </div>
            <div className="list-meta">Liked by {movie.likedBy.join(', ')}</div>
          </div>
          {onPick && (
            <button className="btn btn-primary" onClick={() => onPick(movie)}>Pick</button>
          )}
        </div>
      ))}
    </div>
  );
}
