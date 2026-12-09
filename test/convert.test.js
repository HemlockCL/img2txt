'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core.js');
const fixtures = require('./fixtures/v1-regression.json');

const { convertGrid } = core;

const BASE = { brightness: 0, contrast: 0, gamma: 1, sharpen: 0, invert: false, dither: false, charset: 'short' };

/** Build a sample from a function (x, y) => brightness, optional (x, y) => alpha. */
function grid(cols, rows, grayFn, alphaFn = () => 1) {
  const gray = new Float32Array(cols * rows);
  const alpha = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      gray[y * cols + x] = grayFn(x, y);
      alpha[y * cols + x] = alphaFn(x, y);
    }
  }
  return { gray, alpha, cols, rows };
}

const codepoints = (s) => Array.from(s).length;

test('v1 regression: output matches the first version when edge mode is off', () => {
  for (const c of fixtures.cases) {
    const g = fixtures.grids[c.grid];
    const sample = { cols: g.cols, rows: g.rows, gray: Float32Array.from(g.gray), alpha: Float32Array.from(g.alpha) };
    assert.deepEqual(convertGrid(sample, { ...c.opts, edge: false }), c.lines, `${c.grid} ${JSON.stringify(c.opts)}`);
  }
});

test('output shape: rows lines, each with cols code points (trailing spaces kept)', () => {
  const sample = grid(9, 5, (x) => (x < 4 ? 0 : 255));
  for (const charset of ['short', 'long', 'blocks']) {
    const lines = convertGrid(sample, { ...BASE, charset });
    assert.equal(lines.length, 5);
    for (const l of lines) assert.equal(codepoints(l), 9);
    assert.ok(lines[0].endsWith(' '), 'white right side becomes trailing spaces');
  }
});

test('20 and 400 columns: each line is cols wide and the line count follows computeRows', () => {
  for (const cols of [20, 400]) {
    const rows = core.computeRows(800, 600, cols);
    const sample = grid(cols, rows, (x, y) => (x * 7 + y * 3) % 256);
    for (const opts of [BASE, { ...BASE, charset: 'blocks', dither: true }, { ...BASE, edge: true, edgeOnly: true, edgeThreshold: 40 }]) {
      const lines = convertGrid(sample, opts);
      assert.equal(lines.length, rows, `${cols} cols`);
      for (const l of lines) assert.equal(codepoints(l), cols);
    }
  }
});

/* ---------- custom ramp ---------- */

const split = grid(8, 4, (x) => (x < 4 ? 255 : 0)); // white left, black right

test('custom ramp: a two-character ramp maps a light/dark split to two characters', () => {
  const lines = convertGrid(split, { ...BASE, charset: 'custom', customRamp: '.#' });
  assert.deepEqual(lines, Array(4).fill('....####'));
});

test('custom ramp: invert swaps the two characters', () => {
  const lines = convertGrid(split, { ...BASE, charset: 'custom', customRamp: '.#', invert: true });
  assert.deepEqual(lines, Array(4).fill('####....'));
});

test('custom ramp: dithering never leaves the ramp', () => {
  const ramp = 'xyz';
  const lines = convertGrid(grid(32, 6, (x, y) => (x * 8 + y * 13) % 256), { ...BASE, charset: 'custom', customRamp: ramp, dither: true });
  for (const ch of lines.join('')) assert.ok(ramp.includes(ch), `unexpected ${ch}`);
});

test('custom ramp: non-BMP characters count as one column each', () => {
  const lines = convertGrid(split, { ...BASE, charset: 'custom', customRamp: ' 𝄞' });
  for (const l of lines) assert.equal(codepoints(l), 8);
});

/* ---------- edge mode ---------- */

const EDGE = { ...BASE, edge: true, edgeThreshold: 30, edgeOnly: false };
const BACKSLASH = String.fromCharCode(92);
const EDGE_CHARS = new Set(['_', '|', '/', BACKSLASH]);
const edgeChars = (lines) => Array.from(lines.join('')).filter((c) => EDGE_CHARS.has(c));

const horizontal = grid(16, 16, (x, y) => (y < 8 ? 255 : 0));
const vertical = grid(16, 16, (x) => (x < 8 ? 255 : 0));

test('edge: a horizontal light/dark boundary is drawn with _ on the darker side', () => {
  const lines = convertGrid(horizontal, EDGE);
  assert.deepEqual(lines, [
    ...Array(8).fill(' '.repeat(16)),
    '_'.repeat(16),
    ...Array(7).fill('@'.repeat(16)),
  ]);
});

test('edge: a vertical boundary is drawn with |', () => {
  const lines = convertGrid(vertical, EDGE);
  assert.deepEqual(lines, Array(16).fill(' '.repeat(8) + '|' + '@'.repeat(7)));
});

// Cells are twice as tall as wide, so a boundary that looks 45° moves 2 columns per row.
test('edge: a visually 45° boundary rising to the right is drawn with /', () => {
  const lines = convertGrid(grid(32, 12, (x, y) => (x + 2 * y < 26 ? 255 : 0)), EDGE);
  const found = edgeChars(lines);
  assert.ok(found.length >= 10, lines.join('\n'));
  assert.ok(found.every((c) => c === '/'), lines.join('\n'));
});

test('edge: a visually 45° boundary falling to the right is drawn with a backslash', () => {
  const lines = convertGrid(grid(32, 12, (x, y) => (x - 2 * y > 6 ? 255 : 0)), EDGE);
  const found = edgeChars(lines);
  assert.ok(found.length >= 10, lines.join('\n'));
  assert.ok(found.every((c) => c === BACKSLASH), lines.join('\n'));
});

const disc = grid(40, 20, (x, y) => {
  const d = Math.hypot(x - 20, (y - 10) * 2);
  return clamp01((d - 6) / 10) * 255; // soft-edged dark disc
});
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

test('edge: threshold 100 draws no contour; a low threshold draws more than a high one', () => {
  assert.deepEqual(edgeChars(convertGrid(disc, { ...EDGE, edgeThreshold: 100 })), []);
  const low = edgeChars(convertGrid(disc, { ...EDGE, edgeThreshold: 10 })).length;
  const high = edgeChars(convertGrid(disc, { ...EDGE, edgeThreshold: 70 })).length;
  assert.ok(low > high && high > 0, `low=${low} high=${high}`);
});

test('edge: "contour only" leaves every non-contour cell blank', () => {
  const lines = convertGrid(horizontal, { ...EDGE, edgeOnly: true });
  assert.deepEqual(lines, [...Array(8).fill(' '.repeat(16)), '_'.repeat(16), ...Array(7).fill(' '.repeat(16))]);
});

test('edge: "contour only" uses spaces even when the ramp does not start with one', () => {
  const lines = convertGrid(horizontal, { ...EDGE, edgeOnly: true, charset: 'custom', customRamp: '.#' });
  assert.equal(lines[0], ' '.repeat(16));
});

test('edge: a transparent/opaque boundary produces a contour', () => {
  const lines = convertGrid(grid(16, 8, () => 0, (x) => (x < 8 ? 0 : 1)), EDGE);
  assert.deepEqual(lines, Array(8).fill(' '.repeat(8) + '|' + '@'.repeat(7)));
});

test('edge: a light subject on a transparent background still gets a contour, on the opaque side', () => {
  const lines = convertGrid(grid(16, 8, () => 255, (x) => (x < 8 ? 0 : 1)), EDGE);
  assert.deepEqual(lines, Array(8).fill(' '.repeat(8) + '|' + ' '.repeat(7)));
});

test('edge: invert keeps the contour and flips the tone mapping', () => {
  const lines = convertGrid(horizontal, { ...EDGE, invert: true });
  assert.ok(lines.some((l) => l === '_'.repeat(16)));
  assert.equal(lines[0], '@'.repeat(16));
  assert.equal(lines[15], ' '.repeat(16));
});

test('edge: contour cells are unchanged when dithering is on', () => {
  const img = grid(32, 16, (x, y) => (x < 16 ? 40 + x * 4 : 230 - y * 3));
  const plain = convertGrid(img, EDGE);
  const dithered = convertGrid(img, { ...EDGE, dither: true });
  const contour = (lines) => lines.map((l) => Array.from(l).map((c) => (EDGE_CHARS.has(c) ? c : '.')).join(''));
  assert.ok(edgeChars(plain).length > 0);
  assert.deepEqual(contour(dithered), contour(plain));
});

test('edge: flat images get no contour, even at threshold 0', () => {
  assert.deepEqual(edgeChars(convertGrid(grid(16, 8, () => 128), { ...EDGE, edgeThreshold: 0 })), []);
  // A gentle ramp has tiny gradients everywhere; normalising them must not invent outlines.
  assert.deepEqual(edgeChars(convertGrid(grid(64, 8, (x) => x * 4), { ...EDGE, edgeThreshold: 0 })), []);
});

test('edge: works with a custom ramp', () => {
  const lines = convertGrid(vertical, { ...EDGE, charset: 'custom', customRamp: '.#' });
  assert.deepEqual(lines, Array(16).fill('.'.repeat(8) + '|' + '#'.repeat(7)));
});
