import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

export function EnterCodePage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (code.length === 4) navigate(`/join/${code}`);
  };

  return (
    <div className="join-page">
      <form className="join-card" onSubmit={submit}>
        <div className="join-icon">🎬</div>
        <h2 style={{ marginBottom: '0.25rem' }}>Join a Session</h2>
        <p className="lobby-subtitle" style={{ marginBottom: '1.5rem' }}>Enter the 4-character code from your host.</p>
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
        <Link to="/admin/login" className="btn btn-ghost btn-full" style={{ marginTop: '0.75rem' }}>Host sign in</Link>
      </form>
    </div>
  );
}
