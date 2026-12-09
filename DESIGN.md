---
name: img2txt
description: 图片转字符画: a quiet workbench for turning images into monospace text art
colors:
  charcoal-ink: "#1d1d1b"
  linen-paper: "#f4f3f0"
  sheet-white: "#ffffff"
  graphite: "#6b6a66"
  hairline: "#e2e0db"
  dashed-rule: "#c9c6bf"
  tray: "#faf9f7"
  tray-pressed: "#f1efeb"
  print-black: "#000000"
  focus-blue: "#3b6fd8"
  error-red: "#b42318"
typography:
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "18px"
    fontWeight: 650
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  control:
    fontFamily: "system-ui, -apple-system, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  caption:
    fontFamily: "system-ui, -apple-system, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  mono:
    fontFamily: "Cascadia Mono, Consolas, SF Mono, Menlo, DejaVu Sans Mono, Courier New, monospace"
    fontSize: "12px"
    letterSpacing: "0"
rounded:
  md: "8px"
  lg: "10px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "7px 14px"
  button-primary:
    backgroundColor: "{colors.charcoal-ink}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  button-ghost:
    textColor: "{colors.charcoal-ink}"
    rounded: "{rounded.md}"
    padding: "7px 14px"
  button-small:
    typography: "{typography.caption}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
  segmented-option:
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.control}"
    padding: "7px 4px"
  segmented-option-selected:
    backgroundColor: "{colors.charcoal-ink}"
    textColor: "{colors.sheet-white}"
  text-input:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "7px 10px"
  panel:
    backgroundColor: "{colors.sheet-white}"
    rounded: "{rounded.lg}"
    padding: "16px"
  dropzone:
    backgroundColor: "{colors.tray}"
    rounded: "{rounded.lg}"
    height: "180px"
  dropzone-hover:
    backgroundColor: "{colors.tray-pressed}"
  stage:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.print-black}"
    padding: "16px"
---

# Design System: img2txt

## Overview

**Creative North Star: "The Darkroom Bench"**

The page is a developing bench. On the left are the chemistry and the dials: upload tray, width, charset, tone sliders. On the right, under a plain white safelight, the print comes up. The tools are quiet and precise so the print can carry the page. Everything in the chrome is charcoal on linen, hairline-ruled, with no colour of its own. The only pure black is the text art itself.

Density is a tool panel's density: 12–14px controls, tight 8px stacks inside a group, 18px between groups, one 320px column of controls beside a flexible stage. The surface is flat. Depth comes from paper tone (linen page, white sheets) and 1px rules, never from shadow.

Controls lean toward a tactile feel going forward: the structure stays (thin rules, small radii, charcoal fill only on the chosen option), but press and hover feedback may become more physical than today's border-darkening and opacity dips.

**Key Characteristics:**
- Warm achromatic palette: charcoal ink on linen paper, no hue in the chrome
- Two-sheet layout: controls sheet and print sheet on a linen bench
- Flat surfaces; hairline borders do all the separation
- Monospace reserved for the art and for character samples
- Selected state is a solid charcoal fill; everything else is outline

## Colors

A warm, near-monochrome bench where the only colour is functional (focus and error).

### Primary
- **Charcoal Ink** (`charcoal-ink`): Brand ink and the one strong mark. Body text, the primary Convert button, the selected segment, checkbox and slider accents, hover borders. The `▓▒░` logo is set in it.

### Neutral
- **Linen Paper** (`linen-paper`): The bench, the page background behind both sheets.
- **Sheet White** (`sheet-white`): Panels, top bar, buttons, inputs, and the text on charcoal fills.
- **Graphite** (`graphite`): Secondary text: group labels, hints, file meta, slider values, placeholder, privacy line, tagline.
- **Hairline** (`hairline`): All 1px borders and dividers: panels, buttons, segments, toolbar rule.
- **Dashed Rule** (`dashed-rule`): The upload tray's dashed 1.5px outline, a step darker than hairline so the target reads.
- **Tray** (`tray`) / **Tray Pressed** (`tray-pressed`): Upload tray at rest and on hover/drag-over.
- **Print Black** (`print-black`): Text-art glyphs on the stage, and nowhere else. With Invert on in colour mode it is also the stage field behind the coloured glyphs.

### Functional
- **Focus Blue** (`focus-blue`): 2px focus outlines only. The single cool hue in the system.
- **Error Red** (`error-red`): Error messages and invalid-input borders.

### Named Rules
**The Safelight Rule.** The chrome has no hue. Blue appears only as a focus ring and red only as an error; neither is ever decoration.

**The One Black Rule.** Pure black (`print-black`) belongs to the art on the stage. Chrome text and fills use Charcoal Ink, so the print always sits a shade deeper than the tools.

## Typography

**UI Font:** system-ui stack (Segoe UI, PingFang SC, Microsoft YaHei fallbacks)
**Mono Font:** Cascadia Mono, Consolas, SF Mono, Menlo, DejaVu Sans Mono, Courier New

**Character:** The platform's own sans for the tools, so Chinese and Latin both render natively; a programmer's mono for the art, each glyph drawn into its own whole-pixel cell so columns hold.

### Hierarchy
- **Title** (650, 18px): The `img2txt` wordmark only. The tagline beside it is body size in Graphite.
- **Label** (600, 13px, Graphite): Group headings such as 宽度 and 字符集.
- **Body** (400, 14px): Checkbox labels, inputs, placeholder text.
- **Control** (400, 13px): Buttons, segments, slider labels, toolbar text, dimensions.
- **Caption** (400, 12px, Graphite): Hints under controls, file meta, PNG notes. Format list at 11px with 0.04em tracking.
- **Mono** (12px for charset samples; on the stage the glyph size follows the cell: the largest whole-pixel cell in Fit, 12px × zoom in Actual size): The art and character previews.

### Named Rules
**The Mono Is Material Rule.** Monospace is for glyphs that are the product (the art, charset previews, the custom-ramp input, the logo). Labels and UI copy never switch to mono for flavour.

**The Tabular Values Rule.** Any changing number (slider outputs, grid dimensions) uses tabular figures so it doesn't jitter while dragging.

## Layout

Desktop: a full-height column with a top bar, then a two-column grid (`320px` controls, flexible stage) with 16px gap and 16px outer padding on the linen. The controls sheet scrolls on its own; the stage centres the print and either fits it to the window or, in Actual size, scrolls both ways.

Inside the controls sheet: 16px padding, 18px between groups, 8px within a group, hints pulled 2px up under their control. The output sheet has a wrapping toolbar (10px × 14px padding, ruled below) with view toggle and actions pushed right.

At `max-width: 768px` it becomes one column: top bar wraps with the privacy line on its own row, controls stack above the print, the print sheet gets at least 70svh, padding drops to 10px. Tap targets grow to about 44px (buttons, selects, segments, checkbox rows), text inputs go to 16px to stop iOS zoom, toolbar buttons stretch to share the row. `pointer: coarse` swaps the paste/drag hint for a tap hint.

## Elevation & Depth

Flat. No shadows anywhere. Depth is two paper tones (linen bench, white sheets) plus 1px hairline borders. The one overlay, the drag-to-drop veil, is a 55% Charcoal Ink scrim with white 22px/600 text, not a raised surface.

### Named Rules
**The Paper Not Plastic Rule.** Separate things with tone and a hairline, not shadow. A new surface that seems to need a shadow should instead become a white sheet on linen or get a rule.

## Shapes

Small, consistent radii: 10px for the large sheets and the upload tray, 8px for every control (buttons, segments, inputs, select). Borders are 1px solid hairline; the upload tray alone is 1.5px dashed. Segmented controls are one bordered pill split by internal 1px rules, with corners clipped by the container.

## Components

### Buttons
Quiet outlined tools; only the main action is filled.
- **Shape:** gently rounded (8px).
- **Default:** white with hairline border, charcoal text, 13px, 7px × 14px.
- **Primary (Convert):** solid charcoal, white 600 text, 10px × 14px, full width in the controls sheet.
- **Ghost:** transparent background, same border (language toggle, Reset).
- **Small:** 12px text, 4px × 10px.
- **Hover / Focus:** default buttons darken their border to charcoal; primary dips to 0.88 opacity. Focus is a 2px Focus Blue outline offset 2px. Disabled is 0.45 opacity with a not-allowed cursor.

### Segmented control
The signature selector for width, charset and view.
- **Style:** one hairline-bordered 8px pill, options divided by 1px rules, 13px centred labels.
- **Selected:** solid Charcoal Ink fill with white text, the same move as the primary button.
- **Focus:** 2px Focus Blue outline inset by 2px on the option.

### Inputs / Fields
- **Text input:** white, hairline border, 8px radius, 14px, 7px × 10px; mono variant for the custom ramp.
- **Select:** matches buttons (13px, 8px radius, hairline).
- **Checkbox / range:** native controls tinted with Charcoal Ink via `accent-color`.
- **Focus:** 2px Focus Blue outline. **Error:** border turns Error Red; the message sits below in 13px Error Red.
- **Disabled group:** dependent controls (edge threshold, outline-only) dim to 0.45 opacity together while their parent toggle is off.

### Upload tray
- **Style:** 180px (150px on mobile) Tray-coloured well, 1.5px dashed rule, 10px radius, centred hint stack (15px bold title, 13px instruction, 11px tracked format list).
- **Hover / drag-over:** border goes Charcoal Ink and fill goes Tray Pressed over 0.15s. Once loaded it shows the image, or the muted looping source video, contained inside the well. During a video export it dims to 60% and stops accepting files.

### Print stage
- White field (Print Black when Invert is on), 16px padding. The art is a canvas drawn cell by cell from a glyph atlas, one canvas pixel per device pixel, never scaled by CSS. Fit mode centres it; Actual size scrolls and zooms 100 / 200 / 300 / 400% from a segmented control beside the view toggle (disabled in Fit). Empty state is a single centred Graphite sentence.
- In colour mode each glyph takes the average colour of its source cell (nudged away from the background so it stays visible), on white, or on a Print Black field when Invert is on. The colours come from the picture; the chrome stays monochrome.

### Video bar
- Shown only for a video source, ruled below the toolbar, 8px × 14px. Left: play/pause button, a flexible Charcoal Ink seek slider, tabular Caption time. Right: export button with frame-rate select and a Caption line naming the output format.
- While exporting, the controls row is replaced by a thin Charcoal Ink progress bar, Caption progress text, a cancel button and the foreground/truncation hints. All option controls are disabled meanwhile.
- Mobile: transport and export each take a full row; seek slider is 44px tall.

### Top bar
- White strip ruled below, 12px × 20px. Left: `▓▒░` mono logo, wordmark, Graphite tagline on a shared baseline. Right: Graphite privacy line and the ghost language toggle.

## Do's and Don'ts

### Do:
- **Do** keep chrome in Charcoal Ink, Graphite and Hairline on Linen Paper and Sheet White; use Focus Blue and Error Red only for focus and errors.
- **Do** mark the chosen option with a solid charcoal fill, as the segmented control and primary button do.
- **Do** separate regions with a white sheet or a 1px hairline rule.
- **Do** keep 8px radius on controls and 10px on sheets.
- **Do** draw the art one glyph per whole-pixel cell (from the glyph atlas, never as text lines), so columns hold at any zoom.
- **Do** keep mobile tap targets around 44px and text inputs at 16px or larger.
- **Do** dim dependent controls as a group (0.45 opacity) while their parent toggle is off.

### Don't:
- **Don't** add shadows, gradients or glows to surfaces.
- **Don't** introduce a brand hue; the art is the only image. It is black on white, or in colour mode carries the source picture's own colours.
- **Don't** use pure black for UI text or fills.
- **Don't** set labels, headings or buttons in monospace.
- **Don't** add a second filled button next to the primary action.
