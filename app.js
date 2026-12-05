'use strict';

const { CHAR_ASPECT, BLOCK_FILLS, computeRows, convertGrid, rampFor, validateRamp, pngLayout } = Img2txtCore;

/* =====================================================================
 * Constants
 * ===================================================================== */

const DEFAULTS = {
  width: 100,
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
};

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/x-ms-bmp'];
const MAX_BASE_SIDE = 1600;     // huge images are shrunk to this before anything else
const HEIC_TYPES = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'];
const PNG_BASE_FONT = 14;       // px at 1×
const ACTUAL_FONT_SIZE = 12;    // px in the "actual size" view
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
    converted: '已转换 ✓',
    widthLabel: '宽度（每行字符数）',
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
    dropSubTouch: '点击选择图片',
    viewFit: '适应窗口',
    viewActual: '原始大小',
    viewLabel: '查看方式',
    downloadPng: '下载 PNG',
    pngScaleLabel: 'PNG 清晰度',
    pngReduced: '图片过大，清晰度已降为 {scale}×',
    pngTooBig: '图片太大，无法导出 PNG',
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
    phEmpty: '先选择一张图片',
    phReady: '点击「转换」生成字符画',
    staleNote: '已载入新图片，点「转换」更新',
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
    converted: 'Converted ✓',
    widthLabel: 'Width (characters per line)',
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
    dropSubTouch: 'Tap to choose an image',
    viewFit: 'Fit',
    viewActual: 'Actual size',
    viewLabel: 'View',
    downloadPng: 'Download PNG',
    pngScaleLabel: 'PNG resolution',
    pngReduced: 'Image too large; resolution lowered to {scale}×',
    pngTooBig: 'The image is too large to export as PNG',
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
    phEmpty: 'Choose an image to start',
    phReady: 'Click "Convert" to generate the text art',
    staleNote: 'New image loaded. Click "Convert" to update',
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
  const lines = convertGrid(sample, opts);
  return { lines, cols: sample.cols, rows: sample.rows, sample };
}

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
  pngScale: 2,
  base: null,          // downscaled canvas of the current image
  fileBase: null,      // file name without extension, null for pasted images
  fileLabel: '',
  previewUrl: null,
  converted: false,
  result: null,        // { lines, cols, rows, fileBase }; kept (stale) when a new image loads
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
  customBox: $('customBox'), customRamp: $('customRamp'), rampError: $('rampError'),
  edge: $('edge'), edgeOnly: $('edgeOnly'), edgeControls: $('edgeControls'), edgeThreshold: $('edgeThreshold'),
  pngBtn: $('pngBtn'), pngScale: $('pngScale'), pngNote: $('pngNote'),
};
const SLIDERS = ['brightness', 'contrast', 'gamma', 'sharpen', 'edgeThreshold'];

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
  state.result = { lines: r.lines, cols: r.cols, rows: r.rows, fileBase: state.fileBase }; // name travels with the drawing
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
  els.stage.classList.toggle('actual', state.view === 'actual');
  if (state.view === 'actual') {
    els.output.style.fontSize = `${ACTUAL_FONT_SIZE}px`;
    els.output.style.lineHeight = String(charRatio / CHAR_ASPECT);
    return;
  }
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
  const hasResult = !!state.result;           // may be the previous image's drawing until Convert is clicked again
  const stale = hasResult && !state.converted;

  els.preview.hidden = !hasImage;
  els.dropHint.hidden = hasImage;
  els.fileMeta.textContent = hasImage ? state.fileLabel : '';
  els.error.hidden = !state.error;
  els.error.textContent = state.error ? t(state.error) : '';

  els.convertBtn.disabled = !hasImage || state.converted;
  const done = hasImage && state.converted;
  els.convertBtn.classList.toggle('done', done);
  els.convertBtn.dataset.i18n = done ? 'converted' : 'convert';
  els.convertBtn.textContent = t(els.convertBtn.dataset.i18n);
  // A stale drawing belongs to the previous image: never let it be copied or saved by mistake.
  els.copyBtn.disabled = !hasResult || stale;
  els.downloadBtn.disabled = !hasResult || stale;
  els.pngBtn.disabled = !hasResult || stale;
  document.body.classList.toggle('has-result', hasResult); // narrow layout pins the drawing above the controls

  els.output.hidden = !hasResult;
  els.placeholder.hidden = hasResult;
  els.placeholder.textContent = hasImage ? t('phReady') : t('phEmpty');
  els.dims.textContent = stale ? t('staleNote')
    : hasResult ? t('dims', { cols: state.result.cols, rows: state.result.rows }) : '';
  els.stage.classList.toggle('stale', stale);
  els.stage.classList.toggle('inverted', hasResult && state.opts.invert);

  const custom = state.charsetChoice === 'custom';
  els.customBox.hidden = !custom;
  els.rampError.hidden = !(custom && state.rampError);
  els.rampError.textContent = custom && state.rampError ? t(state.rampError) : '';
  els.customRamp.setAttribute('aria-invalid', String(custom && !!state.rampError));
  els.charsetPreview.textContent = `“${rampFor(state.opts)}”`;
  els.blocksNote.hidden = state.charsetChoice !== 'blocks';
  els.edgeControls.classList.toggle('disabled', !state.opts.edge);
  els.edgeOnly.disabled = !state.opts.edge;
  els.edgeThreshold.disabled = !state.opts.edge;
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

function syncControls() {
  document.querySelector(`input[name="width"][value="${state.opts.width}"]`).checked = true;
  document.querySelector(`input[name="charset"][value="${state.charsetChoice}"]`).checked = true;
  document.querySelector(`input[name="view"][value="${state.view}"]`).checked = true;
  els.customRamp.value = state.customInput;
  els.invert.checked = state.opts.invert;
  els.dither.checked = state.opts.dither;
  els.edge.checked = state.opts.edge;
  els.edgeOnly.checked = state.opts.edgeOnly;
  els.pngScale.value = String(state.pngScale);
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
  if (HEIC_TYPES.includes(file.type) || /\.hei[cf]$/i.test(file.name)) {
    state.error = 'errHeic';
    refreshUI();
    return;
  }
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
  state.converted = false;   // the previous drawing stays on screen, marked stale, until Convert
  state.cache = null;
  state.error = null;
  refreshUI();
}

/* ---------- Clipboard & download ---------- */

async function copyResult() {
  if (!state.result || !state.converted) return;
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
  a.download = `${state.result?.fileBase ?? 'ascii-art'}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadResult() {
  if (!state.result || !state.converted) return;
  saveBlob(new Blob([state.result.lines.join('\n')], { type: 'text/plain;charset=utf-8' }), 'txt');
}

/** Draw the drawing on screen cell by cell (never whole lines) so every glyph sits on the grid. */
function renderPng(result, invert, scale) {
  const ratio = charRatio || measureCharRatio();
  const L = pngLayout({ cols: result.cols, rows: result.rows, invert, scale, charRatio: ratio, baseFontSize: PNG_BASE_FONT });
  if (!L.ok) return { layout: L, canvas: null };
  const canvas = document.createElement('canvas');
  canvas.width = L.width;
  canvas.height = L.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = L.background;
  ctx.fillRect(0, 0, L.width, L.height);
  ctx.fillStyle = L.foreground;
  ctx.font = `${L.fontSize}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  result.lines.forEach((line, row) => {
    const y = L.padding + row * L.cellH;
    Array.from(line).forEach((ch, col) => {
      if (ch === ' ') return;
      const x = L.padding + col * L.cellW;
      const block = BLOCK_FILLS[ch];
      if (block) {
        const [bx, by, bw, bh] = block.rect;
        ctx.globalAlpha = block.alpha;
        ctx.fillRect(x + bx * L.cellW, y + by * L.cellH, bw * L.cellW, bh * L.cellH);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillText(ch, x + L.cellW / 2, y + L.cellH / 2);
      }
    });
  });
  return { layout: L, canvas };
}

async function downloadPng() {
  if (!state.result || !state.converted) return;
  const result = state.result;
  const invert = state.opts.invert;
  if (document.fonts) await document.fonts.ready;
  const { layout, canvas } = renderPng(result, invert, state.pngScale);
  if (!canvas) { showPngNote(t('pngTooBig')); return; }
  if (layout.reduced) showPngNote(t('pngReduced', { scale: layout.scale.toFixed(1) }));
  canvas.toBlob((blob) => { if (blob) saveBlob(blob, 'png'); else showPngNote(t('pngTooBig')); }, 'image/png');
}

function showPngNote(text) {
  els.pngNote.textContent = text;
  els.pngNote.hidden = false;
  clearTimeout(els.pngNote._timer);
  els.pngNote._timer = setTimeout(() => { els.pngNote.hidden = true; }, 4000);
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
    // On one-column layouts the drawing sits below the controls: bring it into view.
    if (window.matchMedia('(max-width: 768px)').matches) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      els.stage.closest('.output-panel').scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    }
  });

  document.querySelectorAll('input[name="width"]').forEach((r) => r.addEventListener('change', () => {
    state.opts.width = Number(r.value);
    scheduleRender();
  }));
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
  els.invert.addEventListener('change', () => { state.opts.invert = els.invert.checked; refreshUI(); scheduleRender(); });
  els.dither.addEventListener('change', () => { state.opts.dither = els.dither.checked; scheduleRender(); });
  els.edge.addEventListener('change', () => { state.opts.edge = els.edge.checked; refreshUI(); scheduleRender(); });
  els.edgeOnly.addEventListener('change', () => { state.opts.edgeOnly = els.edgeOnly.checked; scheduleRender(); });
  document.querySelectorAll('input[name="view"]').forEach((r) => r.addEventListener('change', () => {
    state.view = r.value;
    fitOutput();
  }));
  els.pngScale.addEventListener('change', () => { state.pngScale = Number(els.pngScale.value); });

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
  els.pngBtn.addEventListener('click', downloadPng);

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
