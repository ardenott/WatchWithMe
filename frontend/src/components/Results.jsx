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

  if (!results) return <div className="spinner" style={{ margin: '1rem auto' }} />;
  if (results.length === 0) {
    return <p className="results-empty">Nobody liked anything yet.</p>;
  }
  return (
    <div className="results">
      <div className="home-section-title">Most liked</div>
      {results.map(movie => (
        <div key={movie.plex_rating_key} className="result-item">
          {movie.thumb
            ? <img src={imageUrl(movie.thumb, 'tiny')} alt="" className="session-thumb" />
            : <div className="session-thumb-placeholder">🎬</div>}
          <div className="session-history-info">
            <div className="session-history-title">{movie.title}</div>
            <div className="session-history-meta">
              {[movie.year, formatRating(movie)].filter(Boolean).join(' · ')}
            </div>
            <div className="session-history-meta">♥ {movie.likedBy.join(', ')}</div>
          </div>
          {onPick && (
            <button className="btn btn-sm btn-primary" onClick={() => onPick(movie)}>Pick</button>
          )}
        </div>
      ))}
    </div>
  );
}
