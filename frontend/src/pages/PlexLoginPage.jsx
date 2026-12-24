import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { account } from '../api/index.js';
import { PlexSignIn } from '../components/PlexSignIn.jsx';
import { useApp } from '../context/AppContext.jsx';

const MESSAGES = {
  denied: "This Plex account doesn't have access to this server. Ask its owner to share their library with you.",
  expired: 'That sign-in has expired. Please try again.',
};

/** Where Plex sends people back to. Waits for Plex to confirm the sign-in. */
export function PlexLoginPage() {
  const navigate = useNavigate();
  const { checkStatus } = useApp();
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    let timer;
    let stopped = false;
    let failures = 0;

    const check = async () => {
      try {
        const { status } = await account.checkLogin();
        failures = 0;
        if (stopped) return;
        if (status === 'ok') {
          await checkStatus();
          navigate('/', { replace: true });
          return;
        }
        if (status !== 'pending') {
          setProblem(status);
          return;
        }
      } catch {
        if (stopped) return;
        if (++failures >= 5) {
          setProblem('expired');
          return;
        }
      }
      timer = setTimeout(check, 2000);
    };
    // Deferred so React's development double-mount only sends one check
    timer = setTimeout(check, 0);
    return () => { stopped = true; clearTimeout(timer); };
  }, [checkStatus, navigate]);

  return (
    <div className="join-page">
      <div className="join-card">
        {problem ? (
          <>
            <div className="join-icon">😕</div>
            <h2 style={{ marginBottom: '0.5rem' }}>Couldn't sign in</h2>
            <p className="lobby-subtitle" style={{ marginBottom: '1.25rem' }}>{MESSAGES[problem]}</p>
            <PlexSignIn />
          </>
        ) : (
          <>
            <div className="spinner" style={{ margin: '0 auto 1.25rem' }} />
            <h2>Signing you in…</h2>
          </>
        )}
        <Link to="/" className="btn btn-ghost btn-full" style={{ marginTop: '0.75rem' }}>Back</Link>
      </div>
    </div>
  );
}
