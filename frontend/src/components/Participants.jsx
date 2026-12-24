export function Participants({ users, meId }) {
  return (
    <div className="participants-list">
      {users.map(user => (
        <div key={user.id} className={`participant-item${user.voting ? '' : ' away'}`}>
          <div className={`participant-avatar${user.online ? ' online' : ''}`}>{user.name[0]?.toUpperCase()}</div>
          <span className="participant-name">{user.name}</span>
          {user.isAdmin && <span className="participant-badge">Host</span>}
          {user.id === meId && <span className="participant-badge">You</span>}
          {user.finished && <span className="participant-badge">Done</span>}
          {!user.voting && <span className="participant-badge">Away</span>}
        </div>
      ))}
    </div>
  );
}
