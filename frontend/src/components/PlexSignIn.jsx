import { useState } from 'react';
import { account } from '../api/index.js';
import { useApp } from '../context/AppContext.jsx';

export function PlexSignIn() {
  const { showToast } = useApp();
  const [busy, setBusy] = useState(false);

  const signIn = async () => {
    setBusy(true);
    try {
      const { authUrl } = await account.login();
      window.location.href = authUrl;
    } catch (err) {
      showToast(err.message);
      setBusy(false);
    }
  };

  return (
    <button type="button" className="btn btn-plex btn-lg btn-full" onClick={signIn} disabled={busy}>
      {busy ? 'Opening Plex…' : 'Sign in with Plex'}
    </button>
  );
}
