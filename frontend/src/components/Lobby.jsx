import { Participants } from './Participants.jsx';
import { ShareSession } from './ShareSession.jsx';

export function Lobby({ code, info, busy, onStart, onExit }) {
  const isHost = info.me.isAdmin;
  return (
    <div className="lobby">
      <div className="lobby-content">
        <h2>{isHost ? 'Invite your group' : "You're in!"}</h2>
        <p className="lobby-subtitle">
          {isHost
            ? `${info.totalMovies.toLocaleString()} movies ready. People can still join after you start.`
            : 'Waiting for the host to start…'}
        </p>
        <ShareSession code={code} />
        <Participants users={info.users} meId={info.me.id} />
        {isHost && (
          <button className="btn btn-primary btn-lg btn-full" onClick={onStart} disabled={busy}>
            Start swiping
          </button>
        )}
        {isHost && info.users.length < 2 && (
          <p className="lobby-subtitle">A match needs at least two people.</p>
        )}
        <button className="btn btn-ghost btn-full" onClick={onExit}>
          {isHost ? 'Cancel session' : 'Leave'}
        </button>
      </div>
    </div>
  );
}
