# fauxui

Record **simplified, scripted copies of your app's UI** as looping videos and screenshots, frame by frame.

fauxui doesn't screen-record your real app. You rebuild just the part of the interface you want to show in plain HTML and CSS: a few buttons, a list, a dialog, filled with clean, made-up content. Then you script what happens over time: the cursor moves, clicks, text gets typed, menus open. fauxui renders the scene in headless Chromium one frame at a time and encodes the frames with ffmpeg. The output is:

- `clip.webm`: a silent, looping VP9 video (1600×1000 by default) for landing pages and docs
- `clip-mobile.webm`: the same clip at 800 px wide, so phones don't download the big one
- `clip.mp4`: optional H.264, for old Safari or video editors
- `poster.png`: the poster frame
- `<shot>.png` + `shots.json`: still frames for step-by-step guides, each with a highlight box computed from the DOM (in % of the frame), ready for the page to draw on top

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
npm run example          # → examples/tasks/out/add-task/
npm run example:serve    # → http://localhost:4410/?scene=add-task&play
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
  html: `<div class="app">…</div>`,

  setup(root, kit) {
    this.menu = root.querySelector('.menu');
    this.input = root.querySelector('.input');
    this.cursor = kit.makeCursor(root, [
      { t: 0, x: 600, y: 400 },
      { t: 1.4, x: 713, y: 32 },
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
- For pixel-identical output across machines, bundle your fonts instead of using system fonts.

The kit (`import { … } from '/@fauxui/engine.js'`, also passed to `setup`/`render`):

| Helper | What it does |
|---|---|
| `prog(t, a, b, ease?)` | eased 0…1 progress through [a, b] |
| `between(t, a, b)` | t in [a, b) |
| `clamp`, `lerp`, `easeInOut`, `easeOut` | basics |
| `makeCursor(root, path, clicks)` | fake cursor with click ripple; returns `render(t)`. Colors: `--fx-cursor-fill`, `--fx-cursor-stroke`, `--fx-ripple` |
| `typeText(el, text, p)` | typing with a caret |
| `tokenize(el)` + `reveal(tokens, p)` | word-by-word reveal of rich text (e.g. a chat answer) |
| `pressScale(t, c)` | a button's "press" at click time c |
| `centerOf(root, sel)` | element center, for cursor waypoints |

## Commands

```sh
npx fauxui record <scene>            # video, poster, stills
npx fauxui record <scene> --shots    # stills only
npx fauxui record <scene> --clip     # video and poster only
npx fauxui record "pricing?plan=pro" --name pricing-pro   # query goes to the page (kit.params)
npx fauxui record a,b,c              # several scenes
npx fauxui serve [port]              # preview: /?scene=<name>&play, freeze: &t=3.5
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

## Roadmap

- **Device frames baked into the output:** unbranded phones (two notch styles), tablet, laptop, monitor and browser window, drawn in SVG/CSS, with a slight 3D tilt via CSS transforms. three.js only for strong angles.
- **Variant matrix:** one scene × aspect ratios (16:10, 16:9, 1:1, 4:5, 9:16) × locales × themes × devices.
- **Auto-zoom** to scripted clicks.
- A Claude Code skill: write a scene, preview stills, check, then record.
- Compatibility with the [HyperFrames](https://github.com/heygen-com/hyperframes) `seek(t)` contract (not tested yet).

## Contributing

This is open source but **closed to contributions**: we build it for our own projects and share it as is. Fork it, change it, ship it. Pull requests and issues aren't accepted. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE)
