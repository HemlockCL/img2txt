'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { convertGrid, stretchRange, smoothRange } = require('../core.js');
const fixtures = require('./fixtures/v1-regression.json');

const BASE = { brightness: 0, contrast: 0, gamma: 1, sharpen: 0, invert: false, dither: false, charset: 'long' };

function grid(cols, rows, grayFn, alphaFn = () => 1) {
  const gray = new Float32Array(cols * rows), alpha = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) { gray[y * cols + x] = grayFn(x, y); alpha[y * cols + x] = alphaFn(x, y); }
  }
  return { gray, alpha, cols, rows };
}

const samples = [
  grid(30, 10, (x, y) => 60 + x * 3 + y * 2),
  grid(20, 8, () => 128),
  grid(20, 8, (x) => x * 12, (x) => (x < 3 ? 0 : 1)),
  grid(10, 4, () => 0, () => 0),
];
const variants = [BASE, { ...BASE, invert: true }, { ...BASE, dither: true, sharpen: 40 }, { ...BASE, edge: true, edgeThreshold: 25 }];

test('a range computed from the grid gives the same output as not passing one', () => {
  for (const s of samples) {
    for (const opts of variants) {
      assert.deepEqual(convertGrid(s, opts, stretchRange(s, opts)), convertGrid(s, opts), JSON.stringify(opts));
    }
  }
});

test('v1 regression fixtures also match when the computed range is passed in', () => {
  for (const c of fixtures.cases) {
    const g = fixtures.grids[c.grid];
    const s = { cols: g.cols, rows: g.rows, gray: Float32Array.from(g.gray), alpha: Float32Array.from(g.alpha) };
    const opts = { ...c.opts, edge: false };
    assert.deepEqual(convertGrid(s, opts, stretchRange(s, opts)), c.lines);
  }
});

test('the range spans the visible tones', () => {
  const r = stretchRange(grid(50, 2, (x) => 50 + x * 2), BASE);
  assert.ok(r.lo >= 50 && r.lo < 60, JSON.stringify(r));
  assert.ok(r.hi > 140 && r.hi <= 148, JSON.stringify(r));
});

test('an external range changes the output: a wide range keeps a dim frame dim', () => {
  const dim = grid(20, 4, (x) => 100 + x);         // low-contrast frame
  const stretched = convertGrid(dim, BASE).join('');
  const kept = convertGrid(dim, BASE, { lo: 0, hi: 255 }).join('');
  assert.notEqual(stretched, kept);
});

test('smoothing: the first frame uses its own range', () => {
  assert.deepEqual(smoothRange(null, { lo: 10, hi: 200 }), { lo: 10, hi: 200 });
});

test('smoothing: an unchanged range stays the same', () => {
  assert.deepEqual(smoothRange({ lo: 10, hi: 200 }, { lo: 10, hi: 200 }), { lo: 10, hi: 200 });
});

test('smoothing: a sudden change only moves part of the way', () => {
  const r = smoothRange({ lo: 0, hi: 100 }, { lo: 100, hi: 255 });
  assert.ok(r.lo > 0 && r.lo < 100, JSON.stringify(r));
  assert.ok(r.hi > 100 && r.hi < 255, JSON.stringify(r));
});

test('smoothing: repeated frames converge on the new range', () => {
  let r = { lo: 0, hi: 100 };
  for (let i = 0; i < 200; i++) r = smoothRange(r, { lo: 100, hi: 255 });
  assert.ok(Math.abs(r.lo - 100) < 0.5 && Math.abs(r.hi - 255) < 0.5, JSON.stringify(r));
});
