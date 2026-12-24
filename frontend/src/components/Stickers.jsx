import { genreStyle, getStickers } from '../utils/stickers.js';

const POINTS = 44;
const BURST = Array.from({ length: POINTS * 2 }, (_, i) => {
  const angle = (i / POINTS) * Math.PI;
  const radius = i % 2 ? 44 : 49.5;
  return `${(50 + radius * Math.cos(angle)).toFixed(1)},${(50 + radius * Math.sin(angle)).toFixed(1)}`;
}).join(' ');

function GenreSticker({ text }) {
  const { label, color, ink, font, size, drop, weight = 400, style } = genreStyle(text);
  return (
    <svg viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="49.5" fill={color} />
      <circle cx="50" cy="50" r="45" fill="none" stroke={ink} strokeWidth="1.6" />
      <text
        x="50" y="50" dy={size * drop} textAnchor="middle" fill={ink}
        style={{ fontFamily: `'${font}', Archivo, sans-serif`, fontWeight: weight, fontStyle: style, fontSize: size }}
      >
        {label}
      </text>
    </svg>
  );
}

const STICKERS = {
  genre: GenreSticker,
  new: () => (
    <svg viewBox="0 0 100 100">
      <polygon points={BURST} fill="#ffe100" />
      <text x="50" y="49" textAnchor="middle" fill="#d92c26" className="sticker-loud" fontSize="27">NEW</text>
      <text x="50" y="65" textAnchor="middle" fill="#17171a" className="sticker-loud" fontSize="14.5">ARRIVAL</text>
    </svg>
  ),
  price: ({ text }) => text,
  staff: () => <>STAFF PICK</>,
  rewind: () => <>Be kind,<br />rewind</>,
};

/** Where to cut a peeling corner, and how to fold it over the cut. `--peel` is set per kind in the CSS. */
function peelStyles({ right, bottom, amount }) {
  const x = (inset) => (right ? `calc(100% - ${inset})` : inset);
  const y = (inset) => (bottom ? `calc(100% - ${inset})` : inset);
  const cut = `calc(var(--peel) * ${amount.toFixed(2)})`;
  const half = `calc(var(--peel) * ${(amount / 2).toFixed(2)})`;
  const mirror = right === bottom ? -1 : 1;
  return {
    face: { clipPath: `polygon(${x(cut)} ${y('0%')}, ${x('0%')} ${y(cut)}, ${x('0%')} ${y('100%')}, ${x('100%')} ${y('100%')}, ${x('100%')} ${y('0%')})` },
    flap: {
      clipPath: `polygon(${x(cut)} ${y('0%')}, ${x('0%')} ${y(cut)}, ${x('0%')} ${y('0%')})`,
      transformOrigin: `${x(half)} ${y(half)}`,
      transform: `matrix(0, ${mirror}, ${mirror}, 0, 0, 0)`,
    },
  };
}

/** Stickers from the video store, stuck around the edges of the cover. */
export function Stickers({ movie }) {
  return getStickers(movie).map(({ kind, text, x, y, tilt, peel }) => {
    const Sticker = STICKERS[kind];
    const peeling = peel && peelStyles(peel);
    return (
      <div
        key={kind} className={`sticker sticker-${kind}`} aria-hidden="true"
        style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) rotate(${tilt}deg)` }}
      >
        <div className="sticker-face" style={peeling?.face}><Sticker text={text} /></div>
        {peeling && (
          <div className="sticker-flap">
            <div style={peeling.flap}>
              {kind === 'new' && <svg viewBox="0 0 100 100"><polygon points={BURST} fill="#efeadd" /></svg>}
            </div>
          </div>
        )}
      </div>
    );
  });
}
