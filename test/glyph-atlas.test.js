'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { atlasChars } = require('../core.js');

test('atlasChars lists each drawn character once, in first-seen order', () => {
  assert.equal(atlasChars(['@%.', '.%@', '#']), '@%.#');
});

test('atlasChars skips spaces and block characters (they are drawn as rectangles)', () => {
  assert.equal(atlasChars(['  █▓▒░', '▀▄▌▐ x', ' x  ']), 'x');
  assert.equal(atlasChars(['   ', '']), '');
});

test('atlasChars handles astral characters as single glyphs', () => {
  assert.equal(atlasChars(['😀a😀']), '😀a');
});

const { blockRect } = require('../core.js');

test('blockRect gives whole-pixel rectangles relative to the cell, with the block opacity', () => {
  assert.deepEqual(blockRect('█', 8, 16), { x: 0, y: 0, w: 8, h: 16, alpha: 1 });
  assert.deepEqual(blockRect('▒', 8, 16), { x: 0, y: 0, w: 8, h: 16, alpha: 0.5 });
  assert.deepEqual(blockRect('▄', 8, 16), { x: 0, y: 8, w: 8, h: 8, alpha: 1 });
});

test('blockRect halves of an odd-width cell tile the cell exactly, without gaps or overlap', () => {
  const left = blockRect('▌', 7, 14), right = blockRect('▐', 7, 14);
  assert.equal(left.x, 0);
  assert.equal(left.x + left.w, right.x);
  assert.equal(right.x + right.w, 7);
  for (const r of [left, right]) for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isInteger(r[k]));
});

test('blockRect returns null for characters that are not blocks', () => {
  assert.equal(blockRect('@', 8, 16), null);
  assert.equal(blockRect(' ', 8, 16), null);
});
