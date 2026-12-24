import { getSession, getSessionUser, touchUser } from '../db/index.js';
import { connect, disconnect } from '../services/presence.js';
import { broadcastUsers } from '../services/sessionState.js';

export function setupSocketHandlers(io) {
  io.on('connection', (socket) => {
    // An exception in a socket handler would take down the whole server
    const on = (event, handler) => socket.on(event, (...args) => {
      try {
        handler(...args);
      } catch (err) {
        console.error(`Socket handler ${event} failed:`, err.message);
      }
    });

    on('session:join', (payload) => {
      const { sessionCode, userToken } = payload || {};
      if (typeof sessionCode !== 'string' || typeof userToken !== 'string') return;
      if (socket.data.userId) return; // one session per socket

      const session = getSession(sessionCode);
      const user = getSessionUser(userToken);
      if (!session || !user || user.session_id !== session.id) return;

      socket.data.userId = user.id;
      socket.data.sessionCode = session.code;
      connect(user.id, socket.id);
      touchUser(user.id);
      socket.join(`session:${session.code}`);
      broadcastUsers(session.code);
    });

    // Swipes are kept on disconnect so the person can come back
    on('disconnect', () => {
      const { userId, sessionCode } = socket.data;
      if (!userId) return;
      disconnect(userId, socket.id);
      touchUser(userId);
      broadcastUsers(sessionCode);
    });
  });
}
