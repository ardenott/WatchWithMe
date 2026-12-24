import { useRef, useState, useCallback, useEffect } from 'react';

const SWIPE_THRESHOLD = 80;
const TAP_DISTANCE = 6;

/** `onSwipe(liked)` runs after the exit animation; if it resolves to false the card returns. */
export function useSwipe({ onSwipe, onTap, disabled = false }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  // 'idle' | 'exiting-right' | 'exiting-left'
  const [exitState, setExitState] = useState('idle');
  const startPos = useRef(null);
  const exitTimerRef = useRef(null);
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;

  // Clean up any pending swipe timer on unmount
  useEffect(() => () => clearTimeout(exitTimerRef.current), []);

  const triggerSwipe = useCallback(
    (direction) => {
      // Guard: don't re-trigger during an exit animation
      if (disabled || exitState !== 'idle') return;

      setExitState(direction === 'right' ? 'exiting-right' : 'exiting-left');
      setIsDragging(false);

      // Notify parent after animation completes
      exitTimerRef.current = setTimeout(async () => {
        const saved = await onSwipeRef.current(direction === 'right');
        if (!saved) {
          setOffset({ x: 0, y: 0 });
          setExitState('idle');
        }
      }, 400);
    },
    [disabled, exitState]
  );

  const onStart = useCallback(
    (e) => {
      if (disabled || exitState !== 'idle') return;
      if (e.button > 0) return;
      startPos.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
    },
    [disabled, exitState]
  );

  const onMove = useCallback(
    (e) => {
      if (!startPos.current) return;
      setOffset({ x: e.clientX - startPos.current.x, y: e.clientY - startPos.current.y });
    },
    []
  );

  const onEnd = useCallback((e) => {
    if (!startPos.current) return;
    // From the event, not state: a quick flick can end before the last move has rendered
    const x = e.clientX - startPos.current.x;
    const y = e.clientY - startPos.current.y;
    startPos.current = null;
    setIsDragging(false);

    if (Math.abs(x) >= SWIPE_THRESHOLD) {
      setOffset({ x, y });
      triggerSwipe(x > 0 ? 'right' : 'left');
    } else {
      // Snap back: reset offset with spring transition
      setOffset({ x: 0, y: 0 });
      if (Math.hypot(x, y) < TAP_DISTANCE) onTap?.();
    }
  }, [onTap, triggerSwipe]);

  const onCancel = useCallback(() => {
    setIsDragging(false);
    startPos.current = null;
    setOffset({ x: 0, y: 0 });
  }, []);

  const rotation = offset.x * 0.03;
  const likeOpacity = Math.max(0, Math.min(offset.x / SWIPE_THRESHOLD, 1));
  const passOpacity = Math.max(0, Math.min(-offset.x / SWIPE_THRESHOLD, 1));

  // Build cardStyle based on exit state — avoids any snap-back interpolation
  let cardStyle;
  if (exitState === 'exiting-right' || exitState === 'exiting-left') {
    cardStyle = {
      transform: exitState === 'exiting-right'
        ? 'translateX(130vw) rotate(16deg)'
        : 'translateX(-130vw) rotate(-16deg)',
      opacity: 0,
      transition: 'transform 0.4s cubic-bezier(0.4, 0, 0.8, 1), opacity 0.4s ease',
      pointerEvents: 'none',
      cursor: 'grabbing',
    };
  } else if (isDragging) {
    cardStyle = {
      transform: `translateX(${offset.x}px) translateY(${offset.y * 0.2}px) rotate(${rotation}deg)`,
      transition: 'none',
      cursor: 'grabbing',
    };
  } else {
    // Idle / snapping back to center
    cardStyle = {
      transform: `translateX(${offset.x}px) translateY(${offset.y * 0.2}px) rotate(${rotation}deg)`,
      transition: 'transform 0.35s cubic-bezier(0.34, 1.2, 0.64, 1)',
      cursor: 'grab',
    };
  }

  return {
    cardStyle,
    dragX: offset.x,
    likeOpacity,
    passOpacity,
    exitState,
    isDragging,
    triggerSwipe,
    handlers: {
      onPointerDown: onStart,
      onPointerMove: onMove,
      onPointerUp: onEnd,
      onPointerCancel: onCancel,
    },
  };
}
