import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { sessions } from '../api/index.js';
import { useApp } from '../context/AppContext.jsx';
import { getSavedName, getToken, saveName, saveToken } from '../utils/session.js';

export function JoinPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { showToast } = useApp();

  const [name, setName] = useState(getSavedName);
  const [joining, setJoining] = useState(false);
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);

  const upperCode = code?.toUpperCase();

  useEffect(() => {
    if (!upperCode) return;

    // Check if we already have a token for this session
    if (getToken(upperCode)) {
      navigate(`/session/${upperCode}`, { replace: true });
      return;
    }

    sessions.get(upperCode)
      .then(data => {
        if (['matched', 'ended'].includes(data.status)) setError('This session has already ended.');
        else setSession(data);
      })
      .catch(err => setError(err.status === 404
        ? 'Check the code and try again.'
        : err.message || 'Could not reach the server.'));
  }, [upperCode]);

  const handleJoin = async () => {
    if (!name.trim()) {
      showToast('Please enter your name');
      return;
    }
    setJoining(true);
    try {
      const data = await sessions.join(upperCode, name.trim());
      saveToken(upperCode, data.userToken);
      saveName(name.trim());
      navigate(`/session/${upperCode}`);
    } catch (err) {
      showToast(err.message || 'Failed to join session');
      setJoining(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleJoin();
  };

  if (error) {
    return (
      <div className="join-page">
        <div className="join-card">
          <div className="join-icon">😕</div>
          <h2 style={{ marginBottom: '0.5rem' }}>Can't Join</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>{error}</p>
          <button className="btn btn-secondary btn-full" onClick={() => navigate('/join')}>
            Enter another code
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="join-page">
      <div className="join-card">
        <div className="join-icon">🎬</div>
        <h2 style={{ marginBottom: '0.25rem' }}>Join Session</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          {session ? `${session.userCount} ${session.userCount === 1 ? 'person' : 'people'} in this session` : 'Loading...'}
        </p>

        <div className="join-code-display">
          <div className="session-code">
            {upperCode?.split('').map((char, i) => (
              <div key={i} className="session-code-char">{char}</div>
            ))}
          </div>
        </div>

        {session?.totalMovies > 0 && (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '1.5rem' }}>
            {session.totalMovies} movies to swipe through
          </p>
        )}

        <div className="form-group">
          <input
            className="form-input"
            placeholder="Enter your name"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={30}
            autoFocus
          />
        </div>

        <button
          className="btn btn-primary btn-lg btn-full"
          onClick={handleJoin}
          disabled={joining || !session || !name.trim()}
        >
          {joining ? 'Joining...' : 'Join Session →'}
        </button>
      </div>
    </div>
  );
}
