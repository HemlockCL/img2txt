'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cellColors, convertGrid } = require('../core.js');

const BASE = { brightness: 0, contrast: 0, gamma: 1, sharpen: 0, invert: false, dither: false, charset: 'short' };

/** Build an RGB sample from (x, y) => [r, g, b], optional (x, y) => alpha. gray uses the usual luma. */
function rgbGrid(cols, rows, rgbFn, alphaFn = () => 1) {
  const n = cols * rows;
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
  const gray = new Float32Array(n), alpha = new Float32Array(n);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      [r[i], g[i], b[i]] = rgbFn(x, y);
      gray[i] = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i];
      alpha[i] = alphaFn(x, y);
    }
  }
  return { gray, alpha, r, g, b, cols, rows };
}

const parse = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
function hue([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return null;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
const hueClose = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < 3;

const MID = [40, 140, 200]; // mid-tone blue: readable on white and on black

test('a solid mid-tone grid gives that colour in every cell, on either background', () => {
  const s = rgbGrid(6, 4, () => MID);
  for (const invert of [false, true]) {
    const colors = cellColors(s, { ...BASE, invert });
    assert.equal(colors.length, 24);
    for (const c of colors) assert.deepEqual(parse(c), MID);
  }
});

test('colours are #rrggbb strings', () => {
  const colors = cellColors(rgbGrid(2, 1, (x) => (x ? [255, 0, 0] : [0, 128, 255])), BASE);
  for (const c of colors) assert.match(c, /^#[0-9a-f]{6}$/);
});

test('on a white background a too-light colour is darkened, keeping its hue', () => {
  const pale = [255, 240, 120];
  const [c] = cellColors(rgbGrid(1, 1, () => pale), BASE);
  const out = parse(c);
  assert.ok(luma(out) < luma(pale) - 40, `${c} should be clearly darker`);
  assert.ok(hueClose(hue(out), hue(pale)), `${c} hue ${hue(out)} vs ${hue(pale)}`);
});

test('on a black background a too-dark colour is lightened, keeping its hue', () => {
  const deep = [40, 10, 60];
  const [c] = cellColors(rgbGrid(1, 1, () => deep), { ...BASE, invert: true });
  const out = parse(c);
  assert.ok(luma(out) > luma(deep) + 40, `${c} should be clearly lighter`);
  assert.ok(hueClose(hue(out), hue(deep)), `${c} hue ${hue(out)} vs ${hue(deep)}`);
});

test('white on white and black on black stay visible', () => {
  const [onWhite] = cellColors(rgbGrid(1, 1, () => [255, 255, 255]), BASE);
  const [onBlack] = cellColors(rgbGrid(1, 1, () => [0, 0, 0]), { ...BASE, invert: true });
  assert.ok(luma(parse(onWhite)) < 200, onWhite);
  assert.ok(luma(parse(onBlack)) > 60, onBlack);
});

test('dark colours on white and light colours on black are left alone', () => {
  const [a] = cellColors(rgbGrid(1, 1, () => [20, 30, 90]), BASE);
  const [b] = cellColors(rgbGrid(1, 1, () => [250, 220, 180]), { ...BASE, invert: true });
  assert.deepEqual(parse(a), [20, 30, 90]);
  assert.deepEqual(parse(b), [250, 220, 180]);
});

test('tone sliders and modes do not change the colours', () => {
  const s = rgbGrid(8, 5, (x, y) => [x * 30, y * 50, 255 - x * 20]);
  const ref = cellColors(s, BASE);
  const tweaked = { ...BASE, brightness: 80, contrast: -60, gamma: 2.2, sharpen: 100, dither: true, edge: true, edgeThreshold: 10, charset: 'blocks' };
  assert.deepEqual(cellColors(s, tweaked), ref);
});

test('transparent cells get no colour', () => {
  const s = rgbGrid(4, 1, () => MID, (x) => (x < 2 ? 0 : 1));
  const colors = cellColors(s, BASE);
  assert.deepEqual(colors.slice(0, 2), [null, null]);
  assert.deepEqual(parse(colors[2]), MID);
});

test('a grid without RGB falls back to grey from the gray channel', () => {
  const s = { gray: Float32Array.from([100]), alpha: Float32Array.from([1]), cols: 1, rows: 1 };
  assert.deepEqual(parse(cellColors(s, BASE)[0]), [100, 100, 100]);
});

test('characters are the same with or without RGB channels, under any options', () => {
  const s = rgbGrid(24, 10, (x, y) => [(x * 11) % 256, (y * 37) % 256, (x * y * 5) % 256], (x) => (x === 0 ? 0 : 1));
  const plain = { gray: s.gray, alpha: s.alpha, cols: s.cols, rows: s.rows };
  const variants = [
    BASE,
    { ...BASE, invert: true, dither: true },
    { ...BASE, charset: 'blocks', brightness: 30, sharpen: 50 },
    { ...BASE, edge: true, edgeThreshold: 20, edgeOnly: true },
  ];
  for (const opts of variants) assert.deepEqual(convertGrid(s, opts), convertGrid(plain, opts), JSON.stringify(opts));
});
