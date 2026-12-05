'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyMedia, pickRecorderFormat, imageFormat } = require('../core.js');

const is = (type, name, kind) => assert.equal(classifyMedia({ type, name }), kind, `${JSON.stringify(type)} ${name}`);

test('static image types are images', () => {
  for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/x-ms-bmp']) is(type, 'a.bin', 'image');
});

test('video types are videos', () => {
  for (const type of ['video/mp4', 'video/webm', 'video/quicktime']) is(type, 'a.bin', 'video');
});

test('HEIC is recognised by type or by extension', () => {
  for (const type of ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']) is(type, 'a.bin', 'heic');
  is('', 'IMG_0001.HEIC', 'heic');
  is('application/octet-stream', 'photo.heif', 'heic');
});

test('an empty type falls back to the video extension', () => {
  for (const name of ['clip.mp4', 'clip.WEBM', 'clip.mov', 'clip.m4v']) is('', name, 'video');
});

test('unknown or unsupported types are rejected', () => {
  is('image/gif', 'a.gif', 'unsupported');
  is('image/svg+xml', 'a.svg', 'unsupported');
  is('video/x-msvideo', 'a.avi', 'unsupported');
  is('application/pdf', 'a.pdf', 'unsupported');
  is('', 'notes.txt', 'unsupported');
  is('', 'noext', 'unsupported');
});

test('an image extension with an empty type is not trusted', () => {
  is('', 'a.png', 'unsupported');
});

/* ---------- recorder format ---------- */

const ORDER = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const supports = (...types) => (t) => types.includes(t);

test('recorder: the first supported type in priority order wins', () => {
  assert.deepEqual(pickRecorderFormat(supports(...ORDER)), { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' });
  assert.deepEqual(pickRecorderFormat(supports('video/mp4', 'video/webm')), { mimeType: 'video/mp4', ext: 'mp4' });
  assert.deepEqual(pickRecorderFormat(supports('video/webm;codecs=vp8', 'video/webm;codecs=vp9')), { mimeType: 'video/webm;codecs=vp9', ext: 'webm' });
});

test('recorder: WebM only gives WebM', () => {
  assert.deepEqual(pickRecorderFormat(supports('video/webm')), { mimeType: 'video/webm', ext: 'webm' });
});

test('recorder: nothing supported gives null', () => {
  assert.equal(pickRecorderFormat(() => false), null);
});

test('recorder: a throwing support check counts as unsupported', () => {
  assert.equal(pickRecorderFormat(() => { throw new Error('nope'); }), null);
});

/* ---------- image export format ---------- */

test('image formats: mime type, extension and quality', () => {
  assert.deepEqual(imageFormat('png'), { mime: 'image/png', ext: 'png', quality: undefined });
  assert.deepEqual(imageFormat('jpg'), { mime: 'image/jpeg', ext: 'jpg', quality: 0.92 });
  assert.deepEqual(imageFormat('webp'), { mime: 'image/webp', ext: 'webp', quality: 0.92 });
});

test('image formats: unknown keys fall back to PNG', () => {
  assert.equal(imageFormat('gif').mime, 'image/png');
});
