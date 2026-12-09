'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { framePlan, videoLayout, pngLayout, VIDEO_MAX_SECONDS, VIDEO_MAX_SIDE } = require('../core.js');

/* ---------- frame plan ---------- */

test('limits: 60 seconds and 1920 pixels', () => {
  assert.equal(VIDEO_MAX_SECONDS, 60);
  assert.equal(VIDEO_MAX_SIDE, 1920);
});

test('a short video is exported in full', () => {
  const p = framePlan({ duration: 5, fps: 24 });
  assert.equal(p.ok, true);
  assert.equal(p.duration, 5);
  assert.equal(p.truncated, false);
  assert.equal(p.frames, 120);
});

test('a long video is cut to the limit and marked', () => {
  const p = framePlan({ duration: 95.5, fps: 30 });
  assert.equal(p.ok, true);
  assert.equal(p.duration, 60);
  assert.equal(p.truncated, true);
  assert.equal(p.frames, 1800);
});

test('a custom limit is honoured', () => {
  const p = framePlan({ duration: 10, fps: 12, maxDuration: 4 });
  assert.equal(p.duration, 4);
  assert.equal(p.truncated, true);
  assert.equal(p.frames, 48);
});

test('frame count follows fps and duration, rounding a partial frame up', () => {
  assert.equal(framePlan({ duration: 2, fps: 12 }).frames, 24);
  assert.equal(framePlan({ duration: 2.01, fps: 12 }).frames, 25);
  assert.equal(framePlan({ duration: 0.01, fps: 24 }).frames, 1);
});

test('frame times start at 0, increase, and stay inside the exported duration', () => {
  for (const [duration, fps] of [[3.3, 24], [61, 30], [1, 12]]) {
    const p = framePlan({ duration, fps });
    assert.equal(p.times.length, p.frames);
    assert.equal(p.times[0], 0);
    for (let i = 1; i < p.times.length; i++) assert.ok(p.times[i] > p.times[i - 1]);
    assert.ok(p.times[p.times.length - 1] < p.duration);
    assert.ok(Math.abs(p.times[1] - 1 / fps) < 1e-9);
  }
});

test('zero, negative or non-finite durations cannot be exported', () => {
  for (const duration of [0, -1, NaN, Infinity, undefined]) {
    assert.equal(framePlan({ duration, fps: 24 }).ok, false, String(duration));
  }
});

/* ---------- video canvas ---------- */

const base = { cols: 100, rows: 40, invert: false, scale: 2, charRatio: 0.6, baseFontSize: 14 };

test('width and height are even', () => {
  for (const cols of [60, 61, 99, 100, 150, 200]) {
    for (const charRatio of [0.55, 0.6, 0.61]) {
      const l = videoLayout({ ...base, cols, charRatio });
      assert.equal(l.ok, true);
      assert.equal(l.width % 2, 0, `width ${l.width} for ${cols} cols`);
      assert.equal(l.height % 2, 0, `height ${l.height}`);
    }
  }
});

test('the longest side is at most 1920', () => {
  for (const [cols, rows] of [[200, 100], [200, 400], [60, 200], [150, 30]]) {
    const l = videoLayout({ ...base, cols, rows, scale: 3 });
    assert.ok(l.width <= 1920 && l.height <= 1920, `${l.width}×${l.height}`);
  }
});

test('200 columns shrinks to whole-pixel cells', () => {
  const l = videoLayout({ ...base, cols: 200, rows: 90 });
  assert.equal(l.ok, true);
  assert.equal(l.reduced, true);
  assert.ok(Number.isInteger(l.cellW) && Number.isInteger(l.cellH));
  assert.equal(l.cellH, 2 * l.cellW);
});

test('even padding is added to the margin, never by stretching cells', () => {
  const l = videoLayout({ ...base, cols: 61, rows: 20, scale: 1, charRatio: 0.55 });
  const p = pngLayout({ ...base, cols: 61, rows: 20, scale: 1, charRatio: 0.55, maxSide: 1920 });
  assert.equal(l.cellW, p.cellW);
  assert.ok(l.width - p.width === 0 || l.width - p.width === 1);
  assert.ok(l.height - p.height === 0 || l.height - p.height === 1);
});

test('otherwise it matches the PNG layout (colours, margins, font size)', () => {
  const l = videoLayout({ ...base, invert: true });
  const p = pngLayout({ ...base, invert: true });
  for (const k of ['cellW', 'cellH', 'padding', 'fontSize', 'background', 'foreground', 'scale']) assert.equal(l[k], p[k], k);
});

test('300 and 400 columns: even sides, longest side at most 1920, whole-pixel 2:1 cells', () => {
  for (const cols of [300, 400]) {
    for (const rows of [Math.round(cols * 0.28), Math.round(cols * 0.5), cols]) {
      const l = videoLayout({ ...base, cols, rows });
      assert.equal(l.ok, true, `${cols}×${rows}`);
      assert.equal(l.reduced, true);
      assert.equal(l.width % 2, 0);
      assert.equal(l.height % 2, 0);
      assert.ok(l.width <= 1920 && l.height <= 1920, `${l.width}×${l.height}`);
      assert.ok(Number.isInteger(l.cellW) && l.cellW >= 1);
      assert.equal(l.cellH, 2 * l.cellW);
    }
  }
});

test('reports failure when even 1-pixel cells cannot fit', () => {
  assert.equal(videoLayout({ ...base, cols: 200, rows: 1200 }).ok, false);
});
