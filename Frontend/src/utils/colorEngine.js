const SAMPLE_DIM = 72;

export function toHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.round(v).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l * 100];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;

  return [h * 60, s * 100, l * 100];
}

function hslToHex(h, s, l) {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;

  let r;
  let g;
  let b;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Perceptual Color-Theory Theme Engine:
 * Clamps lightness L into [16%, 42%] while preserving hue & chroma so even
 * pure-white or pure-black images produce a rich architectural tone that
 * dissolves cleanly upward from #FFFFFF without white-on-white collapse.
 */
export function applyAdaptiveTheme(r, g, b) {
  const [rawH, rawS, rawL] = rgbToHsl(r, g, b);
  const isNeutral = rawS < 8;
  const h = isNeutral ? 218 : rawH;
  const s = isNeutral ? 24 : Math.max(24, Math.min(72, rawS));
  const l = Math.max(16, Math.min(42, rawL));

  const hex = hslToHex(h, s, l);
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const cr = (num >> 16) & 255;
  const cg = (num >> 8) & 255;
  const cb = num & 255;

  const root = document.documentElement.style;
  root.setProperty('--bg-main', hex);
  root.setProperty('--ink', '#F5F5F7');
  root.setProperty('--ink-muted', 'rgba(245, 245, 247, 0.72)');
  root.setProperty('--surface', 'rgba(255, 255, 255, 0.07)');
  root.setProperty('--border', 'rgba(255, 255, 255, 0.16)');

  return { hex, rgbNorm: [cr / 255, cg / 255, cb / 255], isLight: false };
}

/**
 * Extracts the dominant color using a quantized 3D histogram with
 * slight chromatic boost, and locates the closest matching pixel
 * inside the central safe zone for the flood origin seed.
 */
export function extractDominantColorAndSeed(imgSource) {
  const off = document.createElement('canvas');
  off.width = SAMPLE_DIM;
  off.height = SAMPLE_DIM;
  const octx = off.getContext('2d');
  octx.drawImage(imgSource, 0, 0, SAMPLE_DIM, SAMPLE_DIM);
  const samplePixels = octx.getImageData(0, 0, SAMPLE_DIM, SAMPLE_DIM).data;

  const buckets = new Map();
  for (let i = 0; i < samplePixels.length; i += 4) {
    if (samplePixels[i + 3] < 128) continue;
    const r = samplePixels[i];
    const g = samplePixels[i + 1];
    const b = samplePixels[i + 2];

    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let entry = buckets.get(key);
    if (!entry) {
      entry = { count: 0, r: 0, g: 0, b: 0 };
      buckets.set(key, entry);
    }

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const lumNorm = (maxC + minC) / 510;
    const whitePenalty = lumNorm > 0.78 ? 0.35 : 1.0;
    const satBoost = (1.0 + ((maxC - minC) / 255) * 0.65) * whitePenalty;

    entry.count += satBoost;
    entry.r += r * satBoost;
    entry.g += g * satBoost;
    entry.b += b * satBoost;
  }

  let best = { count: 1, r: 18, g: 22, b: 28 };
  buckets.forEach((b) => {
    if (b.count > best.count) best = b;
  });

  const domR = best.r / best.count;
  const domG = best.g / best.count;
  const domB = best.b / best.count;

  let bestDist = Infinity;
  let bestX = 0.5;
  let bestY = 0.48;
  const minIdx = Math.floor(SAMPLE_DIM * 0.26);
  const maxIdx = Math.floor(SAMPLE_DIM * 0.74);

  for (let y = minIdx; y <= maxIdx; y++) {
    for (let x = minIdx; x <= maxIdx; x++) {
      const i = (y * SAMPLE_DIM + x) * 4;
      const dr = samplePixels[i] - domR;
      const dg = samplePixels[i + 1] - domG;
      const db = samplePixels[i + 2] - domB;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestX = (x + 0.5) / SAMPLE_DIM;
        bestY = (y + 0.5) / SAMPLE_DIM;
      }
    }
  }

  return {
    r: domR,
    g: domG,
    b: domB,
    hex: toHex(domR, domG, domB),
    originUv: [bestX, bestY],
  };
}

/**
 * Downscales an image to at most maxDim px for smooth mobile GPU memory.
 */
export function prepareTextureCanvas(img, maxDim = 1440) {
  const srcW = img.naturalWidth || img.width || 1024;
  const srcH = img.naturalHeight || img.height || 1024;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  return { canvas, width, height };
}

/**
 * Procedural fallback studio artwork if network image loading fails.
 */
export function generateFallbackArtwork() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 1024, 1024);
  g.addColorStop(0, '#182436');
  g.addColorStop(0.55, '#274059');
  g.addColorStop(1, '#d97742');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.fillStyle = '#0e1726';
  ctx.beginPath();
  ctx.moveTo(0, 740);
  ctx.bezierCurveTo(280, 420, 620, 860, 1024, 520);
  ctx.lineTo(1024, 1024);
  ctx.lineTo(0, 1024);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(244, 211, 161, 0.9)';
  ctx.beginPath();
  ctx.arc(690, 310, 110, 0, Math.PI * 2);
  ctx.fill();

  return c;
}
