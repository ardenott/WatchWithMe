const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M5 5l14 14M19 5L5 19" />,
  copy: <path d="M9 9h11v11H9zM5 15H4V4h11v1" />,
  heart: <path fill="currentColor" d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.3-8.5 11.3z" />,
  people: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500a6.500 6.500 0 0 1 3.500 5.500" />,
  play: <path fill="currentColor" d="M7 4.500v15l12-7.500z" />,
  sync: <path d="M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 3.500L20 15M20 20v-5h-5" />,
  turn: <path d="M8 16c-3-.7-5-2.200-5-4 0-2.500 4-4.500 9-4.500s9 2 9 4.500-4 4.500-9 4.500M14.500 13L11 16.500l3.500 3.500" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3" />,
};

export function Icon({ name, size = 22, weight = 2.4 }) {
  return (
    <svg
      aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}
    >
      {PATHS[name]}
    </svg>
  );
}

/** The blank-tape rainbow. */
export function Stripes({ className = '' }) {
  return <div className={`stripes ${className}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>;
}
