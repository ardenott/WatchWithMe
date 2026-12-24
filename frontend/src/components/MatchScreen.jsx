import { useEffect } from 'react';
import { formatRating, imageUrl } from '../utils/movie.js';
import { Results } from './Results.jsx';

/** Final screen for a session: the match, or the runners-up when there wasn't one. */
export function MatchScreen({ code, userToken, info, onPlayAgain, onJoinNext, onHome }) {
  const movie = info.matchedMovie;
  const isHost = info.me?.isAdmin;

  useEffect(() => {
    if (movie) navigator.vibrate?.([100, 50, 100]);
  }, []);

  const likedBy = movie?.likedBy || [];
  const everyone = likedBy.length > 1 && likedBy.length >= info.users.length;

  return (
    <div className="match-screen">
      <div className="match-inner">
        <div className="match-header">
          <span className="match-emoji">{movie ? '🎉' : '🎬'}</span>
          <h1 className="match-title">{!movie ? 'Session Over' : movie.picked ? "Tonight's Pick" : "It's a Match!"}</h1>
          <p className="match-subtitle">
            {!movie ? 'No match this time.'
              : everyone ? 'Everyone wants to watch this'
              : likedBy.length > 0 ? `Liked by ${likedBy.join(', ')}` : null}
          </p>
        </div>

        {movie ? (
          <>
            <div className="match-poster-wrap">
              {movie.thumb
                ? <img src={imageUrl(movie.thumb, 'match')} alt={movie.title} />
                : <div className="movie-card-poster-placeholder">🎬</div>}
            </div>
            <div className="match-movie-info">
              <h2 className="match-movie-title">{movie.title}</h2>
              <p className="match-movie-meta">
                {[movie.year, formatRating(movie)].filter(Boolean).join(' · ')}
              </p>
              {movie.genres?.length > 0 && (
                <p className="match-movie-meta">{movie.genres.slice(0, 3).join(' · ')}</p>
              )}
              {movie.tagline && <p className="match-movie-meta match-tagline">"{movie.tagline}"</p>}
            </div>
          </>
        ) : (
          <Results code={code} userToken={userToken} />
        )}

        <div className="match-actions">
          {movie?.plexUrl && (
            <a className="btn btn-primary btn-lg btn-full" href={movie.plexUrl} target="_blank" rel="noreferrer">
              ▶ Open in Plex
            </a>
          )}
          {info.nextCode ? (
            <button className="btn btn-secondary btn-lg btn-full" onClick={onJoinNext}>
              Join the next session
            </button>
          ) : isHost ? (
            <button className="btn btn-secondary btn-lg btn-full" onClick={onPlayAgain}>
              🔄 Start New Session
            </button>
          ) : info.me && (
            <p className="match-subtitle" style={{ textAlign: 'center' }}>
              Stay here to join automatically if the host starts another session.
            </p>
          )}
          <button className="btn btn-ghost btn-full" onClick={onHome}>Home</button>
        </div>
      </div>
    </div>
  );
}
