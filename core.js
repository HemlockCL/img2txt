/* img2txt conversion core — pure functions, no DOM.
 * Loaded as a classic <script> (works from file://) and exposed as window.Img2txtCore;
 * under Node it is exported via module.exports for the tests. */
(function (root) {
'use strict';

// Every ramp goes from light (index 0, a space) to dark.
const CHARSETS = {
  short: ' .:-=+*#%@',
  long: Array.from('$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ').reverse().join(''),
  blocks: ' ░▒▓█',
};
const CHAR_ASPECT = 0.5;        // a monospace cell is roughly twice as tall as it is wide
const TRANSPARENT_CUTOFF = 0.05;
/* =====================================================================
 * Image processing — pure functions (arrays in, arrays out)
 * ===================================================================== */

function computeRows(srcW, srcH, cols) {
  return Math.max(1, Math.round(cols * (srcH / srcW) * CHAR_ASPECT));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Stretch the histogram so the 1st..99th percentile of visible pixels spans 0..255. */
function autoStretch(gray, alpha) {
  const hist = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < gray.length; i++) {
    if (alpha[i] >= 0.5) { hist[clamp(Math.round(gray[i]), 0, 255)]++; count++; }
  }
  if (count === 0) return gray.slice();
  const loTarget = count * 0.01;
  const hiTarget = count * 0.99;
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > loTarget) { lo = v; break; } }
  acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= hiTarget) { hi = v; break; } }
  const out = new Float32Array(gray.length);
  if (hi - lo < 1) { out.set(gray); return out; }
  const scale = 255 / (hi - lo);
  for (let i = 0; i < gray.length; i++) out[i] = (gray[i] - lo) * scale;
  return out;
}

/** Unsharp mask with a 3×3 blur. amount in 0..1 maps to strength 0..2. */
function sharpen(gray, cols, rows, amount) {
  if (amount <= 0) return gray;
  const k = amount * 2;
  const out = new Float32Array(gray.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= cols) continue;
          sum += gray[yy * cols + xx]; n++;
        }
      }
      const i = y * cols + x;
      out[i] = gray[i] + k * (gray[i] - sum / n);
    }
  }
  return out;
}

/**
 * Full tone pipeline. Returns brightness values 0..255 (255 = white).
 * opts: { brightness -100..100, contrast -100..100, gamma 0.2..3, sharpen 0..100, invert }
 */
function processGray(sample, opts) {
  const { gray: rawGray, alpha, cols, rows } = sample;
  const bg = opts.invert ? 0 : 255; // the brightness that maps to a space

  // Composite transparent pixels onto the background first, so edges behave.
  const gray = new Float32Array(rawGray.length);
  for (let i = 0; i < gray.length; i++) gray[i] = rawGray[i] * alpha[i] + bg * (1 - alpha[i]);

  let v = autoStretch(gray, alpha);
  v = sharpen(v, cols, rows, opts.sharpen / 100);

  const c = opts.contrast * 2.55;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const b = opts.brightness * 1.28;
  const invGamma = 1 / opts.gamma;

  for (let i = 0; i < v.length; i++) {
    let x = (v[i] - 128) * cf + 128 + b;
    x = clamp(x, 0, 255);
    x = 255 * Math.pow(x / 255, invGamma);
    // Re-composite so fully transparent areas always land on the background.
    v[i] = x * alpha[i] + bg * (1 - alpha[i]);
  }
  return v;
}

/**
 * Map brightness values to characters, optionally with Floyd–Steinberg dithering.
 * edges (optional): per-cell contour character or null. Contour cells print their character
 * and take no part in error diffusion; with edgeOnly every other cell is a space.
 */
function mapToChars(values, alpha, cols, rows, ramp, invert, dither, edges = null, edgeOnly = false) {
  const chars = Array.from(ramp);
  const L = chars.length - 1;
  const level = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const darkness = invert ? values[i] / 255 : 1 - values[i] / 255;
    level[i] = darkness * L;
  }
  const isEdge = (j) => edges !== null && edges[j] !== null;

  const lines = new Array(rows);
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (isEdge(i)) { line += edges[i]; continue; }
      if (edges !== null && edgeOnly) { line += ' '; continue; }
      if (alpha[i] < TRANSPARENT_CUTOFF) { line += chars[0]; continue; }
      const q = clamp(Math.round(level[i]), 0, L);
      line += chars[q];
      if (dither) {
        const err = level[i] - q;
        const spread = (j, w) => { if (!isEdge(j)) level[j] += err * w; };
        if (x + 1 < cols) spread(i + 1, 7 / 16);
        if (y + 1 < rows) {
          if (x > 0) spread(i + cols - 1, 3 / 16);
          spread(i + cols, 5 / 16);
          if (x + 1 < cols) spread(i + cols + 1, 1 / 16);
        }
      }
    }
    lines[y] = line;
  }
  return lines;
}

/* ---------- Edge detection ---------- */

// Sobel response of a sharp step between two cells is 4 × the step, so this ignores steps
// smaller than ~16 brightness levels. Without it, normalising to the strongest gradient
// would turn the tiny ripples of a flat image into outlines.
const MIN_EDGE_MAG = 64;
const TIE_EPS = 1e-3;

/**
 * Edge direction (perpendicular to the gradient) → character. angle in [0, 180), measured on
 * screen with y pointing down: 0 = horizontal, 45 = down-right, 90 = vertical, 135 = up-right.
 */
function edgeChar(angle) {
  if (angle < 22.5 || angle >= 157.5) return '_';
  if (angle < 67.5) return '\\';
  if (angle < 112.5) return '|';
  return '/';
}

/** Sobel gradient of a cols×rows field, with edge pixels repeated past the border. */
function sobel(field, cols, rows) {
  const n = cols * rows;
  const at = (x, y) => field[clamp(y, 0, rows - 1) * cols + clamp(x, 0, cols - 1)];
  const gx = new Float32Array(n), gy = new Float32Array(n);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      gx[i] = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)
            - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      gy[i] = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)
            - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
    }
  }
  return { gx, gy };
}

/**
 * Sobel edges on the tone-processed grid. Returns per-cell '_' '|' '/' '\\' or null.
 * The opacity boundary is traced too (alpha scaled to 0..255), so a light subject on a
 * transparent background, which composites to light-on-light, still gets an outline; each
 * cell uses whichever of the two gradients is stronger.
 * threshold 0..100 is compared with the gradient magnitude normalised to the grid maximum.
 * Lines are thinned to one cell: a cell is kept only if no neighbour across the edge has a
 * stronger gradient; on a tie the more opaque cell wins, then the darker (inkier) one — so a
 * sharp step is drawn on its dark side, and a transparency boundary on its opaque side.
 */
function detectEdges(values, alpha, cols, rows, invert, threshold) {
  const n = cols * rows;
  const tone = sobel(values, cols, rows);
  const opacity = sobel(Array.from(alpha, (a) => a * 255), cols, rows);
  const gx = new Float32Array(n), gy = new Float32Array(n), mag = new Float32Array(n);
  let maxMag = 0;
  for (let i = 0; i < n; i++) {
    const mt = Math.hypot(tone.gx[i], tone.gy[i]);
    const mo = Math.hypot(opacity.gx[i], opacity.gy[i]);
    const g = mo > mt ? opacity : tone;
    gx[i] = g.gx[i]; gy[i] = g.gy[i]; mag[i] = Math.max(mt, mo);
    if (mag[i] > maxMag) maxMag = mag[i];
  }

  const edges = new Array(n).fill(null);
  if (maxMag < MIN_EDGE_MAG) return edges;
  // Opacity first, darkness second (darkness is at most 255).
  const ink = (x, y) => {
    const i = y * cols + x;
    return alpha[i] * 1000 + (invert ? values[i] : 255 - values[i]);
  };
  const magAt = (x, y) => mag[y * cols + x];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const m = mag[i];
      if (m < MIN_EDGE_MAG || (m / maxMag) * 100 <= threshold) continue;

      // Neighbour across the edge: the gradient direction snapped to the 8 grid neighbours.
      const a = Math.atan2(gy[i], gx[i]);
      const dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a));
      let keep = true;
      for (const s of [1, -1]) {
        const xx = x + s * dx, yy = y + s * dy;
        if (xx < 0 || xx >= cols || yy < 0 || yy >= rows) continue;
        const mq = magAt(xx, yy);
        if (mq > m + TIE_EPS || (Math.abs(mq - m) <= TIE_EPS && ink(xx, yy) > ink(x, y))) keep = false;
      }
      if (!keep) continue;

      // A cell is twice as tall as wide: scale the vertical gradient so the direction is the
      // one seen on screen, not in grid units.
      let deg = (Math.atan2(gy[i] * CHAR_ASPECT, gx[i]) * 180) / Math.PI;
      deg = ((deg % 180) + 180) % 180;
      edges[i] = edgeChar((deg + 90) % 180);
    }
  }
  return edges;
}

/* ---------- Custom ramp validation ---------- */

// Characters that take no column of their own or break lines: combining marks, format
// characters (zero-width space/joiner, BOM…), controls (tab, newline…), separators, surrogates.
const INVISIBLE_RE = /[\p{M}\p{Cf}\p{Cc}\p{Zl}\p{Zp}\p{Cs}]/u;
// Emoji that render as a picture by default; they take two columns.
const EMOJI_RE = /\p{Emoji_Presentation}/u;
// East Asian Wide / Fullwidth blocks. Ambiguous-width characters (░▒▓█ ·○●…) are allowed,
// since monospace fonts render them one column wide.
const WIDE_RANGES = [
  [0x1100, 0x115F], [0x2329, 0x232A], [0x2E80, 0x303E], [0x3041, 0x33FF], [0x3400, 0x4DBF],
  [0x4E00, 0x9FFF], [0xA000, 0xA4CF], [0xA960, 0xA97F], [0xAC00, 0xD7A3], [0xF900, 0xFAFF],
  [0xFE10, 0xFE19], [0xFE30, 0xFE6F], [0xFF00, 0xFF60], [0xFFE0, 0xFFE6], [0x16FE0, 0x16FE4],
  [0x17000, 0x18AFF], [0x1B000, 0x1B2FF], [0x1F200, 0x1F2FF], [0x20000, 0x2FFFD], [0x30000, 0x3FFFD],
];

function isWide(ch) {
  if (EMOJI_RE.test(ch)) return true;
  const cp = ch.codePointAt(0);
  return WIDE_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
}

/**
 * Check a user-typed light→dark ramp. Returns { ok: true, ramp } or { ok: false, reason }
 * where reason is an i18n key. Repeats are allowed and the order is kept as typed.
 */
function validateRamp(input) {
  const chars = Array.from(input);
  if (chars.some((ch) => INVISIBLE_RE.test(ch))) return { ok: false, reason: 'errRampInvisible' };
  if (chars.some(isWide)) return { ok: false, reason: 'errRampWide' };
  if (chars.length < 2) return { ok: false, reason: 'errRampShort' };
  return { ok: true, ramp: input };
}

/* ---------- PNG export layout ---------- */

const PNG_MAX_SIDE = 8192;            // safe canvas side on mobile browsers
const PNG_MAX_PIXELS = 4096 * 4096;   // iOS Safari's total canvas area limit (~16.7 MP)

/** Block characters drawn as filled rectangles: [x, y, w, h] in cell fractions, plus opacity. */
const BLOCK_FILLS = {
  '█': { rect: [0, 0, 1, 1], alpha: 1 },
  '▓': { rect: [0, 0, 1, 1], alpha: 0.75 },
  '▒': { rect: [0, 0, 1, 1], alpha: 0.5 },
  '░': { rect: [0, 0, 1, 1], alpha: 0.25 },
  '▀': { rect: [0, 0, 1, 0.5], alpha: 1 },
  '▄': { rect: [0, 0.5, 1, 0.5], alpha: 1 },
  '▌': { rect: [0, 0, 0.5, 1], alpha: 1 },
  '▐': { rect: [0.5, 0, 0.5, 1], alpha: 1 },
};

/**
 * Canvas geometry for exporting the drawing as PNG. Pure arithmetic, no canvas.
 * Cells are whole pixels, cellW = charRatio × baseFontSize × scale and cellH = 2 × cellW
 * (the same 2:1 cell as on the page); the margin is one cell on every side.
 * If the canvas would exceed maxSide or maxPixels the scale is lowered (below 1× if needed):
 * reduced is true and scale is the one actually used. ok is false if 1-pixel cells don't fit.
 */
function pngLayout({ cols, rows, invert, scale, charRatio, baseFontSize = 14, maxSide = PNG_MAX_SIDE, maxPixels = PNG_MAX_PIXELS }) {
  // width = (cols + 2) · cw, height = (2·rows + 2) · cw
  const wCells = cols + 2, hCells = 2 * rows + 2;
  const wanted = Math.max(1, Math.round(charRatio * baseFontSize * scale));
  const cap = Math.floor(Math.min(maxSide / wCells, maxSide / hCells, Math.sqrt(maxPixels / (wCells * hCells))));
  const cellW = Math.min(wanted, cap);
  return {
    ok: cellW >= 1,
    width: wCells * cellW,
    height: hCells * cellW,
    cellW,
    cellH: 2 * cellW,
    padding: cellW,
    fontSize: cellW / charRatio,
    scale: cellW < wanted ? cellW / (charRatio * baseFontSize) : scale,
    reduced: cellW < wanted,
    background: invert ? '#000000' : '#ffffff',
    foreground: invert ? '#ffffff' : '#000000',
  };
}

/** The light→dark ramp selected by the options. */
function rampFor(opts) {
  return opts.charset === 'custom' ? opts.customRamp : CHARSETS[opts.charset];
}

/** Main entry: sampled grid + options → array of text lines. */
function convertGrid(sample, opts) {
  const { alpha, cols, rows } = sample;
  const values = processGray(sample, opts);
  const ramp = rampFor(opts);
  const edges = opts.edge ? detectEdges(values, alpha, cols, rows, opts.invert, opts.edgeThreshold) : null;
  return mapToChars(values, alpha, cols, rows, ramp, opts.invert, opts.dither, edges, !!opts.edgeOnly);
}

const api = {
  CHARSETS, CHAR_ASPECT, BLOCK_FILLS, PNG_MAX_SIDE, PNG_MAX_PIXELS,
  computeRows, convertGrid, rampFor, validateRamp, pngLayout,
};
if (typeof module === 'object' && module.exports) module.exports = api;
else root.Img2txtCore = api;
})(typeof self !== 'undefined' ? self : this);
