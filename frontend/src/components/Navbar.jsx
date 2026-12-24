import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';

export function Navbar({ title, backTo, actions }) {
  const navigate = useNavigate();
  const { plexConfigured, serverName, account, handleLogout } = useApp();

  const onLogout = async () => {
    await handleLogout();
    navigate('/');
  };

  return (
    <nav className="navbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {backTo ? (
          <button
            className="btn btn-ghost"
            style={{ padding: '0.35rem 0.5rem' }}
            onClick={() => navigate(backTo)}
          >
            ←
          </button>
        ) : null}
        {title ? (
          <span style={{ fontWeight: 700, fontSize: '1rem' }}>{title}</span>
        ) : (
          <Link to="/" className="navbar-brand">
            <span className="brand-icon">🎬</span>
            WatchWithMe
          </Link>
        )}
      </div>

      <div className="navbar-actions">
        {actions}
        {account?.isAdmin && !title && (
          <Link to="/users" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textDecoration: 'none' }}>
            Users
          </Link>
        )}
        {account?.isAdmin && plexConfigured && serverName && !title && (
          <Link to="/setup" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textDecoration: 'none' }}>
            {serverName}
          </Link>
        )}
        {account && (
          <button
            className="btn btn-ghost"
            style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
            onClick={onLogout}
          >
            Sign out
          </button>
        )}
      </div>
    </nav>
  );
}
