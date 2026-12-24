import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stripes } from '../components/Icon.jsx';
import { PlexSignIn } from '../components/PlexSignIn.jsx';
import { useApp } from '../context/AppContext.jsx';

export function EnterCodePage() {
  const navigate = useNavigate();
  const { account, plexConfigured } = useApp();
  const [code, setCode] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (code.length === 4) navigate(`/join/${code}`);
  };

  return (
    <div className="join-page">
      <form className="join-card" onSubmit={submit}>
        <Stripes />
        <h1>Join a session</h1>
        <p className="hint">Enter the 4-character code from your host.</p>
        <div className="form-group">
          <input
            className="form-input code-input"
            aria-label="Session code"
            placeholder="CODE"
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
          />
        </div>
        <button className="btn btn-primary btn-lg btn-full" disabled={code.length !== 4}>Continue</button>
        {account ? (
          <Link to="/" className="btn btn-ghost btn-full">Home</Link>
        ) : (
          <div className="sign-in-section">
            {plexConfigured && (
              <>
                <p className="hint">Want to start your own session?</p>
                <PlexSignIn />
              </>
            )}
            <Link to="/admin/login" className="admin-link">Admin sign in</Link>
          </div>
        )}
      </form>
    </div>
  );
}
