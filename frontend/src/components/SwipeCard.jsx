import { forwardRef, memo, useImperativeHandle } from 'react';
import { useSwipe } from '../hooks/useSwipe.js';
import { Icon } from './Icon.jsx';
import { BoxBack, VhsBox } from './VhsBox.jsx';

/** A box waiting behind the top one. Depth 0 is next. */
export const StackCard = memo(function StackCard({ movie, depth }) {
  return (
    <div className={`swipe-card stack-card depth-${depth}`} aria-hidden="true">
      <VhsBox movie={movie} />
    </div>
  );
});

export const MovieCard = forwardRef(function MovieCard({ movie, onSwipe, onTurn, turned, disabled }, ref) {
  const { cardStyle, dragX, isDragging, likeOpacity, passOpacity, triggerSwipe, handlers } =
    useSwipe({ onSwipe, onTap: onTurn, disabled });

  useImperativeHandle(ref, () => ({ triggerSwipe }), [triggerSwipe]);

  return (
    <div className={`swipe-card top-card${isDragging ? ' dragging' : ''}`} style={cardStyle} {...handlers}>
      {/* Its own element, so the entrance animation doesn't fight the drag transform */}
      <div className="top-card-entrance">
        <VhsBox movie={movie} turned={turned} spin={dragX * 0.14} back={<BoxBack movie={movie} onTurn={onTurn} />} />
      </div>
      <div className="swipe-stamp stamp-like" style={{ opacity: likeOpacity }} aria-hidden="true">Like</div>
      <div className="swipe-stamp stamp-pass" style={{ opacity: passOpacity }} aria-hidden="true">Pass</div>
    </div>
  );
});

export function SwipeActions({ onLike, onPass, onTurn, turned, onUndo, canUndo, disabled }) {
  return (
    <div className="swipe-actions">
      <button className="btn btn-secondary btn-icon" onClick={onUndo} disabled={disabled || !canUndo} aria-label="Undo last swipe">
        <Icon name="undo" />
      </button>
      <button className="btn btn-dark" onClick={onPass} disabled={disabled}><Icon name="close" size={20} weight={3.4} />Pass</button>
      <button className="btn btn-primary" onClick={onLike} disabled={disabled}><Icon name="heart" size={20} />Like</button>
      <button className="btn btn-secondary btn-icon" onClick={onTurn} aria-label={turned ? 'Show the front of the box' : 'Read the back of the box'}>
        <Icon name="turn" size={24} />
      </button>
    </div>
  );
}
