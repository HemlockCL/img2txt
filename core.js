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

/** The 1st..99th percentile of visible pixels: the tone range that auto-contrast maps onto 0..255.
 * A flat or fully transparent field gives the identity range { lo: 0, hi: 255 }. */
function histogramRange(gray, alpha) {
  const hist = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < gray.length; i++) {
    if (alpha[i] >= 0.5) { hist[clamp(Math.round(gray[i]), 0, 255)]++; count++; }
  }
  if (count === 0) return { lo: 0, hi: 255 };
  const loTarget = count * 0.01;
  const hiTarget = count * 0.99;
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > loTarget) { lo = v; break; } }
  acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= hiTarget) { hi = v; break; } }
  if (hi - lo < 1) return { lo: 0, hi: 255 };
  return { lo, hi };
}

/** Map range.lo..range.hi onto 0..255. A range narrower than one level leaves the values as they are. */
function applyStretch(gray, range) {
  const out = new Float32Array(gray.length);
  const { lo, hi } = range;
  if (!(hi - lo >= 1)) { out.set(gray); return out; }
  const scale = 255 / (hi - lo);
  for (let i = 0; i < gray.length; i++) out[i] = (gray[i] - lo) * scale;
  return out;
}

// Weight of the new frame when smoothing the auto-contrast range of a video (0..1).
const STRETCH_SMOOTHING = 0.15;

/** Exponential smoothing of the auto-contrast range between video frames; no previous frame → next. */
function smoothRange(prev, next, k = STRETCH_SMOOTHING) {
  if (!prev) return { lo: next.lo, hi: next.hi };
  return { lo: prev.lo + (next.lo - prev.lo) * k, hi: prev.hi + (next.hi - prev.hi) * k };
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

/** Composite transparent pixels onto the background (white, or black when inverted). */
function compositeGray(sample, invert) {
  const { gray: rawGray, alpha } = sample;
  const bg = invert ? 0 : 255;
  const gray = new Float32Array(rawGray.length);
  for (let i = 0; i < gray.length; i++) gray[i] = rawGray[i] * alpha[i] + bg * (1 - alpha[i]);
  return gray;
}

/** The auto-contrast range of a sampled grid, as convertGrid would compute it. */
function stretchRange(sample, opts) {
  return histogramRange(compositeGray(sample, opts.invert), sample.alpha);
}

/**
 * Full tone pipeline. Returns brightness values 0..255 (255 = white).
 * opts: { brightness -100..100, contrast -100..100, gamma 0.2..3, sharpen 0..100, invert }
 * range (optional): auto-contrast range to use instead of the grid's own.
 */
function processGray(sample, opts, range) {
  const { alpha, cols, rows } = sample;
  const bg = opts.invert ? 0 : 255; // the brightness that maps to a space

  // Composite transparent pixels onto the background first, so edges behave.
  const gray = compositeGray(sample, opts.invert);

  let v = applyStretch(gray, range || histogramRange(gray, alpha));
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

/* ---------- Glyph cells ---------- */

/**
 * The characters that need a glyph in the glyph atlas: every character in the lines except
 * spaces and BLOCK_FILLS (drawn as rectangles), each once, in first-seen order.
 */
function atlasChars(lines) {
  const seen = new Set();
  for (const line of lines) {
    for (const ch of line) {
      if (ch !== ' ' && !BLOCK_FILLS[ch]) seen.add(ch);
    }
  }
  return [...seen].join('');
}

/**
 * Whole-pixel rectangle { x, y, w, h, alpha } of a block character inside a cellW × cellH cell
 * (edges rounded, so adjacent halves tile without gaps); null if ch is not a block character.
 */
function blockRect(ch, cellW, cellH) {
  const block = BLOCK_FILLS[ch];
  if (!block) return null;
  const [fx, fy, fw, fh] = block.rect;
  const x = Math.round(fx * cellW), y = Math.round(fy * cellH);
  return { x, y, w: Math.round((fx + fw) * cellW) - x, h: Math.round((fy + fh) * cellH) - y, alpha: block.alpha };
}

/* ---------- Preview layout ---------- */

/**
 * Canvas geometry for the on-page preview. Pure arithmetic, no DOM.
 * Everything is in device pixels: cells are whole pixels with cellH = 2 × cellW, the canvas is
 * cols·cellW × rows·cellH, and cssWidth/cssHeight = canvas size ÷ dpr so it shows 1:1 (never
 * scaled up by CSS). Centring the canvas in the leftover space is the caller's job.
 * view 'fit': the largest cell that fits availWidth × availHeight (CSS px), at least 1; zoom ignored.
 * view 'actual': cellW = round(charRatio × baseFontSize × zoom × dpr). If that exceeds maxSide or
 * maxPixels the zoom level drops, then below zoom 1 the cell shrinks to the largest whole size that
 * fits: reduced is true and zoom is the level actually used; shrunk is true when the cell is smaller
 * than at zoom 1 (no zoom level to name). ok is false if 1-pixel cells don't fit.
 */
function previewLayout({
  cols, rows, availWidth, availHeight, dpr, charRatio, view, zoom = 1, baseFontSize = 12,
  maxSide = PNG_MAX_SIDE, maxPixels = PNG_MAX_PIXELS,
}) {
  // largest whole cell whose canvas (cols·c × 2·rows·c) stays inside the limits
  const cap = Math.floor(Math.min(maxSide / cols, maxSide / (2 * rows), Math.sqrt(maxPixels / (cols * 2 * rows))));
  let cellW, used = 1, reduced = false, shrunk = false;
  if (view === 'actual') {
    const cellFor = (z) => Math.max(1, Math.round(charRatio * baseFontSize * z * dpr));
    used = zoom;
    while (used > 1 && cellFor(used) > cap) used--;
    cellW = cellFor(used);
    if (cellW > cap) cellW = cap;
    shrunk = cellW < cellFor(1);
    reduced = used < zoom || shrunk;
  } else {
    const wanted = Math.max(1, Math.floor(Math.min(availWidth * dpr / cols, availHeight * dpr / (2 * rows))));
    cellW = Math.min(wanted, cap);
  }
  const canvasWidth = cols * cellW, canvasHeight = rows * 2 * cellW;
  return {
    ok: cellW >= 1,
    cellW,
    cellH: 2 * cellW,
    canvasWidth,
    canvasHeight,
    cssWidth: canvasWidth / dpr,
    cssHeight: canvasHeight / dpr,
    fontSize: cellW / charRatio,
    zoom: used,
    reduced,
    shrunk,
  };
}

/* ---------- Colour mode ---------- */

// Colour mode keeps every glyph readable against the background: on white a colour is darkened
// until its luma is at most COLOR_MAX_LUMA_ON_LIGHT, on black lightened until at least
// COLOR_MIN_LUMA_ON_DARK. Luma is 0..255 (Rec. 601 weights, as for gray).
const COLOR_MAX_LUMA_ON_LIGHT = 160;
const COLOR_MIN_LUMA_ON_DARK = 100;

const hex2 = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');

/**
 * Per-cell drawing colour for colour mode: '#rrggbb', or null for a transparent cell.
 * The colour is the cell's average RGB, untouched by the tone sliders (they only pick the
 * characters). On white (invert off) too-light colours are scaled towards black; on black
 * too-dark colours are mixed with white. Both keep the hue. A grid without r/g/b uses gray.
 */
function cellColors(sample, opts) {
  const { gray, alpha } = sample;
  const r = sample.r || gray, g = sample.g || gray, b = sample.b || gray;
  const out = new Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    if (alpha[i] < TRANSPARENT_CUTOFF) { out[i] = null; continue; }
    let R = r[i], G = g[i], B = b[i];
    const y = 0.299 * R + 0.587 * G + 0.114 * B;
    if (!opts.invert && y > COLOR_MAX_LUMA_ON_LIGHT) {
      const k = COLOR_MAX_LUMA_ON_LIGHT / y;
      R *= k; G *= k; B *= k;
    } else if (opts.invert && y < COLOR_MIN_LUMA_ON_DARK) {
      const t = (COLOR_MIN_LUMA_ON_DARK - y) / (255 - y);
      R += (255 - R) * t; G += (255 - G) * t; B += (255 - B) * t;
    }
    out[i] = `#${hex2(R)}${hex2(G)}${hex2(B)}`;
  }
  return out;
}

/* ---------- Media input ---------- */

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/x-ms-bmp'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const HEIC_TYPES = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'];

/**
 * What a picked file is: 'image' | 'video' | 'heic' | 'unsupported'. Decided from the MIME
 * type; only video falls back to the extension when the type is empty (some systems leave it
 * blank for .mov/.m4v). Whether the browser can actually decode it is checked by loading it.
 */
function classifyMedia({ type = '', name = '' }) {
  if (HEIC_TYPES.includes(type) || /\.hei[cf]$/i.test(name)) return 'heic';
  if (IMAGE_TYPES.includes(type)) return 'image';
  if (VIDEO_TYPES.includes(type)) return 'video';
  if (type === '' && /\.(mp4|webm|mov|m4v)$/i.test(name)) return 'video';
  return 'unsupported';
}

/* ---------- Image export formats ---------- */

const IMAGE_QUALITY = 0.92;
const IMAGE_FORMATS = {
  png: { mime: 'image/png', ext: 'png', quality: undefined },
  jpg: { mime: 'image/jpeg', ext: 'jpg', quality: IMAGE_QUALITY },
  webp: { mime: 'image/webp', ext: 'webp', quality: IMAGE_QUALITY },
};

/** canvas.toBlob arguments for an export format key ('png' | 'jpg' | 'webp'); unknown → PNG. */
function imageFormat(key) {
  return { ...(IMAGE_FORMATS[key] || IMAGE_FORMATS.png) };
}

/* ---------- Video export ---------- */

const VIDEO_MAX_SECONDS = 60;
const VIDEO_MAX_SIDE = 1920;

/**
 * Which frames an export records. Returns { ok, duration, truncated, frames, times } where
 * duration is the exported length (capped at maxDuration), frames = ceil(duration × fps) and
 * times are the frame timestamps i / fps. ok is false for a zero or non-finite duration.
 */
function framePlan({ duration, fps, maxDuration = VIDEO_MAX_SECONDS }) {
  if (!Number.isFinite(duration) || duration <= 0 || !(fps > 0)) {
    return { ok: false, duration: 0, truncated: false, frames: 0, times: [] };
  }
  const len = Math.min(duration, maxDuration);
  // Tolerate float noise so 2 s × 12 fps is 24 frames, not 25.
  const frames = Math.max(1, Math.ceil(len * fps - 1e-9));
  const times = Array.from({ length: frames }, (_, i) => i / fps);
  return { ok: true, duration: len, truncated: duration > maxDuration, frames, times };
}

/**
 * Canvas geometry for video export: pngLayout with the longest side capped at VIDEO_MAX_SIDE,
 * plus even width and height (most encoders need them). A missing pixel is added to the
 * right / bottom margin; cells keep their size and the drawing stays at (padding, padding).
 */
function videoLayout(opts) {
  const l = pngLayout({ ...opts, maxSide: VIDEO_MAX_SIDE });
  return { ...l, width: l.width + (l.width % 2), height: l.height + (l.height % 2) };
}

/** MediaRecorder types in order of preference: MP4 plays almost everywhere, WebM is the fallback. */
const RECORDER_FORMATS = [
  { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
  { mimeType: 'video/mp4', ext: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
  { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
  { mimeType: 'video/webm', ext: 'webm' },
];

/** First recorder format isSupported(mimeType) accepts (pass MediaRecorder.isTypeSupported), or null. */
function pickRecorderFormat(isSupported) {
  for (const f of RECORDER_FORMATS) {
    let ok = false;
    try { ok = !!isSupported(f.mimeType); } catch { ok = false; }
    if (ok) return { ...f };
  }
  return null;
}

/** The light→dark ramp selected by the options. */
function rampFor(opts) {
  return opts.charset === 'custom' ? opts.customRamp : CHARSETS[opts.charset];
}

/**
 * Main entry: sampled grid + options → array of text lines.
 * The grid may carry per-cell r/g/b; they never affect the characters.
 * range (optional): auto-contrast range from stretchRange/smoothRange; video frames pass a
 * smoothed one so fades don't flicker. Without it the grid's own range is used.
 */
function convertGrid(sample, opts, range) {
  const { alpha, cols, rows } = sample;
  const values = processGray(sample, opts, range);
  const ramp = rampFor(opts);
  const edges = opts.edge ? detectEdges(values, alpha, cols, rows, opts.invert, opts.edgeThreshold) : null;
  return mapToChars(values, alpha, cols, rows, ramp, opts.invert, opts.dither, edges, !!opts.edgeOnly);
}

/* ---------- Width ---------- */

const WIDTH_MIN = 20;
const WIDTH_MAX = 400;
const WIDTH_PRESETS = [60, 100, 150, 200, 300, 400];
const WIDTH_DEFAULT = 100;

/** Any input (string, fraction, out of range) → integer column count in [WIDTH_MIN, WIDTH_MAX];
 *  anything that isn't a number or numeric string becomes the default, 100. */
function normalizeWidth(value) {
  const n = typeof value === 'number' ? value
    : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return WIDTH_DEFAULT;
  return clamp(Math.round(n), WIDTH_MIN, WIDTH_MAX);
}

const api = {
  WIDTH_MIN, WIDTH_MAX, WIDTH_PRESETS, WIDTH_DEFAULT, normalizeWidth,
  CHARSETS, CHAR_ASPECT, BLOCK_FILLS, PNG_MAX_SIDE, PNG_MAX_PIXELS, VIDEO_MAX_SECONDS, VIDEO_MAX_SIDE,
  computeRows, convertGrid, rampFor, validateRamp, pngLayout, previewLayout, atlasChars, blockRect,
  stretchRange, smoothRange, cellColors, classifyMedia, imageFormat, framePlan, videoLayout, pickRecorderFormat,
};
if (typeof module === 'object' && module.exports) module.exports = api;
else root.Img2txtCore = api;
})(typeof self !== 'undefined' ? self : this);
