import { useEffect, useState } from 'react';
import { account } from '../api/index.js';
import { Navbar } from '../components/Navbar.jsx';
import { useApp } from '../context/AppContext.jsx';

export function UsersPage() {
  const { showToast } = useApp();
  const [users, setUsers] = useState(null);

  useEffect(() => {
    account.users().then(d => setUsers(d.users)).catch(err => { setUsers([]); showToast(err.message); });
  }, [showToast]);

  const toggle = async (user) => {
    try {
      setUsers((await account.setBlocked(user.id, !user.blocked)).users);
    } catch (err) {
      showToast(err.message);
    }
  };

  return (
    <div className="create-page">
      <Navbar title="Users" backTo="/" />
      <div className="users-page">
        <div>
          <p className="hint">
            Anyone your Plex server is shared with can sign in and start sessions. They appear here once they have.
          </p>
          {!users ? <div className="spinner" />
            : users.length === 0 ? <p className="hint">Nobody has signed in yet.</p>
            : users.map(user => (
              <div key={user.id} className={`list-item${user.blocked ? ' away' : ''}`}>
                <div className="list-text">
                  <div className="list-title">{user.name}</div>
                  <div className="list-meta">
                    {user.session_count} {user.session_count === 1 ? 'session' : 'sessions'}
                    {', last sign-in '}{new Date(user.last_login_at * 1000).toLocaleDateString()}
                  </div>
                </div>
                <button className="btn btn-secondary" onClick={() => toggle(user)}>
                  {user.blocked ? 'Unblock' : 'Block'}
                </button>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
