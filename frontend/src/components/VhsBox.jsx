import { useState } from 'react';
import { formatDuration, formatRating, imageUrl } from '../utils/movie.js';
import { posterColor } from '../utils/posterColor.js';
import { getWear, hashMovie } from '../utils/stickers.js';
import { Stripes } from './Icon.jsx';
import { Stickers } from './Stickers.jsx';

/** How worn the box is, in one of 8 patterns: 2 textures, each mirrored either way. A movie keeps its own. */
function wearClass(movie) {
  const hash = hashMovie(movie);
  return `wear-${getWear(movie)}${hash & 1 ? ' wear-b' : ''}${hash & 4 ? ' wear-flip-x' : ''}${hash & 8 ? ' wear-flip-y' : ''}`;
}

/**
 * A movie as a 3D cardboard VHS sleeve, sized by the CSS variables --max-w and --max-h.
 * `turned` shows the back, `spin` adds degrees while dragging, and `children`
 * are placed inside the box, in the same 3D space.
 */
export function VhsBox({ movie, turned = false, spin = 0, size = 'card', back = null, children }) {
  const src = imageUrl(movie.thumb, size);
  const [color, setColor] = useState(null);
  const [broken, setBroken] = useState(false);

  const colors = color && { '--body': color.body, '--ink': color.ink };

  return (
    <div className={`vhs ${wearClass(movie)}`} style={{ '--n': Math.max(movie.title.length, 6), ...colors }}>
      <div
        className="vhs-inner"
        style={{ transform: turned ? `rotateX(-5deg) rotateY(${198 + spin}deg)` : `rotateX(-7deg) rotateY(${24 + spin}deg)` }}
      >
        <div className="vhs-shadow" />
        {children}
        <div className="vhs-face vhs-front" aria-hidden={turned}>
          {src && !broken ? (
            <img
              className="vhs-poster" src={src} alt={`${movie.title} poster`} draggable={false}
              onLoad={e => setColor(posterColor(e.currentTarget))}
              onError={() => setBroken(true)}
            />
          ) : <div className="vhs-poster vhs-no-poster">{movie.title}</div>}
          <Stickers movie={movie} />
        </div>
        <div className="vhs-face vhs-spine" aria-hidden="true">
          <div className={`vhs-spine-title${movie.title.length > 26 ? ' long' : ''}`}><span>{movie.title}</span></div>
          <Stripes />
        </div>
        <div className="vhs-face vhs-right" />
        <div className="vhs-face vhs-top" />
        <div className="vhs-face vhs-back" aria-hidden={!turned}>{back}</div>
      </div>
    </div>
  );
}

function Barcode() {
  return <span className="barcode" aria-hidden="true" />;
}

/** What's printed on the back: everything there is to know about the movie. */
export function BoxBack({ movie, onTurn }) {
  const facts = [
    ['Director', movie.directors?.join(', ')],
    ['Cast', movie.actors?.slice(0, 5).map(a => (typeof a === 'string' ? a : a.name)).join(', ')],
    ['Genre', movie.genres?.join(', ')],
  ].filter(([, value]) => value);

  return (
    // Reading and scrolling must not drag the box
    <div className="box-back" onPointerDown={e => e.stopPropagation()} onClick={onTurn}>
      <h3>{movie.title}</h3>
      <p className="box-back-meta">
        {[movie.year, formatDuration(movie.duration), movie.content_rating, formatRating(movie)].filter(Boolean).join(', ')}
      </p>
      {movie.tagline && <p className="box-back-tagline">{movie.tagline}</p>}
      {movie.summary && <p>{movie.summary}</p>}
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt> <dd>{value}</dd></div>)}</dl>
      <div className="box-back-foot"><Stripes /><Barcode /></div>
    </div>
  );
}
