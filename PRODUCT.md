# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primarily the author's own project: a personal tool built for fun and shown as a portfolio piece. There is no specific target audience beyond that; anyone who opens the live site should be able to use it without explanation. Future work should not invent personas or market segments.

## Product Purpose

img2txt (图片转字符画) turns a still image or a video into monospace text art that can be copied, downloaded as `.txt`, exported as a black-and-white or colour image (PNG / JPG / WebP), or recorded as a text-art video (MP4 or WebM). Success means a good-looking result in a few seconds, from any device, with the picture never leaving the browser.

## Positioning

Three things together set it apart from other online ASCII-art converters:

- **Local only.** Images are processed in the browser; nothing is uploaded and there is no backend. This is a stated promise in the UI.
- **Output that survives pasting.** Text stays column-aligned wherever it goes: custom charsets are validated (no wide/full-width chars, emoji, combining or zero-width marks), trailing spaces are kept, line endings are LF.
- **Controllable quality.** Edge-tracing mode, Floyd–Steinberg dithering, automatic contrast enhancement, and brightness / contrast / gamma / sharpen fine-tuning let the user push a result past what a one-button converter gives.

## Operating Context

Single page, used on desktop or phone. Input by click, drag-and-drop, or Ctrl+V paste. Output goes to the clipboard, a `.txt` file, an image (PNG / JPG / WebP) at 1× / 2× / 3× (scale lowered automatically when too large), or, for video input, a real-time recording of the text-art video (up to 60 s, no sound). Live at <https://hemlockcl.github.io/img2txt/>; also works by opening `index.html` directly from disk.

## Capabilities and Constraints

- Inputs: static JPG, PNG, WebP, BMP; MP4 and WebM video (MOV where the browser decodes it). HEIC gets a message asking the user to convert first. Paste handles images only.
- Width presets 60 / 100 / 150 / 200 / 300 / 400 characters plus a 20–400 slider (presets and slider stay in sync); charsets short ramp, long ramp, blocks, or custom (light to dark, at least 2 characters).
- Invert, dither, colour mode (per-cell average colour; the characters themselves are unchanged), edge mode (with threshold and outline-only), tone sliders with reset, Fit / Actual size view (Actual size zooms 100–400%); the preview is a canvas drawn on whole device pixels with the same glyphs as the exports.
- Video: plays the text-art version live (muted, looping) with play / pause / seek; export uses `<video>` + canvas `captureStream` + `MediaRecorder`, no encoder libraries.
- **Zero dependencies, no build step.** Plain HTML/CSS/JS; `core.js` is a classic script (exposed as `window.Img2txtCore`) so `file://` keeps working. Deployed from the repo root to GitHub Pages.
- **No persistence.** No localStorage or cookies; every visit starts at defaults.
- **Mobile must work.** Single column under 768px, ~44px tap targets, touch-specific upload hint.
- **Bilingual.** Every UI string exists in Chinese and English; Chinese is the default.
- Conversion core is pure and tested with `node --test "test/*.test.js"`; `test/fixtures/v1-regression.json` locks edge-off output to v1.

## Brand Commitments

Name "img2txt" with the Chinese tagline "图片转字符画". The privacy line ("图片只在你的浏览器里处理，不会上传") is a product promise, not decoration.

## Evidence on Hand

The working tool itself and its live URL. No users, testimonials, usage numbers, or press exist; future work must not fabricate any.

## Product Principles

1. The image never leaves the device. Any feature that would need a server is out of scope.
2. What you copy is what you see: output must stay aligned when pasted elsewhere.
3. Good defaults first, fine control second. Auto-enhancement gives a decent result immediately; sliders and modes are there for people who want more.
4. Open the file and it works. No install, no build, no account, no saved state.
5. Equal footing for phone and desktop, Chinese and English.
