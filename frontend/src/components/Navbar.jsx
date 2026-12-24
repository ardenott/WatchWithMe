import { Link, useNavigate } from 'react-router-dom';
import { Icon } from './Icon.jsx';
import { useApp } from '../context/AppContext.jsx';

export function Navbar({ title, backTo, actions }) {
  const navigate = useNavigate();
  const { account, handleLogout } = useApp();

  const onLogout = async () => {
    await handleLogout();
    navigate('/');
  };

  return (
    <nav className="navbar">
      <div className="navbar-title">
        {backTo ? (
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => navigate(backTo)}
            aria-label="Back"
          >
            <Icon name="back" weight={3} />
          </button>
        ) : null}
        {title ? (
          <span>{title}</span>
        ) : (
          <Link to="/" className="navbar-brand">WatchWithMe</Link>
        )}
      </div>

      <div className="navbar-actions">
        {actions}
        {account?.isAdmin && !title && (
          <Link to="/users">
            Users
          </Link>
        )}
        {account && (
          <button
            className="btn btn-ghost"
            onClick={onLogout}
          >
            Sign out
          </button>
        )}
      </div>
    </nav>
  );
}
