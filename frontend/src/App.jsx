import { useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useApp } from './context/AppContext.jsx';
import { AdminLoginPage } from './pages/AdminLoginPage.jsx';
import { PlexLoginPage } from './pages/PlexLoginPage.jsx';
import { UsersPage } from './pages/UsersPage.jsx';
import { SetupPage } from './pages/SetupPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { CreateSessionPage } from './pages/CreateSessionPage.jsx';
import { EnterCodePage } from './pages/EnterCodePage.jsx';
import { JoinPage } from './pages/JoinPage.jsx';
import { SessionPage } from './pages/SessionPage.jsx';

function RequireAdmin({ children }) {
  const { adminLoggedIn, loading } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !adminLoggedIn) {
      navigate('/admin/login');
    }
  }, [adminLoggedIn, loading]);

  if (loading || !adminLoggedIn) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return children;
}

function RequireSetup({ children }) {
  const { account, plexConfigured, loading } = useApp();
  if (loading) return <div className="loading"><div className="spinner" /></div>;
  if (plexConfigured) return children;
  if (account?.isAdmin) return <Navigate to="/setup" replace />;
  return <div className="loading"><span>The host is still setting up the library. Check back soon.</span></div>;
}

/** The admin or a signed-in Plex user. */
function RequireAccount({ children }) {
  const { account, loading } = useApp();
  if (loading) return <div className="loading"><div className="spinner" /></div>;
  return account ? children : <Navigate to="/" replace />;
}

/** Guests land on the code screen; a brand new install goes to admin setup. */
function Landing() {
  const { account, hasAdminPassword, loading, statusFailed } = useApp();
  if (loading) return <div className="loading"><div className="spinner" /></div>;
  if (account) return <RequireSetup><HomePage /></RequireSetup>;
  if (!hasAdminPassword && !statusFailed) return <Navigate to="/admin/login" replace />;
  return <EnterCodePage />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/setup"
        element={
          <RequireAdmin>
            <SetupPage />
          </RequireAdmin>
        }
      />
      <Route path="/login" element={<PlexLoginPage />} />
      <Route path="/users" element={<RequireAdmin><UsersPage /></RequireAdmin>} />
      <Route path="/join" element={<EnterCodePage />} />
      <Route path="/join/:code" element={<JoinPage />} />
      <Route
        path="/"
        element={<Landing />}
      />
      <Route
        path="/create"
        element={
          <RequireAccount>
            <RequireSetup>
              <CreateSessionPage />
            </RequireSetup>
          </RequireAccount>
        }
      />
      <Route path="/session/:code" element={<SessionPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
