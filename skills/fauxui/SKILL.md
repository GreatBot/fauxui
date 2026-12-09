---
name: fauxui
description: Write, check and record fauxui scenes — simplified, scripted copies of an app's UI rendered as looping videos and screenshots, optionally inside device frames (laptop, tablet, iOS-like and Android-like phones). Use when asked to make or update a product clip, a guide screenshot, a demo video or a device mockup in a project that uses fauxui (has fauxui.config.mjs or the fauxui package).
---

# fauxui scenes

fauxui renders a scene (HTML/CSS + a `render(t)` function) frame by frame in headless Chromium and encodes it with ffmpeg.
Read the project's `fauxui.config.mjs` first: it says where the stage page, scenes and outputs live, and which variants
(devices, aspects, themes, locales) get recorded. The full API is in fauxui's README.

## Loop

1. **Write or edit the scene** in the project's scenes folder. Reuse the project's stage CSS; draw only what the clip needs.
2. **Check stills before recording.** Pick the moments that matter (each click, the final state, the loop point):
   `npx fauxui record <scene> --stills 0,1.5,4.6,9.9` (add `--variant <part>` to limit devices).
   Open every PNG it prints and look at it. Check: nothing clipped or overlapping, text fits, the cursor or tap spot
   lands on its target, the device frame and status bar don't cover the app, first and last frames match.
3. **Fix and repeat** until the stills are right. Stills take seconds; a full recording takes minutes.
4. **Record**: `npx fauxui record <scene>` (all variants), then open `poster.png` and the named stills and check the
   `mark` boxes printed for each still sit on the elements they describe.
5. Report what was recorded and where, with sizes. If something could not be checked, say so.

## Rules for scenes

- Every frame is a function of `t`: no CSS transitions/animations, timers, `Date.now()` or unseeded `Math.random()`.
  State that integrates over time (smooth scroll) uses `dt`; `seek(t)` replays from 0 so it stays deterministic.
- The loop starts and ends on the same frame.
- Aim the cursor at elements, not pixels: `{ t: 4.05, at: '.chip' }`, or `{ x: '70%', y: '40%' }`. Then the same scene
  works on every device and after layout changes. Clicks are a separate list of times: `makeCursor(root, path, [1.5, 4.1])`.
- On phones and tablets the pointer is `touch` (a tap spot, no arrow). Clicks drive the auto-zoom camera when a variant
  has `zoom: 'on'`.
- Make the stage responsive when the project records phones: `html` can be a function of the kit
  (`size`, `device`, `os`, `pointer`, `theme`, `locale`) — switch to a phone layout below ~700 px, and keep content out
  of `var(--fx-safe-top)` / `var(--fx-safe-bottom)` (status bar, home indicator).
- Themes: style `:root[data-theme='dark']`. Locales: pick strings by `kit.locale`.
- Content is made up and clean: no real personal data, no third-party brands or logos, no real device brand imagery.

## Variants

In `fauxui.config.mjs`:

```js
variants: [
  { device: 'laptop', aspect: '16:10', zoom: 'on' },
  { device: 'tablet', aspect: '4:3', scale: 1.3, tilt: 'left', motion: 'float' },
  { device: 'phone-ios', aspect: '4:5' },
  { device: 'phone-android', aspect: '9:16', theme: 'dark', locale: 'ru' },
]
// or a matrix: { device: ['laptop', 'phone-ios'], theme: ['light', 'dark'], aspect: '1:1' }
```

Devices: `none`, `browser` (with `url`), `laptop`, `monitor`, `tablet` (`orientation`, `os`), `phone-ios`, `phone-android`.
`scale` enlarges the UI inside a big screen (tablets) so it stays readable in the frame. No `variants` → the bare scene.

## Preview

`npx fauxui serve` prints a link per variant; `&play` loops, `&t=3.5` freezes a frame.
