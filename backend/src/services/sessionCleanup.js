import { getExpiredSessions, getLiveSessions } from '../db/index.js';
import { describeUsers, endSession, emit, evaluateMatch } from './sessionState.js';

const TIMEOUT_SECONDS = parseInt(process.env.SESSION_TIMEOUT_MINUTES || '120') * 60;
const CHECK_INTERVAL_MS = 15 * 1000;

const lastSent = new Map(); // code -> last broadcast user list

export function sweepSessions() {
  for (const { code } of getExpiredSessions(TIMEOUT_SECONDS)) {
    endSession(code, 'idle');
    console.log(`Session ${code} ended due to inactivity`);
  }

  // When someone's grace period lapses the remaining group may already agree
  const live = getLiveSessions();
  for (const session of live) {
    const users = describeUsers(session);
    const snapshot = JSON.stringify(users);
    if (lastSent.get(session.code) === snapshot) continue;
    lastSent.set(session.code, snapshot);
    emit(session.code, 'session:users', { users });
    evaluateMatch(session.code);
  }

  const codes = new Set(live.map(s => s.code));
  for (const code of lastSent.keys()) if (!codes.has(code)) lastSent.delete(code);
}

export function startSessionCleanup() {
  return setInterval(() => {
    try {
      sweepSessions();
    } catch (err) {
      console.error('Session sweep failed:', err);
    }
  }, CHECK_INTERVAL_MS);
}
