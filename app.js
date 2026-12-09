'use strict';

const {
  VIDEO_MAX_SECONDS, VIDEO_MAX_SIDE, WIDTH_MIN, WIDTH_MAX, WIDTH_PRESETS, WIDTH_DEFAULT, normalizeWidth,
  computeRows, convertGrid, rampFor, validateRamp, pngLayout, previewLayout, atlasChars, blockRect,
  stretchRange, smoothRange, cellColors, classifyMedia, imageFormat, framePlan, videoLayout, pickRecorderFormat,
} = Img2txtCore;

/* =====================================================================
 * Constants
 * ===================================================================== */

const DEFAULTS = {
  width: WIDTH_DEFAULT,
  charset: 'short',
  invert: false,
  dither: false,
  brightness: 0,
  contrast: 0,
  gamma: 1,
  sharpen: 0,
  customRamp: '',
  edge: false,
  edgeThreshold: 40,
  edgeOnly: false,
  color: false,
};

const MAX_BASE_SIDE = 1600;     // huge images are shrunk to this before anything else
const PNG_BASE_FONT = 14;       // px at 1×
const SMALL_CHARS_WIDTH = 300;  // from this width the 1920px video cap makes characters small
const VIDEO_EXPORT_SCALE = 2;   // video cells are drawn as for a 2× image, shrunk to fit 1920px
const VIDEO_BITRATE = 8_000_000;
const ACTUAL_FONT_SIZE = 12;    // px in the "actual size" view
const FONT_STACK = '"Cascadia Mono", Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", "Courier New", monospace';
const ATLAS_COLS = 16;          // glyph slots per atlas row (keeps the atlas canvas within size limits)
const ATLAS_CACHE_MAX = 6;      // atlases kept (preview, image export, video export at different sizes)

// Renderer caches (see renderCells)
let atlasCache = new Map();     // key `${cellW}x${cellH}|${font}|${color}` → { canvas, ctx, slots: Map<char, index> }
const layers = { color: null, mask: null };  // reusable offscreen layers for colour rendering

/* =====================================================================
 * i18n
 * ===================================================================== */

const STRINGS = {
  zh: {
    title: 'img2txt · 图片转字符画',
    tagline: '图片转字符画',
    privacy: '图片只在你的浏览器里处理，不会上传',
    langSwitch: 'English',
    dropTitle: '选择图片或视频',
    dropSub: '点击、拖拽到这里，或 Ctrl+V 粘贴图片',
    dropOverlay: '松开以载入文件',
    convert: '转换',
    widthLabel: '宽度（每行字符数）',
    widthSlider: '任意宽度',
    charsetLabel: '字符集',
    charsetShort: '短阶梯',
    charsetLong: '长阶梯',
    charsetBlocks: '方块',
    blocksNote: '部分字体下方块字符可能不等宽，贴到别处时可能错位',
    charsetCustom: '自定义',
    customHint: '从浅到深排列，第一个字符一般是空格；透明区域会用第一个字符填充',
    errRampShort: '至少需要 2 个字符',
    errRampWide: '全角字符占两格宽，会让画面错位',
    errRampInvisible: '不能包含制表符、换行、零宽字符或组合附加符',
    edge: '边缘模式',
    edgeHint: '在轮廓处用 _ | / \\ 描线，低宽度时轮廓更清楚',
    edgeThreshold: '边缘阈值',
    edgeOnly: '仅轮廓',
    dropSubTouch: '点击选择图片或视频',
    viewFit: '适应窗口',
    viewActual: '原始大小',
    viewLabel: '查看方式',
    zoomLabel: '缩放',
    zoomReduced: '画面超出浏览器画布上限，缩放已降为 {zoom}%',
    zoomShrunk: '画面超出浏览器画布上限，已缩小显示',
    previewLabel: '字符画预览，{cols} × {rows}',
    downloadImage: '下载图片',
    imageFormatLabel: '图片格式',
    pngScaleLabel: '图片清晰度',
    pngReduced: '图片过大，清晰度已降为 {scale}×',
    pngTooBig: '图片太大，无法导出',
    errImageFormat: '当前浏览器不支持导出 {fmt}，请改用 PNG 或 JPG',
    color: '彩色',
    colorHint: '按原图颜色给字符上色；复制和 .txt 只有文字，不含颜色',
    errVideo: '浏览器无法播放这个视频，请转换为 MP4 后再试',
    play: '播放',
    pause: '暂停',
    seekLabel: '进度',
    phLoading: '正在载入视频…',
    exportVideo: '导出视频',
    exportFpsLabel: '导出帧率',
    exportInfo: '将导出为 {fmt}，不含声音',
    exportUnsupported: '当前浏览器不支持录制视频，无法导出',
    exportProgress: '正在导出 {done} / {total} 秒',
    exportForeground: '导出按实时进行，期间请保持本页在前台',
    exportTruncated: '视频超过 {max} 秒，只导出前 {max} 秒',
    exportSmallChars: '宽度 {cols} 列时，视频最长边限 {max} 像素，字符会比较小',
    exportBackground: '页面切到了后台，导出的视频可能掉帧',
    exportFailed: '导出失败，请重试',
    exportTooBig: '画面太大，无法导出视频',
    cancel: '取消',
    errHeic: '暂不支持 HEIC，请转换为 JPG 后再试',
    invert: '反转明暗',
    invertHint: '要贴到深色背景的地方时请勾选',
    dither: '抖动',
    ditherHint: '让照片的渐变更平滑，线稿建议关闭',
    adjustLabel: '调整',
    adjustHint: '已自动增强对比度，以下在此基础上微调',
    reset: '重置调整',
    brightness: '亮度',
    contrast: '对比度',
    gamma: '伽马',
    sharpen: '锐化',
    copy: '复制',
    copied: '已复制 ✓',
    copyFailed: '复制失败',
    download: '下载 .txt',
    phEmpty: '先选择一张图片或一段视频',
    phReady: '点击左侧「转换」生成字符画',
    dims: '{cols} × {rows} 字符',
    pasted: '粘贴的图片',
    errType: '不支持这种格式，请使用 JPG、PNG、WebP、BMP 图片或 MP4、WebM 视频',
    errLoad: '图片读取失败，文件可能已损坏',
  },
  en: {
    title: 'img2txt · Image to text art',
    tagline: 'Image to text art',
    privacy: 'Images are processed in your browser and never uploaded',
    langSwitch: '中文',
    dropTitle: 'Choose an image or video',
    dropSub: 'Click, drop it here, or paste an image with Ctrl+V',
    dropOverlay: 'Drop to load the file',
    convert: 'Convert',
    widthLabel: 'Width (characters per line)',
    widthSlider: 'Any width',
    charsetLabel: 'Character set',
    charsetShort: 'Short',
    charsetLong: 'Long',
    charsetBlocks: 'Blocks',
    blocksNote: 'Block characters are not equal width in some fonts and may misalign when pasted elsewhere',
    charsetCustom: 'Custom',
    customHint: 'Light to dark; the first character is usually a space. Transparent areas use the first character',
    errRampShort: 'At least 2 characters are needed',
    errRampWide: 'Full-width characters take two columns and would misalign the drawing',
    errRampInvisible: 'Tabs, line breaks, zero-width characters and combining marks are not allowed',
    edge: 'Edge mode',
    edgeHint: 'Traces outlines with _ | / \\ so shapes stay clear at small widths',
    edgeThreshold: 'Edge threshold',
    edgeOnly: 'Outline only',
    dropSubTouch: 'Tap to choose an image or video',
    viewFit: 'Fit',
    viewActual: 'Actual size',
    viewLabel: 'View',
    zoomLabel: 'Zoom',
    zoomReduced: 'Too large for the browser canvas; zoom lowered to {zoom}%',
    zoomShrunk: 'Too large for the browser canvas; shown smaller',
    previewLabel: 'Text art preview, {cols} × {rows}',
    downloadImage: 'Download image',
    imageFormatLabel: 'Image format',
    pngScaleLabel: 'Image resolution',
    pngReduced: 'Image too large; resolution lowered to {scale}×',
    pngTooBig: 'The image is too large to export',
    errImageFormat: 'This browser cannot export {fmt}. Please choose PNG or JPG',
    color: 'Colour',
    colorHint: 'Colours each character from the original image; Copy and .txt are plain text without colour',
    errVideo: 'The browser cannot play this video. Please convert it to MP4 and try again',
    play: 'Play',
    pause: 'Pause',
    seekLabel: 'Position',
    phLoading: 'Loading video…',
    exportVideo: 'Export video',
    exportFpsLabel: 'Export frame rate',
    exportInfo: 'Exports as {fmt}, without sound',
    exportUnsupported: 'This browser cannot record video, so export is unavailable',
    exportProgress: 'Exporting {done} / {total} s',
    exportForeground: 'Export runs in real time; keep this page in the foreground',
    exportTruncated: 'The video is longer than {max} s; only the first {max} s are exported',
    exportSmallChars: 'At {cols} columns the video is limited to {max} px on its longest side, so characters will be small',
    exportBackground: 'The page went to the background; the exported video may drop frames',
    exportFailed: 'Export failed. Please try again',
    exportTooBig: 'The drawing is too large to export as video',
    cancel: 'Cancel',
    errHeic: 'HEIC is not supported yet. Please convert it to JPG and try again',
    invert: 'Invert',
    invertHint: 'Turn on when pasting onto a dark background',
    dither: 'Dithering',
    ditherHint: 'Smoother gradients for photos; leave off for line art',
    adjustLabel: 'Adjust',
    adjustHint: 'Contrast is enhanced automatically; fine-tune on top of it',
    reset: 'Reset',
    brightness: 'Brightness',
    contrast: 'Contrast',
    gamma: 'Gamma',
    sharpen: 'Sharpen',
    copy: 'Copy',
    copied: 'Copied ✓',
    copyFailed: 'Copy failed',
    download: 'Download .txt',
    phEmpty: 'Choose an image or a video to start',
    phReady: 'Click "Convert" on the left to generate the text art',
    dims: '{cols} × {rows} characters',
    pasted: 'Pasted image',
    errType: 'Unsupported format. Please use a JPG, PNG, WebP or BMP image, or an MP4 or WebM video',
    errLoad: 'Could not read the image; the file may be damaged',
  },
};

function t(key, vars) {
  let s = STRINGS[state.lang][key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

/* =====================================================================
 * Canvas helpers (sampling images and video frames into a grid)
 * ===================================================================== */

/** Downscale by repeated halving, then a final resize — keeps detail averaged, not point-sampled. */
function resizeTo(source, w, h) {
  let cur = source;
  let cw = source.width, ch = source.height;
  while (cw / 2 >= w && ch / 2 >= h) {
    cw = Math.max(w, Math.floor(cw / 2));
    ch = Math.max(h, Math.floor(ch / 2));
    cur = drawScaled(cur, cw, ch);
  }
  return drawScaled(cur, w, h);
}

function drawScaled(source, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return c;
}

function makeBase(bitmap) {
  const { width: w, height: h } = bitmap;
  const s = Math.min(1, MAX_BASE_SIDE / Math.max(w, h));
  return resizeTo(bitmap, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
}

/** Read a cols×rows canvas into a grid: per-cell gray, alpha and average r/g/b. */
function readGrid(ctx, cols, rows) {
  const data = ctx.getImageData(0, 0, cols, rows).data;
  const n = cols * rows;
  const gray = new Float32Array(n), alpha = new Float32Array(n);
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    r[i] = data[p]; g[i] = data[p + 1]; b[i] = data[p + 2];
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    alpha[i] = data[p + 3] / 255;
  }
  return { gray, alpha, r, g, b, cols, rows };
}

function sampleImage(base, cols) {
  const rows = computeRows(base.width, base.height, cols);
  const canvas = resizeTo(base, cols, rows);
  return readGrid(canvas.getContext('2d', { willReadFrequently: true }), cols, rows);
}

/**
 * A video frame sampler with reusable canvases. Halving every frame would be too slow, so a
 * frame is drawn once at about 4× the grid width (and at most MAX_BASE_SIDE), then to the grid.
 */
function makeFrameSampler() {
  const mid = document.createElement('canvas');
  const out = document.createElement('canvas');
  const midCtx = mid.getContext('2d');
  const outCtx = out.getContext('2d', { willReadFrequently: true });
  const fit = (canvas, ctx, w, h) => {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  };
  return (video, cols) => {
    const vw = video.videoWidth, vh = video.videoHeight;
    const rows = computeRows(vw, vh, cols);
    const s = Math.min(1, MAX_BASE_SIDE / Math.max(vw, vh), (cols * 4) / vw);
    const mw = Math.max(cols, Math.round(vw * s)), mh = Math.max(rows, Math.round(vh * s));
    fit(mid, midCtx, mw, mh);
    midCtx.drawImage(video, 0, 0, mw, mh);
    fit(out, outCtx, cols, rows);
    outCtx.clearRect(0, 0, cols, rows);
    outCtx.drawImage(mid, 0, 0, cols, rows);
    return readGrid(outCtx, cols, rows);
  };
}

/** Grid → what is shown and exported: text lines plus per-cell colours in colour mode. */
function convertSample(sample, opts, range) {
  return {
    lines: convertGrid(sample, opts, range),
    colors: opts.color ? cellColors(sample, opts) : null,
    cols: sample.cols,
    rows: sample.rows,
    invert: opts.invert,
  };
}

/* ---------- Glyph-atlas cell renderer ---------- */

/** Drop every atlas (e.g. once the real font has loaded and glyphs would look different). */
function invalidateAtlases() { atlasCache = new Map(); }

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * The glyph atlas for one cell size, font and colour, holding at least the given characters.
 * Each glyph is drawn once into its own cellW × cellH slot, centred at a whole-pixel position and
 * clipped to the slot. Missing characters are appended (the atlas grows by rows), so a video
 * whose frames use new characters extends the atlas instead of rebuilding it.
 */
function glyphAtlas(chars, cellW, cellH, font, color) {
  const key = `${cellW}x${cellH}|${font}|${color}`;
  let atlas = atlasCache.get(key);
  if (atlas) { atlasCache.delete(key); atlasCache.set(key, atlas); } // most recently used last
  else {
    atlas = { canvas: null, ctx: null, slots: new Map() };
    atlasCache.set(key, atlas);
    if (atlasCache.size > ATLAS_CACHE_MAX) atlasCache.delete(atlasCache.keys().next().value);
  }
  const missing = [...chars].filter((ch) => !atlas.slots.has(ch));
  if (!missing.length) return atlas;

  const total = atlas.slots.size + missing.length;
  const rowsNeeded = Math.ceil(total / ATLAS_COLS);
  if (!atlas.canvas || atlas.canvas.height < rowsNeeded * cellH) {
    const capacityRows = Math.max(rowsNeeded, atlas.canvas ? 2 * (atlas.canvas.height / cellH) : 1);
    const canvas = newCanvas(ATLAS_COLS * cellW, capacityRows * cellH);
    const ctx = canvas.getContext('2d');
    if (atlas.canvas) ctx.drawImage(atlas.canvas, 0, 0);
    atlas.canvas = canvas;
    atlas.ctx = ctx;
  }
  const ctx = atlas.ctx;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  for (const ch of missing) {
    const i = atlas.slots.size;
    const sx = (i % ATLAS_COLS) * cellW, sy = Math.floor(i / ATLAS_COLS) * cellH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, cellW, cellH);
    ctx.clip();
    ctx.fillText(ch, sx + Math.round(cellW / 2), sy + Math.round(cellH / 2));
    ctx.restore();
    atlas.slots.set(ch, i);
  }
  return atlas;
}

/** A reusable offscreen layer for colour rendering, grown as needed and cleared to w × h. */
function layer(name, w, h) {
  let c = layers[name];
  if (!c || c.width < w || c.height < h) {
    c = layers[name] = newCanvas(Math.max(w, c ? c.width : 0), Math.max(h, c ? c.height : 0));
  }
  const ctx = c.getContext('2d');
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w, h);
  return { canvas: c, ctx };
}

/**
 * Draw a result onto ctx cell by cell from a glyph atlas. Shared by the preview, image export
 * and video export. Everything lands on whole pixels; the caller fills the background first.
 *   g: { x, y, cellW, cellH, fontSize, foreground }
 * Black-and-white: glyphs are copied from a foreground-coloured atlas. Colour: per-cell colours
 * are filled on a layer, masked to the glyph shapes with destination-in, then drawn onto ctx.
 * Block characters are filled rectangles (their colour, their opacity), never masked.
 * Cells without a colour fall back to the foreground.
 */
function renderCells(ctx, result, g) {
  const { lines, colors, cols, rows } = result;
  const x0 = Math.round(g.x), y0 = Math.round(g.y);
  const cellW = Math.max(1, Math.round(g.cellW)), cellH = Math.max(1, Math.round(g.cellH));
  const font = `${g.fontSize}px ${FONT_STACK}`;
  const atlas = glyphAtlas(atlasChars(lines), cellW, cellH, font, g.foreground);
  const colorOf = (i) => (colors && colors[i]) || g.foreground;

  ctx.imageSmoothingEnabled = false;
  // Glyphs go straight onto ctx (black-and-white) or onto the mask layer (colour).
  let glyphCtx = ctx, gx = x0, gy = y0, colorLayer = null, mask = null;
  if (colors) {
    const w = cols * cellW, h = rows * cellH;
    colorLayer = layer('color', w, h);
    mask = layer('mask', w, h);
    mask.ctx.imageSmoothingEnabled = false;
    glyphCtx = mask.ctx;
    gx = 0; gy = 0;
  }

  // fillStyle setters remember the last colour per context (reading fillStyle back would return
  // it normalised, so comparing against it rarely matches).
  const setterFor = (c) => { let current = null; return (color) => { if (color !== current) { c.fillStyle = color; current = color; } }; };
  const blockFill = setterFor(ctx);
  const layerFill = colorLayer && setterFor(colorLayer.ctx);
  for (let row = 0; row < lines.length; row++) {
    let col = 0;
    for (const ch of lines[row]) {
      if (ch !== ' ') {
        const i = row * cols + col;
        const block = blockRect(ch, cellW, cellH);
        if (block) {
          blockFill(colorOf(i));
          ctx.globalAlpha = block.alpha;
          ctx.fillRect(x0 + col * cellW + block.x, y0 + row * cellH + block.y, block.w, block.h);
          ctx.globalAlpha = 1;
        } else {
          const slot = atlas.slots.get(ch);
          glyphCtx.drawImage(atlas.canvas, (slot % ATLAS_COLS) * cellW, Math.floor(slot / ATLAS_COLS) * cellH, cellW, cellH,
            gx + col * cellW, gy + row * cellH, cellW, cellH);
          if (colorLayer) {
            layerFill(colorOf(i));
            colorLayer.ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
          }
        }
      }
      col++;
    }
  }

  if (colorLayer) {
    const w = cols * cellW, h = rows * cellH;
    colorLayer.ctx.globalCompositeOperation = 'destination-in';
    colorLayer.ctx.drawImage(mask.canvas, 0, 0, w, h, 0, 0, w, h);
    colorLayer.ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(colorLayer.canvas, 0, 0, w, h, x0, y0, w, h);
  }
}

/** Geometry for renderCells from a pngLayout / videoLayout result. */
const cellsOf = (L) => ({ x: L.padding, y: L.padding, cellW: L.cellW, cellH: L.cellH, fontSize: L.fontSize, foreground: L.foreground });

/** A muted, inline (no fullscreen on iOS) video element; autoplay is allowed only when muted. */
function makeMutedVideo() {
  const v = document.createElement('video');
  v.muted = true;
  v.defaultMuted = true;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.preload = 'auto';
  return v;
}

const colorsFor = (invert) => (invert ? { bg: '#000000', fg: '#ffffff' } : { bg: '#ffffff', fg: '#000000' });

/* =====================================================================
 * UI state
 * ===================================================================== */

const state = {
  lang: 'zh',
  opts: { ...DEFAULTS },        // the options of the drawing on screen
  charsetChoice: DEFAULTS.charset, // radio selection; differs from opts.charset while a custom ramp is invalid
  customInput: '',     // raw text of the custom ramp box (memory only, never stored)
  rampError: null,     // i18n key of the custom ramp problem, if any
  view: 'fit',         // 'fit' | 'actual'
  zoom: 1,             // chosen zoom step of the actual view (1–4), kept while in fit
  pngScale: 2,
  imageFormat: 'png',  // 'png' | 'jpg' | 'webp'
  exportFps: 24,
  source: null,        // null | 'image' | 'video'
  base: null,          // downscaled canvas of the current image
  videoUrl: null,      // object URL of the current video
  fileBase: null,      // file name without extension, null for pasted images
  fileLabel: '',
  previewUrl: null,
  converted: false,    // images wait for "Convert"; a video starts converting as soon as it loads
  result: null,        // { lines, colors, cols, rows, invert }
  cache: null,         // { cols, sample } of the current image
  range: null,         // smoothed auto-contrast range of the playing video
  frameLoop: null,     // token of the running preview loop
  preview: null,       // previewLayout of the preview canvas, set by layoutPreview
  recorderFormat: null,
  exporting: null,     // the running video export job
  error: null,
};

const $ = (id) => document.getElementById(id);
const els = {
  fileInput: $('fileInput'), dropZone: $('dropZone'), preview: $('preview'), video: $('videoPreview'), dropHint: $('dropHint'),
  fileMeta: $('fileMeta'), error: $('error'), convertBtn: $('convertBtn'),
  charsetPreview: $('charsetPreview'), blocksNote: $('blocksNote'),
  widthPresets: $('widthPresets'), widthRange: $('widthRange'), widthRangeVal: $('widthRangeVal'),
  invert: $('invert'), dither: $('dither'), color: $('color'), resetBtn: $('resetBtn'),
  copyBtn: $('copyBtn'), downloadBtn: $('downloadBtn'), dims: $('dims'),
  stage: $('stage'), output: $('output'), zoomNote: $('zoomNote'), placeholder: $('placeholder'),
  langToggle: $('langToggle'), dragOverlay: $('dragOverlay'),
  customBox: $('customBox'), customRamp: $('customRamp'), rampError: $('rampError'),
  edge: $('edge'), edgeOnly: $('edgeOnly'), edgeControls: $('edgeControls'), edgeThreshold: $('edgeThreshold'),
  imageBtn: $('imageBtn'), imageFormat: $('imageFormat'), pngScale: $('pngScale'), pngNote: $('pngNote'),
  controls: document.querySelector('.controls'),
  videoBar: $('videoBar'), playBtn: $('playBtn'), seek: $('seek'), timeText: $('timeText'),
  exportControls: $('exportControls'), exportBtn: $('exportBtn'), exportFps: $('exportFps'), exportInfo: $('exportInfo'),
  exportStatus: $('exportStatus'), exportBar: $('exportBar'), exportText: $('exportText'),
  cancelExportBtn: $('cancelExportBtn'), exportHint: $('exportHint'),
};
const SLIDERS = ['brightness', 'contrast', 'gamma', 'sharpen', 'edgeThreshold'];

/* ---------- Rendering ---------- */

let renderQueued = false;
function scheduleRender() {
  if (!state.converted || renderQueued) return;
  renderQueued = true;
  setTimeout(() => { renderQueued = false; render(); }, 0);
}

const previewSampler = makeFrameSampler();

/**
 * Convert the current image, or the current video frame, and show it.
 * While a video plays the auto-contrast range is smoothed from frame to frame so fades don't
 * flicker; while paused the last range is kept (a seek resets it), so pausing doesn't jump.
 */
function render() {
  if (!state.converted) return;
  let r;
  if (state.source === 'video') {
    const v = els.video;
    if (v.readyState < 2 || !v.videoWidth) return;
    const sample = previewSampler(v, state.opts.width);
    if (!v.paused || !state.range) state.range = smoothRange(v.paused ? null : state.range, stretchRange(sample, state.opts));
    r = convertSample(sample, state.opts, state.range);
  } else {
    if (!state.base) return;
    let sample = state.cache && state.cache.cols === state.opts.width ? state.cache.sample : null;
    if (!sample) {
      sample = sampleImage(state.base, state.opts.width);
      state.cache = { cols: state.opts.width, sample };
    }
    r = convertSample(sample, state.opts);
  }
  const prev = state.result;
  state.result = r;
  const layoutChanged = !prev || prev.cols !== r.cols || prev.rows !== r.rows || !prev.colors !== !r.colors || prev.invert !== r.invert;
  if (layoutChanged) {
    refreshUI();
    layoutPreview();
  } else {
    paintPreview();
  }
}

let charRatio = null;
function measureCharRatio() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `100px ${FONT_STACK}`;
  return ctx.measureText('M').width / 100;
}
const getCharRatio = () => charRatio || (charRatio = measureCharRatio());

/**
 * Size and place the preview canvas from previewLayout, then paint it. The canvas has one canvas
 * pixel per device pixel (never scaled by CSS) and its top-left corner is snapped to a whole
 * device pixel, so every cell lands on the device pixel grid. Called when the drawing's size,
 * the stage size, the device pixel ratio, the view, the zoom or the font changes.
 */
function layoutPreview() {
  const r = state.result;
  const canvas = els.output;
  els.stage.classList.toggle('actual', state.view === 'actual');
  if (!r || canvas.hidden) { state.preview = null; refreshZoomNote(); return; }
  const dpr = window.devicePixelRatio || 1;
  const style = getComputedStyle(els.stage);
  const padX = parseFloat(style.paddingLeft), padY = parseFloat(style.paddingTop);
  const availW = Math.max(1, els.stage.clientWidth - padX - parseFloat(style.paddingRight));
  const availH = Math.max(1, els.stage.clientHeight - padY - parseFloat(style.paddingBottom));
  const L = previewLayout({
    cols: r.cols, rows: r.rows, availWidth: availW, availHeight: availH, dpr,
    charRatio: getCharRatio(), view: state.view, zoom: state.zoom, baseFontSize: ACTUAL_FONT_SIZE,
  });
  state.preview = L;
  if (canvas.width !== L.canvasWidth || canvas.height !== L.canvasHeight) {
    canvas.width = L.canvasWidth;
    canvas.height = L.canvasHeight;
  }
  canvas.style.width = `${L.cssWidth}px`;
  canvas.style.height = `${L.cssHeight}px`;
  // Centre the leftover space (none when a zoomed actual view is larger than the stage), with the
  // canvas's page position snapped to a whole device pixel.
  // Document coordinates, so the snap still holds after the page scrolls (narrow screens).
  const rect = els.stage.getBoundingClientRect();
  const cx = rect.left + window.scrollX + els.stage.clientLeft + padX;
  const cy = rect.top + window.scrollY + els.stage.clientTop + padY;
  const snap = (origin, offset) => Math.round((origin + offset) * dpr) / dpr - origin;
  canvas.style.marginLeft = `${snap(cx, Math.max(0, (availW - L.cssWidth) / 2))}px`;
  canvas.style.marginTop = `${snap(cy, Math.max(0, (availH - L.cssHeight) / 2))}px`;
  refreshZoomNote();
  paintPreview();
}

/** Draw state.result onto the preview canvas at the current layout. Runs on every video frame. */
function paintPreview() {
  const r = state.result, L = state.preview;
  if (!r || els.output.hidden) return;
  if (!L || L.canvasWidth !== r.cols * L.cellW || L.canvasHeight !== r.rows * L.cellH) { layoutPreview(); return; }
  const ctx = els.output.getContext('2d');
  const { bg, fg } = colorsFor(r.invert);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, L.canvasWidth, L.canvasHeight);
  renderCells(ctx, r, { x: 0, y: 0, cellW: L.cellW, cellH: L.cellH, fontSize: L.fontSize, foreground: fg });
}

/** The "zoom lowered" line under the toolbar; only the actual view can be reduced. */
function refreshZoomNote() {
  const L = state.preview;
  const show = state.view === 'actual' && !!L && L.reduced;
  els.zoomNote.hidden = !show;
  if (!show) { els.zoomNote.textContent = ''; return; }
  // Below 100% there is no zoom step left to name: the cells were shrunk to fit the limits.
  els.zoomNote.textContent = L.shrunk ? t('zoomShrunk') : t('zoomReduced', { zoom: L.zoom * 100 });
}

/** Re-layout when the device pixel ratio changes (browser zoom, moving to another screen). */
function watchPixelRatio() {
  matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    .addEventListener('change', () => { layoutPreview(); watchPixelRatio(); }, { once: true });
}

function refreshUI() {
  const isVideo = state.source === 'video';
  const hasSource = isVideo || !!state.base;
  const hasResult = state.converted && !!state.result;
  const job = state.exporting;

  els.preview.hidden = !(hasSource && !isVideo);
  els.video.hidden = !isVideo;
  els.dropHint.hidden = hasSource;
  els.dropZone.classList.toggle('locked', !!job);
  els.fileMeta.textContent = hasSource ? state.fileLabel : '';
  els.error.hidden = !state.error;
  els.error.textContent = state.error ? t(state.error) : '';

  els.convertBtn.hidden = isVideo;
  els.convertBtn.disabled = !hasSource || state.converted || !!job;
  els.copyBtn.disabled = !hasResult;
  els.downloadBtn.disabled = !hasResult;
  els.imageBtn.disabled = !hasResult;

  els.output.hidden = !hasResult;
  els.stage.classList.toggle('dark', hasResult && state.result.invert);
  if (hasResult) els.output.setAttribute('aria-label', t('previewLabel', { cols: state.result.cols, rows: state.result.rows }));
  document.querySelectorAll('input[name="zoom"]').forEach((el) => { el.disabled = state.view !== 'actual'; });
  refreshZoomNote();
  els.placeholder.hidden = hasResult;
  els.placeholder.textContent = isVideo ? t('phLoading') : hasSource ? t('phReady') : t('phEmpty');
  els.dims.textContent = hasResult ? t('dims', { cols: state.result.cols, rows: state.result.rows }) : '';

  const custom = state.charsetChoice === 'custom';
  els.customBox.hidden = !custom;
  els.rampError.hidden = !(custom && state.rampError);
  els.rampError.textContent = custom && state.rampError ? t(state.rampError) : '';
  els.customRamp.setAttribute('aria-invalid', String(custom && !!state.rampError));
  els.charsetPreview.textContent = `“${rampFor(state.opts)}”`;
  els.blocksNote.hidden = state.charsetChoice !== 'blocks';
  els.edgeControls.classList.toggle('disabled', !state.opts.edge);
  if (!job) {
    els.edgeOnly.disabled = !state.opts.edge;
    els.edgeThreshold.disabled = !state.opts.edge;
  }

  els.videoBar.hidden = !isVideo;
  if (isVideo) refreshVideoBar();
}

function refreshVideoBar() {
  const job = state.exporting;
  const v = els.video;
  setI18n(els.playBtn, v.paused ? 'play' : 'pause');
  els.playBtn.disabled = !!job;
  els.seek.disabled = !!job;
  els.exportControls.hidden = !!job;
  els.exportStatus.hidden = !job;
  els.exportBtn.disabled = !state.recorderFormat;
  els.exportFps.disabled = !state.recorderFormat;
  const info = [state.recorderFormat ? t('exportInfo', { fmt: state.recorderFormat.ext.toUpperCase() }) : t('exportUnsupported')];
  if (state.recorderFormat && v.duration > VIDEO_MAX_SECONDS) info.push(t('exportTruncated', { max: VIDEO_MAX_SECONDS }));
  if (state.recorderFormat && state.opts.width >= SMALL_CHARS_WIDTH) info.push(smallCharsHint(state.opts.width));
  els.exportInfo.textContent = info.join(state.lang === 'zh' ? '；' : '. ');
  if (job) {
    const done = Math.min(job.elapsed, job.plan.duration);
    els.exportBar.value = job.plan.duration ? done / job.plan.duration : 0;
    els.exportText.textContent = t('exportProgress', { done: done.toFixed(1), total: job.plan.duration.toFixed(1) });
    const hints = [t('exportForeground')];
    if (job.plan.truncated) hints.unshift(t('exportTruncated', { max: VIDEO_MAX_SECONDS }));
    if (job.cols >= SMALL_CHARS_WIDTH) hints.push(smallCharsHint(job.cols));
    if (job.backgrounded) hints.push(t('exportBackground'));
    els.exportHint.textContent = hints.join(state.lang === 'zh' ? '；' : '. ');
  }
  updateTime();
}

const smallCharsHint = (cols) => t('exportSmallChars', { cols, max: VIDEO_MAX_SIDE });

function updateTime() {
  const v = els.video;
  const dur = Number.isFinite(v.duration) ? v.duration : 0;
  els.seek.max = String(dur || 1);
  if (!seeking) els.seek.value = String(v.currentTime);
  els.timeText.textContent = `${formatTime(v.currentTime)} / ${formatTime(dur)}`;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function setI18n(el, key) {
  el.dataset.i18n = key;
  el.textContent = t(key);
}

function applyLanguage() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
  els.langToggle.textContent = t('langSwitch');
  if (state.fileBase === null && state.base) {
    state.fileLabel = `${t('pasted')} · ${state.fileLabel.split(' · ').pop()}`;
  }
  refreshUI();
}

/** Build the width controls from core's width domain: one preset button per WIDTH_PRESETS entry,
 *  and the slider's range. Runs once at boot, before syncControls and bindEvents. */
function buildWidthControls() {
  els.widthPresets.replaceChildren(...WIDTH_PRESETS.map((w) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'width';
    input.value = String(w);
    const span = document.createElement('span');
    span.textContent = String(w);
    label.append(input, span);
    return label;
  }));
  els.widthRange.min = String(WIDTH_MIN);
  els.widthRange.max = String(WIDTH_MAX);
}

/** Show state.opts.width on both width controls: the slider and its value, and the preset
 *  button with that value checked (none checked when the width isn't a preset). */
function syncWidthControls() {
  const w = state.opts.width;
  els.widthRange.value = String(w);
  els.widthRangeVal.textContent = String(w);
  document.querySelectorAll('input[name="width"]').forEach((r) => { r.checked = Number(r.value) === w; });
}

/** The single entry point for width changes from either control. */
function setWidth(value) {
  state.opts.width = normalizeWidth(value);
  syncWidthControls();
  if (state.source === 'video') refreshVideoBar();  // the small-characters export hint follows the width
}

function syncControls() {
  syncWidthControls();
  document.querySelector(`input[name="charset"][value="${state.charsetChoice}"]`).checked = true;
  document.querySelector(`input[name="view"][value="${state.view}"]`).checked = true;
  document.querySelector(`input[name="zoom"][value="${state.zoom}"]`).checked = true;
  els.customRamp.value = state.customInput;
  els.invert.checked = state.opts.invert;
  els.dither.checked = state.opts.dither;
  els.color.checked = state.opts.color;
  els.edge.checked = state.opts.edge;
  els.edgeOnly.checked = state.opts.edgeOnly;
  els.pngScale.value = String(state.pngScale);
  els.imageFormat.value = state.imageFormat;
  els.exportFps.value = String(state.exportFps);
  for (const id of SLIDERS) {
    $(id).value = state.opts[id];
    updateSliderLabel(id);
  }
}

function updateSliderLabel(id) {
  const v = state.opts[id];
  $(`${id}Val`).textContent = id === 'gamma' ? v.toFixed(2) : String(v);
}

/* ---------- Loading files ---------- */

function showError(key) {
  state.error = key;
  refreshUI();
}

async function loadFile(file, fromPaste) {
  if (!file || state.exporting) return;
  const kind = classifyMedia(file);
  if (kind === 'heic') return showError('errHeic');
  if (kind === 'video' && !fromPaste) return loadVideo(file);
  if (kind !== 'image') return showError('errType');
  return loadImage(file, fromPaste);
}

async function loadImage(file, fromPaste) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return showError('errLoad');
  }
  stopVideo();

  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state.previewUrl = URL.createObjectURL(file);
  els.preview.src = state.previewUrl;

  const srcW = bitmap.width, srcH = bitmap.height;
  state.source = 'image';
  state.base = makeBase(bitmap);
  bitmap.close();
  state.fileBase = fromPaste ? null : file.name.replace(/\.[^.]+$/, '') || null;
  state.fileLabel = `${fromPaste ? t('pasted') : file.name} · ${srcW} × ${srcH}`;
  state.converted = false;
  state.result = null;
  state.cache = null;
  state.error = null;
  refreshUI();
}

/** Resolve once the element fires one of the ok events, reject on 'error'. */
function waitFor(el, okEvents) {
  return new Promise((resolve, reject) => {
    const done = (fn) => (e) => { cleanup(); fn(e); };
    const ok = done(resolve), bad = done(() => reject(new Error('media error')));
    const cleanup = () => {
      okEvents.forEach((ev) => el.removeEventListener(ev, ok));
      el.removeEventListener('error', bad);
    };
    okEvents.forEach((ev) => el.addEventListener(ev, ok));
    el.addEventListener('error', bad);
  });
}

/**
 * Load a video into a fresh <video>; the loading result decides whether the browser can play
 * it (canPlayType is too unreliable for .mov). On failure the current source stays as it is.
 */
async function loadVideo(file) {
  const url = URL.createObjectURL(file);
  const v = makeMutedVideo();
  v.id = 'videoPreview';
  v.loop = true;
  try {
    v.src = url;
    await waitFor(v, ['loadedmetadata']);
    if (!v.videoWidth || !v.videoHeight) throw new Error('no picture');
    // WebM files written by MediaRecorder often report an infinite duration until the end has
    // been read; seeking far past the end makes the browser find the real one.
    if (!Number.isFinite(v.duration)) {
      v.currentTime = 1e9;
      await waitFor(v, ['seeked']);
      v.currentTime = 0;
      await waitFor(v, ['seeked']);
    }
  } catch {
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
    return showError('errVideo');
  }

  stopVideo();
  els.video.replaceWith(v);
  els.video = v;
  bindVideoEvents(v);
  state.videoUrl = url;
  state.source = 'video';
  state.base = null;
  state.cache = null;
  if (state.previewUrl) { URL.revokeObjectURL(state.previewUrl); state.previewUrl = null; }
  els.preview.removeAttribute('src');
  state.fileBase = file.name.replace(/\.[^.]+$/, '') || null;
  state.fileLabel = `${file.name} · ${v.videoWidth} × ${v.videoHeight} · ${formatTime(v.duration)}`;
  state.converted = true;
  state.result = null;
  state.range = null;
  state.error = null;
  refreshUI();
  startFrameLoop(v);
  v.play().catch(() => refreshUI());
}

/** Stop the video preview and release its object URL (when switching to another file). */
function stopVideo() {
  state.frameLoop = null;
  if (!state.videoUrl) return;
  const v = els.video;
  v.pause();
  v.removeAttribute('src');
  v.load();
  URL.revokeObjectURL(state.videoUrl);
  state.videoUrl = null;
  state.range = null;
}

/**
 * Preview loop: one conversion per presented video frame (requestVideoFrameCallback, or
 * requestAnimationFrame when the video time has moved). Conversion is synchronous, so frames
 * that arrive while one is being drawn are skipped instead of queued: slow devices drop frames.
 */
function startFrameLoop(v) {
  const token = {};
  state.frameLoop = token;
  const rvfc = typeof v.requestVideoFrameCallback === 'function';
  let lastTime = -1;
  const step = () => {
    if (state.frameLoop !== token) return;
    if (!v.paused && !state.exporting && (rvfc || v.currentTime !== lastTime)) {
      lastTime = v.currentTime;
      render();
    }
    next();
  };
  const next = () => (rvfc ? v.requestVideoFrameCallback(step) : requestAnimationFrame(step));
  next();
}

let seeking = false;
function bindVideoEvents(v) {
  v.addEventListener('loadeddata', () => scheduleRender());
  v.addEventListener('seeked', () => { state.range = null; scheduleRender(); updateTime(); });
  v.addEventListener('play', () => refreshVideoBar());
  v.addEventListener('pause', () => refreshVideoBar());
  v.addEventListener('timeupdate', updateTime);
  v.addEventListener('durationchange', updateTime);
}

/* ---------- Clipboard & download ---------- */

async function copyResult() {
  if (!state.result) return;
  const text = state.result.lines.join('\n');
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  flashButton(els.copyBtn, ok ? 'copied' : 'copyFailed', 'copy');
}

function flashButton(btn, tempKey, key) {
  btn.textContent = t(tempKey);
  btn.dataset.i18n = tempKey;
  clearTimeout(btn._timer);
  btn._timer = setTimeout(() => { btn.dataset.i18n = key; btn.textContent = t(key); }, 1500);
}

function saveBlob(blob, ext) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.fileBase ?? 'ascii-art'}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadResult() {
  if (!state.result) return;
  saveBlob(new Blob([state.result.lines.join('\n')], { type: 'text/plain;charset=utf-8' }), 'txt');
}

/** Draw a result onto a new canvas laid out by pngLayout (black-and-white or per-cell colour). */
function renderImage(result, scale) {
  const L = pngLayout({ cols: result.cols, rows: result.rows, invert: result.invert, scale, charRatio: getCharRatio(), baseFontSize: PNG_BASE_FONT });
  if (!L.ok) return { layout: L, canvas: null };
  const canvas = document.createElement('canvas');
  canvas.width = L.width;
  canvas.height = L.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = L.background;
  ctx.fillRect(0, 0, L.width, L.height);
  renderCells(ctx, result, cellsOf(L));
  return { layout: L, canvas };
}

async function downloadImage() {
  if (!state.result) return;
  const result = state.result; // the frame on screen at the moment of the click
  const fmt = imageFormat(state.imageFormat);
  if (document.fonts) await document.fonts.ready;
  const { layout, canvas } = renderImage(result, state.pngScale);
  if (!canvas) { showNote(t('pngTooBig')); return; }
  if (layout.reduced) showNote(t('pngReduced', { scale: layout.scale.toFixed(1) }));
  canvas.toBlob((blob) => {
    if (!blob) { showNote(t('pngTooBig')); return; }
    // Browsers that can't encode a type silently return PNG instead: say so, don't save it.
    if (blob.type !== fmt.mime) { showNote(t('errImageFormat', { fmt: els.imageFormat.selectedOptions[0].textContent })); return; }
    saveBlob(blob, fmt.ext);
  }, fmt.mime, fmt.quality);
}

function showNote(text) {
  els.pngNote.textContent = text;
  els.pngNote.hidden = false;
  clearTimeout(els.pngNote._timer);
  els.pngNote._timer = setTimeout(() => { els.pngNote.hidden = true; }, 4000);
}

/* ---------- Video export ---------- */

function detectRecorder() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') return null;
  return pickRecorderFormat((type) => MediaRecorder.isTypeSupported(type));
}

/** Disable every option and file input while exporting, so the recording can't change midway. */
function lockControls(locked) {
  els.controls.querySelectorAll('input, button, select, textarea').forEach((el) => { el.disabled = locked; });
  els.dropZone.tabIndex = locked ? -1 : 0;
  refreshUI();
}

/**
 * Record the drawing of the whole video (up to VIDEO_MAX_SECONDS) in real time: a separate muted
 * <video> plays from 0 at 1×, every frame is converted onto a canvas whose captureStream feeds
 * MediaRecorder. Options are frozen at the start. No audio track.
 */
async function exportVideo() {
  const fmt = state.recorderFormat;
  const src = els.video;
  if (!fmt || state.exporting || state.source !== 'video') return;
  const plan = framePlan({ duration: src.duration, fps: state.exportFps });
  if (!plan.ok) { showNote(t('exportFailed')); return; }

  const opts = { ...state.opts };
  if (document.fonts) await document.fonts.ready;
  const rows = computeRows(src.videoWidth, src.videoHeight, opts.width);
  const L = videoLayout({ cols: opts.width, rows, invert: opts.invert, scale: VIDEO_EXPORT_SCALE, charRatio: getCharRatio(), baseFontSize: PNG_BASE_FONT });
  if (!L.ok) { showNote(t('exportTooBig')); return; }

  const canvas = document.createElement('canvas');
  canvas.width = L.width;
  canvas.height = L.height;
  const ctx = canvas.getContext('2d');
  const v = makeMutedVideo();
  v.className = 'offscreen-video';
  document.body.appendChild(v);

  const job = { plan, cols: opts.width, elapsed: 0, canceled: false, failed: false, backgrounded: false, recorder: null, stream: null, finish: null };
  const wasPlaying = !src.paused;
  state.exporting = job;
  src.pause();
  lockControls(true);

  const sampler = makeFrameSampler();
  let range = null;
  const drawFrame = () => {
    const sample = sampler(v, opts.width);
    range = smoothRange(range, stretchRange(sample, opts));
    const r = convertSample(sample, opts, range);
    ctx.fillStyle = L.background;
    ctx.fillRect(0, 0, L.width, L.height);
    renderCells(ctx, r, cellsOf(L));
  };

  const chunks = [];
  try {
    v.src = state.videoUrl;
    await waitFor(v, ['loadeddata']);
    drawFrame();
    job.stream = canvas.captureStream(state.exportFps);
    const rec = new MediaRecorder(job.stream, { mimeType: fmt.mimeType, videoBitsPerSecond: VIDEO_BITRATE });
    job.recorder = rec;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((resolve) => { rec.onstop = resolve; });
    rec.onerror = () => { job.failed = true; job.finish(); };
    job.finish = () => {
      if (rec.state !== 'inactive') rec.stop();
      v.pause();
    };
    rec.start(1000);
    await v.play();

    // requestAnimationFrame, not requestVideoFrameCallback: browsers skip video frame callbacks
    // for a video that isn't composited, and the export video is invisible. rAF stops in a
    // background tab, so there a (throttled) timer keeps frames coming instead of one frozen frame.
    let lastTime = -1;
    const step = () => {
      if (rec.state === 'inactive') return;
      if (v.currentTime >= plan.duration || v.ended) { job.finish(); return; }
      if (v.currentTime !== lastTime) {
        lastTime = v.currentTime;
        drawFrame();
        job.elapsed = v.currentTime;
        refreshVideoBar();
      }
      if (document.hidden) setTimeout(step, 1000 / state.exportFps); else requestAnimationFrame(step);
    };
    v.addEventListener('ended', () => job.finish());
    v.addEventListener('error', () => { job.failed = true; job.finish(); });
    step();
    await stopped;
  } catch {
    job.failed = true;
    if (job.recorder && job.recorder.state !== 'inactive') job.recorder.stop();
  }

  if (job.stream) job.stream.getTracks().forEach((tr) => tr.stop());
  v.pause();
  v.removeAttribute('src');
  v.load();
  v.remove();
  state.exporting = null;
  lockControls(false);
  if (job.failed) showNote(t('exportFailed'));
  else if (!job.canceled && chunks.length) saveBlob(new Blob(chunks, { type: fmt.mimeType.split(';')[0] }), fmt.ext);
  else if (!job.canceled) showNote(t('exportFailed'));
  if (wasPlaying && state.source === 'video') els.video.play().catch(() => refreshUI());
}

function cancelExport() {
  const job = state.exporting;
  if (!job) return;
  job.canceled = true;
  if (job.finish) job.finish();
}

/** Apply the custom ramp box: render if valid, otherwise keep the drawing on screen. */
function applyCustomRamp() {
  const v = validateRamp(state.customInput);
  state.rampError = v.ok || state.customInput === '' ? null : v.reason;
  if (v.ok) {
    state.opts.charset = 'custom';
    state.opts.customRamp = v.ramp;
    scheduleRender();
  }
  refreshUI();
}

/* ---------- Events ---------- */

function bindEvents() {
  els.fileInput.addEventListener('change', () => {
    loadFile(els.fileInput.files[0], false);
    els.fileInput.value = '';
  });
  els.dropZone.addEventListener('keydown', (e) => {
    if (state.exporting) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
  });

  // Drag & drop anywhere on the page.
  let dragDepth = 0;
  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (state.exporting) return;
    dragDepth++;
    els.dragOverlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dragOverlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    els.dragOverlay.hidden = true;
    loadFile(e.dataTransfer.files[0], false);
  });

  // Paste an image from the clipboard (images only, never video).
  document.addEventListener('paste', (e) => {
    const item = Array.from(e.clipboardData?.items || []).find((it) => it.kind === 'file' && it.type.startsWith('image/'));
    if (!item) return;
    e.preventDefault();
    loadFile(item.getAsFile(), true);
  });

  els.convertBtn.addEventListener('click', () => {
    if (!state.base) return;
    state.converted = true;
    render();
  });

  document.querySelectorAll('input[name="width"]').forEach((r) => r.addEventListener('change', () => {
    setWidth(r.value);
    scheduleRender();
  }));
  // Dragging fires many input events per frame: convert at most once per animation frame, always
  // with the latest width (render reads state.opts.width when the frame runs).
  let widthFrame = 0;
  els.widthRange.addEventListener('input', () => {
    setWidth(els.widthRange.value);
    if (!state.converted || widthFrame) return;
    if (state.source === 'video' && !els.video.paused) return;  // the playing frame loop picks it up
    widthFrame = requestAnimationFrame(() => { widthFrame = 0; render(); });
  });
  document.querySelectorAll('input[name="charset"]').forEach((r) => r.addEventListener('change', () => {
    state.charsetChoice = r.value;
    if (r.value === 'custom') { applyCustomRamp(); return; }
    state.opts.charset = r.value;
    state.rampError = null;
    refreshUI();
    scheduleRender();
  }));
  els.customRamp.addEventListener('input', () => {
    state.customInput = els.customRamp.value;
    applyCustomRamp();
  });
  els.invert.addEventListener('change', () => { state.opts.invert = els.invert.checked; scheduleRender(); });
  els.dither.addEventListener('change', () => { state.opts.dither = els.dither.checked; scheduleRender(); });
  els.color.addEventListener('change', () => { state.opts.color = els.color.checked; scheduleRender(); });
  els.edge.addEventListener('change', () => { state.opts.edge = els.edge.checked; refreshUI(); scheduleRender(); });
  els.edgeOnly.addEventListener('change', () => { state.opts.edgeOnly = els.edgeOnly.checked; scheduleRender(); });
  document.querySelectorAll('input[name="view"]').forEach((r) => r.addEventListener('change', () => {
    state.view = r.value;
    refreshUI();
    layoutPreview();
  }));
  document.querySelectorAll('input[name="zoom"]').forEach((r) => r.addEventListener('change', () => {
    state.zoom = Number(r.value);
    layoutPreview();
  }));
  els.pngScale.addEventListener('change', () => { state.pngScale = Number(els.pngScale.value); });
  els.imageFormat.addEventListener('change', () => { state.imageFormat = els.imageFormat.value; });
  els.exportFps.addEventListener('change', () => { state.exportFps = Number(els.exportFps.value); });

  for (const id of SLIDERS) {
    $(id).addEventListener('input', () => {
      state.opts[id] = Number($(id).value);
      updateSliderLabel(id);
      scheduleRender();
    });
  }
  els.resetBtn.addEventListener('click', () => {
    for (const id of SLIDERS) state.opts[id] = DEFAULTS[id];
    syncControls();
    scheduleRender();
  });

  els.copyBtn.addEventListener('click', copyResult);
  els.downloadBtn.addEventListener('click', downloadResult);
  els.imageBtn.addEventListener('click', downloadImage);

  // Video transport.
  els.playBtn.addEventListener('click', () => {
    const v = els.video;
    if (v.paused) v.play().catch(() => refreshVideoBar()); else v.pause();
  });
  els.seek.addEventListener('input', () => {
    seeking = true;
    els.video.currentTime = Number(els.seek.value);
  });
  els.seek.addEventListener('change', () => { seeking = false; });
  els.exportBtn.addEventListener('click', exportVideo);
  els.cancelExportBtn.addEventListener('click', cancelExport);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.exporting) {
      state.exporting.backgrounded = true;
      refreshVideoBar();
    }
  });

  els.langToggle.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    applyLanguage();
  });

  new ResizeObserver(() => layoutPreview()).observe(els.stage);
  watchPixelRatio();
}

/* ---------- Boot ---------- */

state.recorderFormat = detectRecorder();
buildWidthControls();
syncControls();
bindEvents();
bindVideoEvents(els.video);
applyLanguage();
if (document.fonts) document.fonts.ready.then(() => { charRatio = measureCharRatio(); invalidateAtlases(); layoutPreview(); });
