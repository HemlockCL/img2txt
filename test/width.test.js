'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeWidth, WIDTH_MIN, WIDTH_MAX, WIDTH_PRESETS } = require('../core.js');

test('width range is 20 to 400 with presets 60 / 100 / 150 / 200 / 300 / 400', () => {
  assert.equal(WIDTH_MIN, 20);
  assert.equal(WIDTH_MAX, 400);
  assert.deepEqual(WIDTH_PRESETS, [60, 100, 150, 200, 300, 400]);
});

test('the range ends are returned unchanged', () => {
  assert.equal(normalizeWidth(20), 20);
  assert.equal(normalizeWidth(400), 400);
});

test('values below the range become 20, values above become 400', () => {
  for (const v of [19, 0, -5]) assert.equal(normalizeWidth(v), 20, String(v));
  for (const v of [401, 10000]) assert.equal(normalizeWidth(v), 400, String(v));
});

test('numeric strings and fractions become integers in range', () => {
  assert.equal(normalizeWidth('150'), 150);
  const w = normalizeWidth(123.6);
  assert.ok(Number.isInteger(w) && w >= 20 && w <= 400, String(w));
});

test('non-numbers fall back to the default width of 100', () => {
  for (const v of [NaN, undefined, 'abc', null, '', {}]) assert.equal(normalizeWidth(v), 100, String(v));
});

test('every preset is in range and unchanged by normalizing', () => {
  for (const p of WIDTH_PRESETS) {
    assert.ok(p >= WIDTH_MIN && p <= WIDTH_MAX, String(p));
    assert.equal(normalizeWidth(p), p);
  }
});
