import { Icon, Stripes } from './Icon.jsx';
import { Participants } from './Participants.jsx';
import { ShareSession } from './ShareSession.jsx';

export function Lobby({ code, info, busy, onStart, onExit }) {
  const isHost = info.me.isAdmin;
  return (
    <div className="lobby">
      <div className="lobby-content">
        <button className="btn btn-ghost lobby-exit" onClick={onExit}>
          <Icon name="back" weight={3} />{isHost ? 'Cancel session' : 'Leave'}
        </button>
        <h1>{isHost ? 'Invite your group' : "You're in!"}</h1>

        <div className="label-box">
          <div className="label-box-inner">
            <div className="vhs-face vhs-spine" aria-hidden="true"><span className="handwritten">Movie night</span><Stripes /></div>
            <div className="vhs-face vhs-top" />
            <div className="label-box-front">
              <div className="label">
                <Stripes />
                <div className="label-head"><span>Session code</span><span>{info.totalMovies.toLocaleString()} movies</span></div>
                <div className="label-code">{code}</div>
                <Participants users={info.users} meId={info.me.id} minLines={4} />
              </div>
            </div>
          </div>
        </div>

        <ShareSession code={code} />

        {isHost ? (
          <>
            <button className="btn btn-primary btn-lg btn-full" onClick={onStart} disabled={busy}>Start swiping</button>
            <p className="hint">
              {info.users.length < 2 ? 'A match needs at least two people. ' : ''}People can still join after you start.
            </p>
          </>
        ) : <p className="hint">Waiting for the host to start…</p>}
      </div>
    </div>
  );
}
