# fauxui

Record **simplified, scripted copies of your app's UI** as looping videos and screenshots, frame by frame.

fauxui doesn't screen-record your real app. You rebuild just the part of the interface you want to show in plain HTML and CSS: a few buttons, a list, a dialog, filled with clean, made-up content. Then you script what happens over time: the cursor moves, clicks, text gets typed, menus open. fauxui renders the scene in headless Chromium one frame at a time and encodes the frames with ffmpeg. The output is:

- `clip.webm`: a silent, looping VP9 video (1600×1000 by default) for landing pages and docs
- `clip-mobile.webm`: the same clip at 800 px wide, so phones don't download the big one
- `clip.mp4`: optional H.264, for old Safari or video editors
- `poster.png`: the poster frame
- `<shot>.png` + `shots.json`: still frames for step-by-step guides, each with a highlight box computed from the DOM (in % of the frame), ready for the page to draw on top

The same scene can be recorded **inside device frames**: a laptop, a monitor, a browser window, a tablet, an iOS-like or Android-like phone. The frames are drawn in CSS, without any brand, and are baked into the video, with an optional 3D tilt, a slow float and a camera that zooms to the clicks. One scene → many variants: devices × aspect ratios × themes × locales.

Every frame is a function of time, so recordings are reproducible. The same scene always gives the same video, and you can jump to any moment to tweak it.

## Why not just record the screen?

- **Simple on purpose.** You show only what matters. You don't need real accounts, real data, or to blur anything.
- **Crisp.** Text is rendered at 2× and nothing gets compressed twice.
- **Easy to update.** When the UI changes, edit some HTML and re-record in seconds.
- **Scriptable.** Scenes are small JS modules that coding agents like Claude Code can write and check frame by frame.

## Quick start

Needs Node 20+ and ffmpeg. fauxui uses `$FFMPEG` if it is set, then `ffmpeg` on PATH, then the build Playwright downloads with `npx playwright install ffmpeg`. That build has VP9 but no H.264.

```sh
npm i -D github:greatbot/fauxui
npx playwright install chromium-headless-shell
```

Try the bundled example, a made-up to-do app:

```sh
git clone https://github.com/greatbot/fauxui && cd fauxui
npm install && npx playwright install chromium-headless-shell
npm run example          # → examples/tasks/out/add-task/<variant>/  (laptop, tablet, iOS and Android phones)
npm run example:serve    # → preview links for every variant
```

## A project

```
my-site/
  fauxui.config.mjs
  stage/
    stage.html       loads your CSS and boots the runtime
    app.css          the simplified UI
    scenes/
      add-task.js
```

`stage.html`:

```html
<link rel="stylesheet" href="app.css" />
<div id="stage"></div>
<script type="module">
  import { boot } from '/@fauxui/engine.js';
  boot({ scenes: './scenes/' });
</script>
```

`fauxui.config.mjs` (every field is optional):

```js
export default {
  root: 'stage',                 // served as /
  stage: 'stage.html',           // relative to root
  output: {                      // {scene} → scene name or --name
    video: 'public/media/{scene}',
    images: 'src/assets/{scene}',
  },
  dpr: 2,                        // 800×500 CSS px → 1600×1000
  fps: 30,
  formats: ['webm'],             // add 'mp4' if your ffmpeg has libx264
  mobile: 800,                   // width of clip-mobile.webm; false to skip
  crf: 32,                       // VP9 quality
  variants: [                    // optional: devices, aspects, themes, locales (see below)
    { device: 'laptop', aspect: '16:10', zoom: 'on' },
    { device: 'phone-ios', aspect: '4:5' },
  ],
};
```

## A scene

```js
export default {
  duration: 10,
  size: { w: 800, h: 500 },
  dpr: 2,                                  // optional: overrides the config for this scene
  poster: 6.8,
  shots: [{ name: 'menu', t: 4.6, mark: ['.menu', '.chip'] }],
  // A string, or a function of the kit: switch to a phone layout on narrow screens.
  html: ({ size }) => `<div class="app ${size.w < 700 ? 'is-phone' : ''}">…</div>`,

  setup(root, kit) {
    this.menu = root.querySelector('.menu');
    this.input = root.querySelector('.input');
    this.cursor = kit.makeCursor(root, [
      { t: 0, x: '75%', y: '80%' },             // % of the screen…
      { t: 1.4, at: '.btn.new' },                // …or the centre of an element, as laid out at that time
    ], [1.5]);                                   // click at 1.5 s
  },

  render(t, dt, { prog, typeText }) {
    const open = prog(t, 4.15, 4.35);            // 0…1, eased
    this.menu.style.opacity = String(open);
    typeText(this.input, 'Send the report', prog(t, 1.9, 3.6, (x) => x));
    this.cursor(t);
  },
};
```

**Rules**
- Derive everything from `t`. No CSS transitions or animations, no timers, no `Date.now()`, no unseeded `Math.random()`.
- Start and end the clip on the same frame so the loop is seamless.
- Aim the cursor at elements (`at: '.selector'`) rather than pixels, so the same path works on every device.
- For pixel-identical output across machines, bundle your fonts instead of using system fonts.

The kit (`import { … } from '/@fauxui/engine.js'`, also passed to `setup`/`render`):

| Helper | What it does |
|---|---|
| `prog(t, a, b, ease?)` | eased 0…1 progress through [a, b] |
| `between(t, a, b)` | t in [a, b) |
| `clamp`, `lerp`, `easeInOut`, `easeOut` | basics |
| `makeCursor(root, path, clicks)` | fake cursor with click ripple, or a tap spot on touch devices; returns `render(t)`. Waypoints: `{t, x, y}` in px or `'%'`, or `{t, at: '.sel', dx, dy}`. Colors: `--fx-cursor-fill`, `--fx-cursor-stroke`, `--fx-ripple`, `--fx-touch` |
| `typeText(el, text, p)` | typing with a caret |
| `tokenize(el)` + `reveal(tokens, p)` | word-by-word reveal of rich text (e.g. a chat answer) |
| `pressScale(t, c)` | a button's "press" at click time c |
| `centerOf(root, sel)` | element center |
| `size`, `device`, `os`, `pointer`, `theme`, `locale`, `params` | where the scene is shown: screen size in CSS px, device name, `ios`/`android`, `mouse`/`touch`, and the page query |

The stage also gets `data-theme` on `<html>` and the CSS variables `--fx-safe-top` / `--fx-safe-bottom`: the status bar and home indicator areas of a phone screen.

## Devices and variants

A variant says how a scene is shown. Without `variants` in the config you get the bare scene at its own `size`. With them, every variant goes to its own folder (`out/add-task/phone-ios-4x5/…`).

| Option | Values |
|---|---|
| `device` | `none`, `browser`, `laptop`, `monitor`, `tablet`, `phone-ios`, `phone-android` |
| `aspect` | canvas aspect: `16:10`, `16:9`, `4:3`, `1:1`, `4:5`, `9:16`… (default per device) |
| `theme`, `locale` | passed to the scene |
| `tilt` | `left`, `right` or `"<rotateX>,<rotateY>"` in degrees |
| `motion` | `float`: a slow sway over the loop |
| `zoom` | `on` or a scale such as `1.6`: the camera zooms to the clicks and pans between them |
| `scale` | UI zoom inside the screen, e.g. `1.3` on a tablet so the UI stays readable in the frame |
| `background`, `padding`, `width` | any CSS background; space around the device (0…0.3); output width in px |
| `orientation`, `os` | tablet: `landscape`/`portrait`, `ios`/`android` |
| `url`, `color` | browser address bar text; device body color |
| `name` | output folder name instead of the generated one |

Phones and tablets give the app a fixed screen (393×852 for the iOS-like phone, 412×915 for the Android-like one, 1180×820 for the tablet) and a touch pointer. Laptop, monitor and browser take the scene's own `size`. The output keeps the app at about 2× pixels, between 1080 and 2560 px wide.

```js
// exactly these
variants: [
  { device: 'laptop', aspect: '16:10', zoom: 'on' },
  { device: 'tablet', aspect: '4:3', scale: 1.3, tilt: 'left', motion: 'float' },
  { device: 'phone-ios', aspect: '4:5', zoom: 'on' },
  { device: 'phone-android', aspect: '9:16', theme: 'dark', locale: 'ru' },
]
// a matrix: 4 variants
variants: { device: ['laptop', 'phone-ios'], theme: ['light', 'dark'], aspect: '1:1' }
// a matrix plus extras
variants: { matrix: { device: ['phone-ios', 'phone-android'] }, plus: [{ device: 'browser', url: 'tasks.app' }] }
```

Stills and the poster are taken with the camera at rest. The `shots.json` marks are in % of the final frame, device and tilt included.

## Commands

```sh
npx fauxui record <scene>            # video, poster, stills
npx fauxui record <scene> --shots    # stills only
npx fauxui record <scene> --clip     # video and poster only
npx fauxui record "pricing?plan=pro" --name pricing-pro   # query goes to the page (kit.params)
npx fauxui record a,b,c              # several scenes
npx fauxui record <scene> --variant ios         # only variants whose name contains "ios"
npx fauxui record <scene> --stills 0,1.5,4.6    # quick review frames (still-<t>.png), nothing else
npx fauxui serve [port]              # preview links for the bare scene and every variant; &play loops, &t=3.5 freezes
```

You can also call it from code: `import { record } from 'fauxui/record'` and `import { loadConfig } from 'fauxui/config'`.

## Putting clips on a page

```html
<video muted loop playsinline preload="none" poster="poster.avif">
  <source src="clip-mobile.webm" type="video/webm" media="(max-width: 640px)" />
  <source src="clip.webm" type="video/webm" />
  <source src="clip.mp4" type="video/mp4" />
</video>
```

- Start playback with an IntersectionObserver and catch a rejected `play()`, because iOS Low Power Mode blocks autoplay.
- Show only the poster under `prefers-reduced-motion`.
- Serve `.webm` as `video/webm`, with Range (206) support, or Safari won't play it.

## Claude Code skill

[`skills/fauxui/SKILL.md`](skills/fauxui/SKILL.md) teaches Claude Code the loop: write a scene, render review stills, look at them, fix, then record and check the marks. Copy the folder into your project's `.claude/skills/`. It also ships in the package, at `node_modules/fauxui/skills/fauxui`.

## Roadmap

- Strong 3D angles with three.js, only if CSS tilt turns out not to be enough.
- More frames on demand: a watch, a TV, a foldable.

## Contributing

This is open source but **closed to contributions**: we build it for our own projects and share it as is. Fork it, change it, ship it. Pull requests and issues aren't accepted. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE)
