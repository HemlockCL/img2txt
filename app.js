'use strict';

/* =====================================================================
 * Constants
 * ===================================================================== */

// Every ramp goes from light (index 0, a space) to dark.
const CHARSETS = {
  short: ' .:-=+*#%@',
  long: Array.from('$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ').reverse().join(''),
  blocks: ' ░▒▓█',
};

const DEFAULTS = {
  width: 100,
  charset: 'short',
  invert: false,
  dither: false,
  brightness: 0,
  contrast: 0,
  gamma: 1,
  sharpen: 0,
};

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/x-ms-bmp'];
const MAX_BASE_SIDE = 1600;     // huge images are shrunk to this before anything else
const CHAR_ASPECT = 0.5;        // a monospace cell is roughly twice as tall as it is wide
const TRANSPARENT_CUTOFF = 0.05;
const FONT_STACK = '"Cascadia Mono", Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", "Courier New", monospace';

/* =====================================================================
 * i18n
 * ===================================================================== */

const STRINGS = {
  zh: {
    title: 'img2txt · 图片转字符画',
    tagline: '图片转字符画',
    privacy: '图片只在你的浏览器里处理，不会上传',
    langSwitch: 'English',
    dropTitle: '选择图片',
    dropSub: '点击、拖拽到这里，或 Ctrl+V 粘贴',
    dropOverlay: '松开以加载图片',
    convert: '转换',
    widthLabel: '宽度（每行字符数）',
    charsetLabel: '字符集',
    charsetShort: '短阶梯',
    charsetLong: '长阶梯',
    charsetBlocks: '方块',
    blocksNote: '部分字体下方块字符可能不等宽，贴到别处时可能错位',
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
    phEmpty: '先选择一张图片',
    phReady: '点击左侧「转换」生成字符画',
    dims: '{cols} × {rows} 字符',
    pasted: '粘贴的图片',
    errType: '不支持这种格式，请使用静态的 JPG、PNG、WebP 或 BMP 图片',
    errLoad: '图片读取失败，文件可能已损坏',
  },
  en: {
    title: 'img2txt · Image to text art',
    tagline: 'Image to text art',
    privacy: 'Images are processed in your browser and never uploaded',
    langSwitch: '中文',
    dropTitle: 'Choose an image',
    dropSub: 'Click, drop it here, or paste with Ctrl+V',
    dropOverlay: 'Drop to load the image',
    convert: 'Convert',
    widthLabel: 'Width (characters per line)',
    charsetLabel: 'Character set',
    charsetShort: 'Short',
    charsetLong: 'Long',
    charsetBlocks: 'Blocks',
    blocksNote: 'Block characters are not equal width in some fonts and may misalign when pasted elsewhere',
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
    phEmpty: 'Choose an image to start',
    phReady: 'Click "Convert" on the left to generate the text art',
    dims: '{cols} × {rows} characters',
    pasted: 'Pasted image',
    errType: 'Unsupported format. Please use a static JPG, PNG, WebP or BMP image',
    errLoad: 'Could not read the image; the file may be damaged',
  },
};

function t(key, vars) {
  let s = STRINGS[state.lang][key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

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

/** Map brightness values to characters, optionally with Floyd–Steinberg dithering. */
function mapToChars(values, alpha, cols, rows, ramp, invert, dither) {
  const chars = Array.from(ramp);
  const L = chars.length - 1;
  const level = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const darkness = invert ? values[i] / 255 : 1 - values[i] / 255;
    level[i] = darkness * L;
  }

  const lines = new Array(rows);
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (alpha[i] < TRANSPARENT_CUTOFF) { line += chars[0]; continue; }
      const q = clamp(Math.round(level[i]), 0, L);
      line += chars[q];
      if (dither) {
        const err = level[i] - q;
        if (x + 1 < cols) level[i + 1] += err * 7 / 16;
        if (y + 1 < rows) {
          if (x > 0) level[i + cols - 1] += err * 3 / 16;
          level[i + cols] += err * 5 / 16;
          if (x + 1 < cols) level[i + cols + 1] += err * 1 / 16;
        }
      }
    }
    lines[y] = line;
  }
  return lines;
}

/* =====================================================================
 * Canvas helpers (sampling the image into a grid)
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

function sampleImage(base, cols) {
  const rows = computeRows(base.width, base.height, cols);
  const canvas = resizeTo(base, cols, rows);
  const data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cols, rows).data;
  const n = cols * rows;
  const gray = new Float32Array(n);
  const alpha = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    alpha[i] = data[p + 3] / 255;
  }
  return { gray, alpha, cols, rows };
}

function imageToText(base, opts, cache) {
  let sample = cache && cache.cols === opts.width ? cache.sample : null;
  if (!sample) sample = sampleImage(base, opts.width);
  const values = processGray(sample, opts);
  const lines = mapToChars(values, sample.alpha, sample.cols, sample.rows, CHARSETS[opts.charset], opts.invert, opts.dither);
  return { lines, cols: sample.cols, rows: sample.rows, sample };
}

/* =====================================================================
 * UI state
 * ===================================================================== */

const state = {
  lang: 'zh',
  opts: { ...DEFAULTS },
  base: null,          // downscaled canvas of the current image
  fileBase: null,      // file name without extension, null for pasted images
  fileLabel: '',
  previewUrl: null,
  converted: false,
  result: null,        // { lines, cols, rows }
  cache: null,         // { cols, sample }
  error: null,
};

const $ = (id) => document.getElementById(id);
const els = {
  fileInput: $('fileInput'), dropZone: $('dropZone'), preview: $('preview'), dropHint: $('dropHint'),
  fileMeta: $('fileMeta'), error: $('error'), convertBtn: $('convertBtn'),
  charsetPreview: $('charsetPreview'), blocksNote: $('blocksNote'),
  invert: $('invert'), dither: $('dither'), resetBtn: $('resetBtn'),
  copyBtn: $('copyBtn'), downloadBtn: $('downloadBtn'), dims: $('dims'),
  stage: $('stage'), output: $('output'), placeholder: $('placeholder'),
  langToggle: $('langToggle'), dragOverlay: $('dragOverlay'),
};
const SLIDERS = ['brightness', 'contrast', 'gamma', 'sharpen'];

/* ---------- Rendering ---------- */

let renderQueued = false;
function scheduleRender() {
  if (!state.converted || renderQueued) return;
  renderQueued = true;
  setTimeout(() => { renderQueued = false; render(); }, 0);
}

function render() {
  if (!state.base || !state.converted) return;
  const r = imageToText(state.base, state.opts, state.cache);
  state.cache = { cols: r.cols, sample: r.sample };
  state.result = { lines: r.lines, cols: r.cols, rows: r.rows };
  els.output.textContent = r.lines.join('\n');
  refreshUI();
  fitOutput();
}

let charRatio = null;
function measureCharRatio() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `100px ${FONT_STACK}`;
  return ctx.measureText('M').width / 100;
}

/** Pick a font size so the whole drawing fits; line height keeps each cell 2:1 tall. */
function fitOutput() {
  if (!state.result) return;
  if (!charRatio) charRatio = measureCharRatio();
  const style = getComputedStyle(els.stage);
  const availW = els.stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const availH = els.stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const lineHeight = charRatio / CHAR_ASPECT; // in em
  const { cols, rows } = state.result;
  const size = Math.min(availW / (cols * charRatio), availH / (rows * lineHeight));
  els.output.style.fontSize = `${Math.max(1, Math.floor(size * 100) / 100)}px`;
  els.output.style.lineHeight = String(lineHeight);
}

function refreshUI() {
  const hasImage = !!state.base;
  const hasResult = state.converted && !!state.result;

  els.preview.hidden = !hasImage;
  els.dropHint.hidden = hasImage;
  els.fileMeta.textContent = hasImage ? state.fileLabel : '';
  els.error.hidden = !state.error;
  els.error.textContent = state.error ? t(state.error) : '';

  els.convertBtn.disabled = !hasImage || state.converted;
  els.copyBtn.disabled = !hasResult;
  els.downloadBtn.disabled = !hasResult;

  els.output.hidden = !hasResult;
  els.placeholder.hidden = hasResult;
  els.placeholder.textContent = hasImage ? t('phReady') : t('phEmpty');
  els.dims.textContent = hasResult ? t('dims', { cols: state.result.cols, rows: state.result.rows }) : '';

  els.charsetPreview.textContent = `“${CHARSETS[state.opts.charset]}”`;
  els.blocksNote.hidden = state.opts.charset !== 'blocks';
}

function applyLanguage() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  els.langToggle.textContent = t('langSwitch');
  if (state.fileBase === null && state.base) {
    state.fileLabel = `${t('pasted')} · ${state.fileLabel.split(' · ').pop()}`;
  }
  refreshUI();
}

function syncControls() {
  document.querySelector(`input[name="width"][value="${state.opts.width}"]`).checked = true;
  document.querySelector(`input[name="charset"][value="${state.opts.charset}"]`).checked = true;
  els.invert.checked = state.opts.invert;
  els.dither.checked = state.opts.dither;
  for (const id of SLIDERS) {
    $(id).value = state.opts[id];
    updateSliderLabel(id);
  }
}

function updateSliderLabel(id) {
  const v = state.opts[id];
  $(`${id}Val`).textContent = id === 'gamma' ? v.toFixed(2) : String(v);
}

/* ---------- Loading images ---------- */

async function loadFile(file, fromPaste) {
  if (!file) return;
  if (!ALLOWED_TYPES.includes(file.type)) {
    state.error = 'errType';
    refreshUI();
    return;
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    state.error = 'errLoad';
    refreshUI();
    return;
  }

  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state.previewUrl = URL.createObjectURL(file);
  els.preview.src = state.previewUrl;

  const srcW = bitmap.width, srcH = bitmap.height;
  state.base = makeBase(bitmap);
  bitmap.close();
  state.fileBase = fromPaste ? null : file.name.replace(/\.[^.]+$/, '') || null;
  state.fileLabel = `${fromPaste ? t('pasted') : file.name} · ${srcW} × ${srcH}`;
  state.converted = false;
  state.result = null;
  state.cache = null;
  state.error = null;
  els.output.textContent = '';
  refreshUI();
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

function downloadResult() {
  if (!state.result) return;
  const blob = new Blob([state.result.lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.fileBase ?? 'ascii-art'}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Events ---------- */

function bindEvents() {
  els.fileInput.addEventListener('change', () => {
    loadFile(els.fileInput.files[0], false);
    els.fileInput.value = '';
  });
  els.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
  });

  // Drag & drop anywhere on the page.
  let dragDepth = 0;
  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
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

  // Paste an image from the clipboard.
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
    state.opts.width = Number(r.value);
    scheduleRender();
  }));
  document.querySelectorAll('input[name="charset"]').forEach((r) => r.addEventListener('change', () => {
    state.opts.charset = r.value;
    refreshUI();
    scheduleRender();
  }));
  els.invert.addEventListener('change', () => { state.opts.invert = els.invert.checked; scheduleRender(); });
  els.dither.addEventListener('change', () => { state.opts.dither = els.dither.checked; scheduleRender(); });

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

  els.langToggle.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    applyLanguage();
  });

  new ResizeObserver(() => fitOutput()).observe(els.stage);
}

/* ---------- Boot ---------- */

syncControls();
bindEvents();
applyLanguage();
if (document.fonts) document.fonts.ready.then(() => { charRatio = measureCharRatio(); fitOutput(); });
