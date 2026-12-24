/** Everyone in the session, written on the lines of a tape label. */
export function Participants({ users, meId, minLines = 0 }) {
  return (
    <ul className="label-lines">
      {users.map(user => {
        const notes = [
          user.isAdmin && 'Host',
          user.id === meId && 'You',
          user.finished && 'Done',
          !user.voting && 'Away',
        ].filter(Boolean);
        return (
          <li key={user.id} className={user.voting ? '' : 'away'}>
            <span className="handwritten">{user.name}</span>
            <span className="label-note">{notes.join(', ') || 'Here'}</span>
          </li>
        );
      })}
      {Array.from({ length: Math.max(0, minLines - users.length) }, (_, i) => <li key={`empty-${i}`} aria-hidden="true" />)}
    </ul>
  );
}
