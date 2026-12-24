import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { sessions } from '../api/index.js';
import { useApp } from '../context/AppContext.jsx';
import { useSocket } from '../hooks/useSocket.js';
import { Icon } from '../components/Icon.jsx';
import { Lobby } from '../components/Lobby.jsx';
import { MatchScreen } from '../components/MatchScreen.jsx';
import { Participants } from '../components/Participants.jsx';
import { Results } from '../components/Results.jsx';
import { useCopyInvite } from '../components/ShareSession.jsx';
import { MovieCard, StackCard, SwipeActions } from '../components/SwipeCard.jsx';
import { formatDuration, formatRating } from '../utils/movie.js';
import { clearToken, getToken, saveToken } from '../utils/session.js';

const PAGE_SIZE = 15;
const LOAD_AHEAD = 6;

const isOver = (status) => status === 'matched' || status === 'ended';

export function SessionPage() {
  const code = useParams().code.toUpperCase();
  // Remount per session so no state leaks when moving to the next one
  return <SessionView key={code} code={code} />;
}

function SessionView({ code }) {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const copyInvite = useCopyInvite(code);

  const [userToken, setUserToken] = useState(() => getToken(code));
  const [info, setInfo] = useState(null);
  const [failed, setFailed] = useState(false);
  const [movies, setMovies] = useState({}); // deck position -> movie
  const [moviesFailed, setMoviesFailed] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showUsers, setShowUsers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [turnedIndex, setTurnedIndex] = useState(null); // deck position whose box shows its back

  const cardRef = useRef(null);
  const fetchingRef = useRef(false);
  const swipingRef = useRef(false);
  const leavingRef = useRef(false);
  const movesRef = useRef(0); // swipes and undos made here, to spot out-of-date replies

  const update = useCallback((changes) => setInfo(i => i && { ...i, ...changes }), []);

  const refresh = useCallback(async () => {
    if (leavingRef.current) return;
    const moves = movesRef.current;
    try {
      const data = await sessions.get(code, userToken);
      if (!data.me) {
        if (userToken) {
          clearToken(code);
          setUserToken(null);
          return;
        }
        if (data.isOwner && !isOver(data.status)) {
          // The host, on a device that hasn't opened this session before
          const host = await sessions.host(code);
          saveToken(code, host.userToken);
          setUserToken(host.userToken);
          return;
        }
        if (!data.users) {
          navigate(`/join/${code}`, { replace: true });
          return;
        }
      }
      setFailed(false);
      setInfo(data);
      if (data.me && !swipingRef.current && moves === movesRef.current) setCurrentIndex(data.me.currentIndex);
    } catch (err) {
      if (err.status === 404) navigate(`/join/${code}`, { replace: true });
      else setFailed(true);
    }
  }, [code, userToken, navigate]);

  useEffect(() => { refresh(); }, [refresh]);

  const goToNext = useCallback(async (nextCode) => {
    if (getToken(nextCode)) return navigate(`/session/${nextCode}`);
    try {
      const { userToken: token } = await sessions.join(nextCode, info.me.name);
      saveToken(nextCode, token);
      navigate(`/session/${nextCode}`);
    } catch {
      navigate(`/join/${nextCode}`);
    }
  }, [info, navigate]);

  useSocket(code, userToken, {
    connect: refresh,
    'session:users': ({ users }) => update({ users }),
    'session:started': () => update({ status: 'active' }),
    'session:match': ({ movie }) => update({ status: 'matched', matchedMovie: movie }),
    'session:ended': ({ reason }) => {
      update({ status: 'ended' });
      if (reason === 'idle') showToast('Session timed out');
    },
    'session:next': ({ code: nextCode }) => {
      update({ nextCode });
      if (info?.me && !info.me.isAdmin) goToNext(nextCode);
    },
  });

  // Keep the next few movies loaded, wherever we are in the deck
  const status = info?.status;
  const total = info?.totalMovies || 0;
  let missing = -1;
  for (let i = currentIndex; i < Math.min(currentIndex + LOAD_AHEAD, total); i++) {
    if (!movies[i]) { missing = i; break; }
  }

  useEffect(() => {
    if (status !== 'active' || missing < 0 || moviesFailed || fetchingRef.current) return;
    fetchingRef.current = true;
    sessions.getMovies(code, missing, PAGE_SIZE, userToken)
      .then(data => {
        fetchingRef.current = false;
        setMovies(prev => {
          const next = { ...prev };
          data.movies.forEach((m, i) => { next[missing + i] = m; });
          return next;
        });
      })
      .catch(err => {
        fetchingRef.current = false;
        if (err.status === 409) refresh();
        else setMoviesFailed(true);
      });
  }, [status, missing, moviesFailed, code, userToken, refresh]);

  /**
   * Runs once the card has animated away. Returns false if the swipe wasn't
   * saved, which brings the card back.
   */
  const handleSwipe = async (liked) => {
    const movie = movies[currentIndex];
    if (!movie || swipingRef.current) return false;

    swipingRef.current = true;
    movesRef.current++;
    setBusy(true);
    try {
      const { match } = await sessions.swipe(code, userToken, { movieKey: movie.plex_rating_key, liked });
      if (match) update({ status: 'matched', matchedMovie: match });
      else setCurrentIndex(currentIndex + 1);
      return true;
    } catch (err) {
      swipingRef.current = false;
      if (err.status === 409 || err.status === 403) await refresh();
      else showToast('Connection issue — please swipe again');
      return false;
    } finally {
      swipingRef.current = false;
      setBusy(false);
    }
  };

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      showToast(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const start = () => run(async () => {
    await sessions.start(code, userToken);
    update({ status: 'active' });
  });

  const undo = () => run(async () => {
    movesRef.current++;
    const data = await sessions.undo(code, userToken);
    setCurrentIndex(data.currentIndex);
  });

  const pick = (movie) => {
    if (!window.confirm(`Watch "${movie.title}"? This ends the session.`)) return;
    run(async () => {
      const { match } = await sessions.pick(code, userToken, movie.plex_rating_key);
      update({ status: 'matched', matchedMovie: match });
    });
  };

  const exit = () => {
    if (info.me.isAdmin) {
      if (!window.confirm('End this session for everyone?')) return;
      run(async () => {
        await sessions.end(code, userToken);
        update({ status: 'ended' });
      });
    } else {
      if (!window.confirm('Leave this session?')) return;
      run(async () => {
        await sessions.leave(code, userToken);
        leavingRef.current = true;
        clearToken(code);
        navigate('/');
      });
    }
  };

  if (!info) {
    return (
      <div className="loading">
        {failed ? (
          <>
            <span>Couldn't load the session.</span>
            <button className="btn btn-secondary" onClick={refresh}>Try again</button>
          </>
        ) : <div className="spinner" />}
      </div>
    );
  }

  if (isOver(status)) {
    return (
      <MatchScreen
        key={status}
        code={code}
        userToken={userToken}
        info={info}
        onPlayAgain={() => navigate(`/create?from=${code}`)}
        onJoinNext={() => (info.me ? goToNext(info.nextCode) : navigate(`/session/${info.nextCode}`))}
        onHome={() => navigate('/')}
      />
    );
  }

  if (status === 'waiting') {
    return <Lobby code={code} info={info} busy={busy} onStart={start} onExit={exit} />;
  }

  const { me, users } = info;
  const currentMovie = movies[currentIndex];
  const isDone = currentIndex >= total;
  const turned = turnedIndex === currentIndex;
  const turn = () => setTurnedIndex(turned ? null : currentIndex);
  const stillSwiping = users.filter(u => u.id !== me.id && u.voting && !u.finished).length;

  return (
    <div className="swipe-page">
      <div className="swipe-header">
        {me.isAdmin && (
          <button className="btn btn-ghost btn-icon" onClick={() => navigate('/')} aria-label="Home"><Icon name="back" weight={3} /></button>
        )}
        <button className="btn btn-ghost swipe-code" onClick={copyInvite} aria-label={`Copy invite link for ${code}`}>
          {code}<Icon name="copy" size={16} />
        </button>
        <span className="swipe-count">{Math.min(currentIndex + 1, total).toLocaleString()} of {total.toLocaleString()}</span>
        <button className="btn btn-ghost" onClick={() => setShowUsers(v => !v)} aria-expanded={showUsers} aria-label="Participants">
          <Icon name="people" size={19} />{users.filter(u => u.voting).length}
        </button>
      </div>

      {showUsers && (
        <div className="users-panel">
          <Participants users={users} meId={me.id} />
          <button className="btn btn-dark btn-full" onClick={exit} disabled={busy}>
            {me.isAdmin ? 'End session' : 'Leave session'}
          </button>
        </div>
      )}

      {isDone ? (
        <div className="done-area">
          <h1>You've seen them all!</h1>
          <p className="hint">
            {stillSwiping > 0
              ? `${stillSwiping} ${stillSwiping === 1 ? 'person is' : 'people are'} still swiping. A match can still happen.`
              : me.isAdmin ? 'No match. Pick one of the favorites below.' : 'No match. The host can pick a favorite.'}
          </p>
          <Results
            code={code}
            userToken={userToken}
            refreshKey={users}
            onPick={me.isAdmin ? pick : undefined}
          />
          <button className="btn btn-secondary btn-full" onClick={undo} disabled={busy}><Icon name="undo" size={20} />Undo last swipe</button>
        </div>
      ) : (
        <>
          <div className="swipe-deck-area">
            {currentMovie ? (
              // The boxes behind stay mounted across swipes, so they glide forward.
              // The top one remounts for each movie, which resets the drag.
              <div className="swipe-deck">
                {[1, 0].map(depth => {
                  const movie = movies[currentIndex + 1 + depth];
                  return movie && <StackCard key={movie.plex_rating_key} movie={movie} depth={depth} />;
                })}
                <MovieCard
                  key={currentIndex}
                  ref={cardRef}
                  movie={currentMovie}
                  onSwipe={handleSwipe}
                  onTurn={turn}
                  turned={turned}
                  disabled={busy}
                />
              </div>
            ) : moviesFailed ? (
              <div className="hint">
                <p>Couldn't load movies.</p>
                <button className="btn btn-secondary" onClick={() => setMoviesFailed(false)}>Try again</button>
              </div>
            ) : (
              <div className="spinner" />
            )}
          </div>
          {currentMovie && (
            <div className="swipe-caption">
              <h1>{currentMovie.title}</h1>
              <p>{[currentMovie.year, formatDuration(currentMovie.duration), formatRating(currentMovie), ...(currentMovie.genres || []).slice(0, 2)].filter(Boolean).join(', ')}</p>
            </div>
          )}
          {currentMovie && (
            <SwipeActions
              onLike={() => cardRef.current?.triggerSwipe('right')}
              onPass={() => cardRef.current?.triggerSwipe('left')}
              onTurn={turn}
              turned={turned}
              onUndo={undo}
              canUndo={currentIndex > 0}
              disabled={busy}
            />
          )}
        </>
      )}
    </div>
  );
}
