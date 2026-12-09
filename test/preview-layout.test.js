'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { previewLayout, PNG_MAX_SIDE, PNG_MAX_PIXELS } = require('../core.js');

const fit = { cols: 100, rows: 40, availWidth: 800, availHeight: 600, dpr: 1, charRatio: 0.6, view: 'fit', zoom: 1, baseFontSize: 12 };

test('fit: cells are whole device pixels, 2:1, and the canvas stays inside the available area', () => {
  const l = previewLayout(fit);
  // min(800 / 100, 600 / 80) = 7.5 → 7
  assert.equal(l.cellW, 7);
  assert.equal(l.cellH, 14);
  assert.equal(l.canvasWidth, 700);
  assert.equal(l.canvasHeight, 560);
  assert.ok(l.canvasWidth <= 800 && l.canvasHeight <= 600);
  assert.equal(l.ok, true);
  assert.equal(l.reduced, false);
});

test('css size times dpr equals the canvas size (1:1, never scaled up) at dpr 1, 1.5, 2 and 3', () => {
  for (const dpr of [1, 1.5, 2, 3]) {
    const l = previewLayout({ ...fit, dpr });
    assert.equal(l.cssWidth * dpr, l.canvasWidth, `dpr ${dpr}`);
    assert.equal(l.cssHeight * dpr, l.canvasHeight, `dpr ${dpr}`);
    assert.ok(Number.isInteger(l.cellW) && l.cellH === 2 * l.cellW);
    assert.ok(l.canvasWidth <= 800 * dpr && l.canvasHeight <= 600 * dpr);
  }
});

test('fit: 400 columns on a 375px phone at dpr 3 still gets cells of at least one device pixel', () => {
  const l = previewLayout({ ...fit, cols: 400, rows: 200, availWidth: 375, availHeight: 500, dpr: 3 });
  assert.equal(l.cellW, 2); // min(1125 / 400, 1500 / 400) = 2.8 → 2
  assert.equal(l.ok, true);
  const tiny = previewLayout({ ...fit, cols: 400, rows: 200, availWidth: 50, availHeight: 50, dpr: 1 });
  assert.equal(tiny.cellW, 1);
  assert.equal(tiny.ok, true);
});

test('fit ignores zoom', () => {
  assert.deepEqual(previewLayout({ ...fit, zoom: 4 }), previewLayout({ ...fit, zoom: 1 }));
});

test('fit reports a font size in device pixels matching the cell and the character ratio', () => {
  const l = previewLayout(fit);
  assert.equal(l.fontSize, 7 / 0.6);
  assert.equal(l.zoom, 1);
});

const actual = { ...fit, view: 'actual' };

test('actual: cells follow the base font size and grow in proportion to the zoom level', () => {
  // 0.6 · 12 · zoom · dpr, rounded
  const expected = { 1: 7, 2: 14, 3: 22, 4: 29 };
  for (const zoom of [1, 2, 3, 4]) {
    const l = previewLayout({ ...actual, zoom });
    assert.equal(l.cellW, expected[zoom], `zoom ${zoom}`);
    assert.equal(l.cellH, 2 * expected[zoom]);
    assert.equal(l.canvasWidth, 100 * expected[zoom]);
    assert.equal(l.zoom, zoom);
    assert.equal(l.reduced, false);
    assert.equal(l.shrunk, false);
    assert.equal(l.ok, true);
  }
});

test('actual: device pixel ratio multiplies the cell, keeping the css size 1:1', () => {
  const l = previewLayout({ ...actual, zoom: 2, dpr: 2 });
  assert.equal(l.cellW, 29); // round(0.6 · 12 · 2 · 2 = 28.8)
  assert.equal(l.cssWidth * 2, l.canvasWidth);
});

test('actual: is not limited by the available area (the output scrolls)', () => {
  const l = previewLayout({ ...actual, zoom: 4, availWidth: 100, availHeight: 100 });
  assert.equal(l.cellW, 29);
  assert.ok(l.canvasWidth > 100);
});

const within = (l, maxSide = PNG_MAX_SIDE, maxPixels = PNG_MAX_PIXELS) =>
  l.canvasWidth <= maxSide && l.canvasHeight <= maxSide && l.canvasWidth * l.canvasHeight <= maxPixels;

test('actual: a zoom level that exceeds the canvas limits drops to the largest level that fits', () => {
  // 100 × 50 at dpr 2: zoom 4 → 58 px cells, zoom 3 → 43, zoom 2 → 29; the pixel cap allows 40
  const l = previewLayout({ ...actual, rows: 50, dpr: 2, zoom: 4 });
  assert.equal(l.zoom, 2);
  assert.equal(l.cellW, 29);
  assert.equal(l.reduced, true);
  assert.equal(l.shrunk, false); // still at a zoom step, which the note can name
  assert.equal(l.ok, true);
  assert.ok(within(l));
});

test('actual: when even zoom 1 is too big the cell shrinks to the largest whole size that fits', () => {
  // 400 × 200 at dpr 2: zoom 1 wants 14 px cells; the pixel cap allows 10
  const l = previewLayout({ ...actual, cols: 400, rows: 200, dpr: 2, zoom: 4 });
  assert.equal(l.zoom, 1);
  assert.equal(l.cellW, 10);
  assert.equal(l.reduced, true);
  assert.equal(l.shrunk, true); // smaller than 100%: no zoom step left to name
  assert.equal(l.ok, true);
  assert.ok(within(l));
});

test('custom limits are honoured in both views', () => {
  const a = previewLayout({ ...actual, zoom: 2, maxSide: 1000, maxPixels: 1e9 });
  assert.equal(a.zoom, 1);
  assert.equal(a.cellW, 7);
  assert.equal(a.reduced, true);
  const f = previewLayout({ ...fit, availWidth: 4000, availHeight: 4000, maxSide: 1000, maxPixels: 1e9 });
  assert.ok(within(f, 1000, 1e9));
  assert.equal(f.cellW, 10); // the area allows 40, the 1000 px side limit allows 1000 / 100 = 10
});

test('ok is false when not even one-pixel cells fit the limits', () => {
  const l = previewLayout({ ...actual, maxSide: 50, maxPixels: 1e9 });
  assert.equal(l.ok, false);
});
