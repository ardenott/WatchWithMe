const cache = new Map(); // image url -> { body, ink }

/** The strongest color in a loaded poster, for the rest of its box, and a readable ink to go on it. */
export function posterColor(img) {
  if (cache.has(img.src)) return cache.get(img.src);
  let result = null;
  try {
    result = analyze(img);
  } catch {
    // Unreadable image: the box keeps its default color
  }
  cache.set(img.src, result);
  return result;
}

function analyze(img) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 24;
  const context = canvas.getContext('2d');
  context.drawImage(img, 0, 0, 16, 24);
  const { data } = context.getImageData(0, 0, 16, 24);

  // Group pixels by hue, and favor the group with the most vivid color in it
  const groups = Array.from({ length: 12 }, () => ({ weight: 0, rgb: [0, 0, 0] }));
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i], data[i + 1], data[i + 2]];
    const max = Math.max(...rgb);
    const range = max - Math.min(...rgb);
    if (range < 40) continue;
    const [r, g, b] = rgb;
    const hue = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
    const group = groups[Math.floor(hue * 2) % 12];
    const weight = (range / max) * range;
    group.weight += weight;
    rgb.forEach((value, c) => { group.rgb[c] += value * weight; });
  }
  const best = groups.reduce((a, b) => (b.weight > a.weight ? b : a));
  if (!best.weight) return null;

  const rgb = best.rgb.map(value => Math.round(value / best.weight));
  const [r, g, b] = rgb.map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { body: `rgb(${rgb.join(' ')})`, ink: luminance > 0.2 ? '#17171a' : '#ffffff' };
}
