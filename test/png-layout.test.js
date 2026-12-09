'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pngLayout, PNG_MAX_SIDE, PNG_MAX_PIXELS } = require('../core.js');

const base = { cols: 100, rows: 40, invert: false, scale: 2, charRatio: 0.6, baseFontSize: 14 };

test('cell width follows the measured character ratio; cell height is twice the width', () => {
  const l = pngLayout(base);
  assert.equal(l.cellW, Math.round(0.6 * 14 * 2));
  assert.equal(l.cellH, 2 * l.cellW);
  assert.equal(l.scale, 2);
  assert.equal(l.reduced, false);
  assert.equal(l.ok, true);
});

test('size is the full grid (trailing spaces included) plus a one-cell margin on every side', () => {
  const l = pngLayout(base);
  assert.equal(l.padding, l.cellW);
  assert.equal(l.width, 100 * l.cellW + 2 * l.padding);
  assert.equal(l.height, 40 * l.cellH + 2 * l.padding);
});

test('cells are whole pixels so block characters tile without seams', () => {
  const l = pngLayout({ ...base, charRatio: 0.55, scale: 3 });
  assert.ok(Number.isInteger(l.cellW) && Number.isInteger(l.cellH));
  assert.ok(l.fontSize > 0);
});

test('colours: black on white normally, white on black when inverted', () => {
  assert.deepEqual([pngLayout(base).background, pngLayout(base).foreground], ['#ffffff', '#000000']);
  const inv = pngLayout({ ...base, invert: true });
  assert.deepEqual([inv.background, inv.foreground], ['#000000', '#ffffff']);
});

test('200 columns at 3× is reduced to fit the total-pixel budget', () => {
  const l = pngLayout({ ...base, cols: 200, rows: 100, scale: 3 });
  assert.equal(l.ok, true);
  assert.equal(l.reduced, true);
  assert.ok(l.scale < 3 && l.scale > 1, String(l.scale));
  assert.ok(l.width * l.height <= PNG_MAX_PIXELS);
  assert.ok(l.width <= PNG_MAX_SIDE && l.height <= PNG_MAX_SIDE);
});

test('a tall portrait image is reduced below 1× if needed to respect the side limit', () => {
  // 1:8 portrait at 200 columns → 800 rows; 1× would be 1602 cells × 8px > 8192px tall.
  const l = pngLayout({ ...base, cols: 200, rows: 800, scale: 1 });
  assert.equal(l.ok, true);
  assert.equal(l.reduced, true);
  assert.ok(l.scale < 1, String(l.scale));
  assert.ok(l.height <= PNG_MAX_SIDE && l.width * l.height <= PNG_MAX_PIXELS);
  assert.equal(l.cellH, 2 * l.cellW);
});

test('300 and 400 columns export at 1×, 2× and 3×, reduced when over the limits', () => {
  for (const cols of [300, 400]) {
    const rows = Math.round(cols * 0.375); // a 4:3 landscape image
    for (const scale of [1, 2, 3]) {
      const l = pngLayout({ ...base, cols, rows, scale });
      assert.equal(l.ok, true, `${cols} cols ${scale}×`);
      assert.ok(l.width <= PNG_MAX_SIDE && l.height <= PNG_MAX_SIDE && l.width * l.height <= PNG_MAX_PIXELS);
      if (scale === 1) assert.equal(l.reduced, false, `${cols} cols 1× fits`);
      if (scale === 3) assert.equal(l.reduced, true, `${cols} cols 3× is too big`);
    }
  }
});

test('custom limits are honoured', () => {
  const l = pngLayout({ ...base, maxSide: 1000, maxPixels: 1e9 });
  assert.ok(l.width <= 1000 && l.height <= 1000);
  assert.equal(l.reduced, true);
});

test('reports failure when even 1-pixel cells cannot fit', () => {
  const l = pngLayout({ ...base, cols: 200, rows: 5000, scale: 1 });
  assert.equal(l.ok, false);
});
