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

/**
 * Computes WCAG relative luminance and applies adaptive CSS variables
 * so text, cards, and borders always stay crisp over any extracted color.
 */
export function applyAdaptiveTheme(r, g, b) {
  const hex = toHex(r, g, b);
  const lin = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const isLight = lum > 0.34;

  const root = document.documentElement.style;
  root.setProperty('--bg-main', hex);
  root.setProperty('--ink', isLight ? '#111114' : '#F5F5F7');
  root.setProperty(
    '--ink-muted',
    isLight ? 'rgba(17, 17, 20, 0.68)' : 'rgba(245, 245, 247, 0.66)'
  );
  root.setProperty(
    '--surface',
    isLight ? 'rgba(17, 17, 20, 0.055)' : 'rgba(255, 255, 255, 0.065)'
  );
  root.setProperty(
    '--border',
    isLight ? 'rgba(17, 17, 20, 0.14)' : 'rgba(255, 255, 255, 0.15)'
  );

  return { hex, rgbNorm: [r / 255, g / 255, b / 255], isLight };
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
    const satBoost = 1.0 + ((maxC - minC) / 255) * 0.45;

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
