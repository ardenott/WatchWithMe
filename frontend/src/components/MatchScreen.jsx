import { useEffect } from 'react';
import { formatDuration, formatRating } from '../utils/movie.js';
import { Icon, Stripes } from './Icon.jsx';
import { Results } from './Results.jsx';
import { VhsBox } from './VhsBox.jsx';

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
        <h1>{!movie ? 'Session over' : movie.picked ? "Tonight's pick" : "It's a match!"}</h1>

        {movie ? (
          <>
            <div className="match-stage">
              <Stripes />
              <VhsBox movie={movie}>
                <div className="cassette">
                  <div className="cassette-side" />
                  <div className="cassette-front">
                    <div className="cassette-label">
                      <Stripes />
                      <b className="handwritten">{movie.title}</b>
                      {likedBy.length > 0 && <span className="handwritten">for {likedBy.join(' + ')}</span>}
                    </div>
                  </div>
                </div>
              </VhsBox>
            </div>
            <p className="match-text">
              {everyone ? 'Everyone wants to watch this.' : likedBy.length > 0 ? `Liked by ${likedBy.join(', ')}.` : null}
              <span>{[movie.year, formatDuration(movie.duration), formatRating(movie)].filter(Boolean).join(', ')}</span>
            </p>
          </>
        ) : (
          <>
            <p className="hint">No match this time.</p>
            <Results code={code} userToken={userToken} />
          </>
        )}

        <div className="match-actions">
          {movie?.plexUrl && (
            <a className="btn btn-primary btn-lg btn-full" href={movie.plexUrl} target="_blank" rel="noreferrer">
              <Icon name="play" size={20} />Open in Plex
            </a>
          )}
          {!info.nextCode && !isHost && info.me && (
            <p className="hint">Stay here to join automatically if the host starts another session.</p>
          )}
          <div className="button-row">
            {info.nextCode ? (
              <button className="btn btn-secondary" onClick={onJoinNext}>Join the next session</button>
            ) : isHost && (
              <button className="btn btn-secondary" onClick={onPlayAgain}>New session</button>
            )}
            <button className="btn btn-secondary" onClick={onHome}>Home</button>
          </div>
        </div>
      </div>
    </div>
  );
}
