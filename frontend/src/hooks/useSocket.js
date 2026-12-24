import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

/**
 * Subscribe to a session. `handlers` maps event names to callbacks; `connect`
 * fires on every (re)connection so the caller can catch up on missed events.
 */
export function useSocket(sessionCode, userToken, handlers) {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (!sessionCode || !userToken) return;
    const socket = io({ transports: ['websocket', 'polling'] });

    socket.on('connect', () => {
      socket.emit('session:join', { sessionCode, userToken });
      latest.current.connect?.();
    });
    socket.onAny((event, payload) => latest.current[event]?.(payload));

    return () => socket.disconnect();
  }, [sessionCode, userToken]);
}
