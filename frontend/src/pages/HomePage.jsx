import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sessions, movies, waitForSync } from '../api/index.js';
import { useApp } from '../context/AppContext.jsx';
import { Icon, Stripes } from '../components/Icon.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { VhsBox } from '../components/VhsBox.jsx';

function timeAgo(ts) {
  const diff = Math.floor(Date.now() / 1000) - ts;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

const SHELF_SIZE = 3;
const STATUS = { active: 'Swiping now', waiting: 'In the lobby', ended: 'No match' };

/** Past matches as boxes on shelves, each with a handwritten tag. */
function Shelves({ sessions: matches, onOpen }) {
  const shelves = [];
  for (let i = 0; i < matches.length; i += SHELF_SIZE) shelves.push(matches.slice(i, i + SHELF_SIZE));
  return shelves.map(shelf => (
    <div className="shelf" key={shelf[0].id}>
      {shelf.map(session => (
        <button key={session.id} className="shelf-item" onClick={() => onOpen(session)}>
          <VhsBox movie={session.matchedMovie} size="match" />
          <span className="shelf-tag">
            <span className="handwritten">{session.matchedMovie.title}</span>
            <small>{timeAgo(session.created_at)}</small>
          </span>
        </button>
      ))}
    </div>
  ));
}

function SessionList({ title, sessions: list, onOpen }) {
  if (list.length === 0) return null;
  return (
    <section className="home-list">
      <h2>{title}</h2>
      {list.map(session => (
        <button key={session.id} className="list-item" onClick={() => onOpen(session)}>
          <span className="list-text">
            <span className="list-title">{session.code}</span>
            <span className="list-meta">{session.users?.map(u => u.name).join(', ')}</span>
          </span>
          <span className="list-meta">{STATUS[session.status]}, {timeAgo(session.created_at)}</span>
        </button>
      ))}
    </section>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { account, showToast } = useApp();
  const [history, setHistory] = useState([]);
  const [movieCount, setMovieCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    sessions.list().then(d => setHistory(d.sessions || [])).catch(() => {});
    movies.count().then(d => setMovieCount(d.count || 0)).catch(() => {});
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await movies.sync();
      showToast('Library sync started');
      const count = await waitForSync();
      if (count !== null) {
        setMovieCount(count);
        showToast(`Synced ${count.toLocaleString()} movies`);
      }
    } catch (err) {
      showToast(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const openSession = (session) => navigate(`/session/${session.code}`);
  const matches = history.filter(s => s.matchedMovie);
  const open = history.filter(s => s.status === 'active' || s.status === 'waiting');
  const ended = history.filter(s => !s.matchedMovie && s.status === 'ended');

  return (
    <div className="home-page">
      <Navbar
        actions={account.isAdmin && (
          <button
            className="btn btn-ghost btn-icon"
            onClick={handleSync}
            disabled={syncing}
            aria-label="Sync library"
          >
            <span className={syncing ? 'spinning' : ''}><Icon name="sync" size={20} /></span>
          </button>
        )}
      />

      <div className="home-content">
        <Stripes />
        <h1>What are we watching?</h1>
        <p>
          {movieCount > 0
            ? `${movieCount.toLocaleString()} movies ${account.isAdmin ? 'in your library' : 'to choose from'}`
            : `No movies yet. ${account.isAdmin ? 'Try syncing your library.' : 'Ask the host to sync the library.'}`}
          {account.isAdmin && <> <Link to="/setup">Change library</Link></>}
        </p>
        <div className="home-actions">
          <button className="btn btn-primary btn-lg" onClick={() => navigate('/create')} disabled={movieCount === 0}>New session</button>
          <button className="btn btn-secondary btn-lg" onClick={() => navigate('/join')}>Enter code</button>
        </div>

        <SessionList title="Open sessions" sessions={open} onOpen={openSession} />
        <section>
          <h2>Your matches</h2>
          {matches.length > 0
            ? <Shelves sessions={matches} onOpen={openSession} />
            : <p className="empty-shelf">Movies you match on will be shelved here.</p>}
        </section>
        <SessionList title="Without a match" sessions={ended} onOpen={openSession} />
      </div>
    </div>
  );
}
