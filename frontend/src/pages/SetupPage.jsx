import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { auth, waitForSync } from '../api/index.js';
import { Stripes } from '../components/Icon.jsx';
import { useApp } from '../context/AppContext.jsx';

const POLL_INTERVAL = 2000;

export function SetupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { checkStatus, showToast } = useApp();

  const [step, setStep] = useState('welcome'); // welcome | polling | servers | library | syncing | done
  const [pinId, setPinId] = useState(null);
  const [servers, setServers] = useState([]);
  const [selectedServer, setSelectedServer] = useState(null);
  const [libraries, setLibraries] = useState([]);
  const [error, setError] = useState(null);
  const [movieCount, setMovieCount] = useState(null);
  const pollRef = useRef(null);

  // Handle callback from Plex OAuth
  useEffect(() => {
    const isCallback = searchParams.get('plexCallback');
    const storedPinId = sessionStorage.getItem('plexPinId');
    if (isCallback && storedPinId) {
      setPinId(storedPinId);
      setStep('polling');
      startPolling(storedPinId);
    }
  }, []);

  const startPlexAuth = async () => {
    setError(null);
    try {
      const forwardUrl = `${window.location.origin}/setup?plexCallback=1`;
      const { pinId: id, authUrl } = await auth.requestPin(forwardUrl);
      sessionStorage.setItem('plexPinId', id);
      setPinId(id);
      setStep('polling');

      // Open Plex auth in same window
      window.location.href = authUrl;
    } catch (err) {
      setError(err.message);
    }
  };

  const startPolling = (id) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const data = await auth.pollPin(id);
        if (data.authenticated) {
          clearInterval(pollRef.current);
          sessionStorage.removeItem('plexPinId');
          // Show the list even for one server, so a failed connection can be retried
          setServers(data.servers || []);
          setStep('servers');
          if (data.servers?.length === 1) handleServerSelect(data.servers[0]);
        }
      } catch (err) {
        clearInterval(pollRef.current);
        setError('Authentication failed. Please try again.');
        setStep('welcome');
      }
    }, POLL_INTERVAL);
  };

  useEffect(() => () => clearInterval(pollRef.current), []);

  const handleServerSelect = async (server) => {
    setSelectedServer(server);
    setError(null);
    try {
      const data = await auth.saveServer({
        machineIdentifier: server.machineIdentifier,
        connections: server.connections,
        serverName: server.name,
      });
      setLibraries(data.libraries || []);
      if (data.libraries?.length === 1) {
        handleLibrarySelect(data.libraries[0]);
      } else {
        setStep('library');
      }
    } catch (err) {
      setError(err.message || 'Failed to connect to server');
    }
  };

  const handleLibrarySelect = async (library) => {
    setError(null);
    setStep('syncing');
    try {
      await auth.saveLibrary(library.key || library.id);
      setMovieCount(await waitForSync());
      await checkStatus();
      setStep('done');
    } catch (err) {
      setError(err.message ? `Sync failed: ${err.message}` : 'Failed to set library');
      setStep('library');
    }
  };

  const handleDone = () => navigate('/');

  return (
    <div className="setup-page">
      <Stripes />
      {step === 'welcome' && (
        <>
          <h1>WatchWithMe</h1>
          <p className="hint">
            Connect your Plex library and find the perfect movie to watch together.
          </p>

          <ol className="setup-steps">
            <li><b>Connect to Plex</b> with your Plex account</li>
            <li><b>Select your library</b> of movies</li>
            <li><b>Start swiping</b> and find your match</li>
          </ol>

          {error && (
            <div className="error-text">
              {error}
            </div>
          )}

          <button className="btn btn-primary btn-lg" onClick={startPlexAuth}>
            Connect to Plex
          </button>
        </>
      )}

      {step === 'polling' && (
        <>
          <div className="spinner" />
          <h1>Waiting for Plex</h1>
          <p className="hint">
            Complete authentication in the Plex window, then come back here.
          </p>
          <button
            className="btn btn-ghost"
            onClick={() => { clearInterval(pollRef.current); setStep('welcome'); }}
          >
            Cancel
          </button>
        </>
      )}

      {step === 'servers' && (
        <>
          <h1>Choose a server</h1>
          <p className="hint">
            Select the Plex server to use
          </p>
          <div className="setup-list">
            {servers.map(server => (
              <button
                key={server.machineIdentifier}
                className="btn btn-secondary btn-lg"
                onClick={() => handleServerSelect(server)}
              >
                {server.name}
              </button>
            ))}
          </div>
          {error && <div className="error-text">{error}</div>}
        </>
      )}

      {step === 'library' && (
        <>
          <h1>Choose a library</h1>
          <p className="hint">
            Select your movie library
          </p>
          <div className="setup-list">
            {libraries.map(lib => (
              <button
                key={lib.key}
                className="btn btn-secondary btn-lg"
                onClick={() => handleLibrarySelect(lib)}
              >
                {lib.title}{lib.count ? ` (${lib.count.toLocaleString()} movies)` : ''}
              </button>
            ))}
          </div>
          {error && <div className="error-text">{error}</div>}
        </>
      )}

      {step === 'syncing' && (
        <>
          <div className="spinner" />
          <h1>Syncing library</h1>
          <p className="hint">
            Fetching your movies from Plex. This may take a moment for large libraries.
          </p>
        </>
      )}

      {step === 'done' && (
        <>
          <h1>All set!</h1>
          {movieCount !== null && (
            <p className="hint">
              Synced {movieCount.toLocaleString()} movies from your Plex library
            </p>
          )}
          <button className="btn btn-primary btn-lg" onClick={handleDone}>
            Start watching
          </button>
        </>
      )}
    </div>
  );
}
