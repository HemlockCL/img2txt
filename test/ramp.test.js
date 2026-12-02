'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRamp } = require('../core.js');

const ok = (s) => assert.deepEqual(validateRamp(s), { ok: true, ramp: s }, JSON.stringify(s));
const bad = (s, reason) => assert.deepEqual(validateRamp(s), { ok: false, reason }, JSON.stringify(s));

test('accepts ordinary ASCII ramps as typed, without sorting', () => {
  ok(' .oO@');
  ok('@Oo. ');
  ok('ab');
});

test('accepts repeated characters', () => {
  ok('  ..##');
});

test('accepts block characters and other East Asian Ambiguous symbols', () => {
  ok(' ░▒▓█');
  ok(' ·•○●');
  ok(' ▀▄█');
});

test('rejects fewer than 2 characters, counting code points', () => {
  bad('', 'errRampShort');
  bad('a', 'errRampShort');
  bad(' ', 'errRampShort');
});

test('rejects CJK and full-width characters', () => {
  bad(' 中', 'errRampWide');
  bad('中', 'errRampWide');
  bad(' .ＡＢ', 'errRampWide');
  bad(' ，。', 'errRampWide');
  bad(' 　#', 'errRampWide'); // U+3000 ideographic space
  bad(' 가', 'errRampWide');
  bad(' あ', 'errRampWide');
});

test('rejects emoji', () => {
  bad(' 😀', 'errRampWide');
  bad(' .⭐', 'errRampWide');
  bad(' 🇨🇳', 'errRampWide');
});

test('rejects broken text (lone surrogates)', () => {
  bad(' \uD83D#', 'errRampInvisible');
});

test('rejects combining marks, zero-width and control characters', () => {
  bad(' é', 'errRampInvisible');
  bad(' a​b', 'errRampInvisible');
  bad(' a‍b', 'errRampInvisible');
  bad(' a﻿b', 'errRampInvisible');
  bad(' \ta', 'errRampInvisible');
  bad(' a\nb', 'errRampInvisible');
  bad(' #️', 'errRampInvisible');
});
