/*
 * Compose page: puts a scene (the project's stage page, in an iframe) into a device frame on a background,
 * adds tilt, gentle motion and an auto-zoom camera, and exposes window.__fx for the recorder.
 *
 * /@fauxui/compose.html?stage=/stage.html&scene=add-task&device=phone-ios&aspect=4:5&theme=dark&locale=en
 *   device       none | browser | laptop | monitor | tablet | phone-ios | phone-android   (default none)
 *   aspect       canvas aspect, e.g. 16:10, 4:3, 1:1, 4:5, 9:16 (default per device; none → the scene itself)
 *   theme        light | dark          locale   e.g. en, ru        (passed to the scene)
 *   tilt         none | left | right | "<rotateX>,<rotateY>" degrees
 *   motion       none | float          slow sway over the loop
 *   zoom         off | on | <scale>    camera zooms to the clicks
 *   background   any CSS background    padding  0…0.3 of the canvas around the device
 *   scale        UI zoom inside the screen, e.g. 1.25 (the app sees a smaller viewport)
 *   width        output width in px    orientation  landscape | portrait (tablet)   os  ios | android (tablet)
 *   url          address bar text (browser)          color  device body color
 *   play | t=3.5 preview: loop, or freeze at t
 * Any other parameter goes to the scene (kit.params).
 */
import { defaultAspect, deviceCss, devices, fixedScreen, screenOf } from './devices.js';

const KEYS = ['stage', 'device', 'aspect', 'scale', 'theme', 'locale', 'tilt', 'motion', 'zoom', 'background', 'padding', 'width',
  'orientation', 'os', 'url', 'color', 'play', 't'];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const prog = (t, a, b) => ease(clamp((t - a) / (b - a)));

const q = new URLSearchParams(location.search);
const v = Object.fromEntries(KEYS.filter((k) => q.has(k)).map((k) => [k, q.get(k)]));
const device = v.device || 'none';
if (!devices[device]) throw new Error(`fauxui: unknown device "${device}"`);
const theme = v.theme || 'light';

function stageUrl(extra) {
  const u = new URL(v.stage || '/stage.html', location.origin);
  for (const [k, val] of q) if (!KEYS.includes(k)) u.searchParams.set(k, val);
  for (const [k, val] of Object.entries(extra)) if (val !== undefined && val !== '') u.searchParams.set(k, String(val));
  return u.href;
}

function loadFrame(src, parent, w, h) {
  const f = document.createElement('iframe');
  f.src = src;
  f.width = w;
  f.height = h;
  f.style.width = `${w}px`;
  f.style.height = `${h}px`;
  parent.append(f);
  return new Promise((ok, fail) => {
    const t0 = performance.now();
    const poll = () => {
      const fx = f.contentWindow?.__fx;
      if (fx?.ready) return ok({ frame: f, fx });
      if (performance.now() - t0 > 15000) return fail(new Error('fauxui: stage did not start'));
      setTimeout(poll, 20);
    };
    poll();
  });
}

function parseAspect(a, fallback) {
  const m = /^(\d+(?:\.\d+)?)[:x](\d+(?:\.\d+)?)$/.exec(a || '');
  if (!m) return fallback;
  const [w, h] = [Number(m[1]), Number(m[2])];
  return w >= h ? { w: 1280, h: Math.round((1280 * h) / w) } : { w: Math.round((1280 * w) / h), h: 1280 };
}

function parseTilt(s) {
  if (!s || s === 'none') return { x: 0, y: 0 };
  if (s === 'left') return { x: 5, y: 16 };
  if (s === 'right') return { x: 5, y: -16 };
  const [x, y] = s.split(',').map(Number);
  return { x: x || 0, y: y || 0 };
}

async function main() {
  deviceCss();
  const opts = { theme, orientation: v.orientation, os: v.os, url: v.url, color: v.color };
  const env = { theme: v.theme, locale: v.locale, device };

  // Screen size: fixed for phones and tablets; otherwise the scene's own size (one probe load to learn it).
  let screen;
  let sceneDpr;
  if (fixedScreen.has(device)) screen = screenOf(device, opts);
  else {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-10000px;top:0';
    document.body.append(probe);
    const { fx } = await loadFrame(stageUrl({ ...env, pointer: 'mouse' }), probe, 800, 500);
    screen = { ...fx.size };
    sceneDpr = fx.dpr;
    probe.remove();
  }

  const bare = device === 'none' && !v.aspect;
  const dev = devices[device]({ ...opts, screen, card: !bare });

  // Canvas
  const canvas = document.getElementById('canvas');
  const size = bare ? { ...dev.screen } : parseAspect(v.aspect || defaultAspect[device], { w: 1280, h: 800 });
  const pad = v.padding !== undefined ? Number(v.padding) : 0.09;
  let s = bare ? 1 : Math.min((size.w * (1 - 2 * pad)) / dev.W, (size.h * (1 - 2 * pad)) / dev.H);
  const dark = theme === 'dark';
  canvas.style.cssText = `position:relative;overflow:hidden;width:${size.w}px;height:${size.h}px;background:${
    bare ? 'transparent' : v.background || (dark ? 'linear-gradient(160deg,#262a33,#101318)' : 'linear-gradient(160deg,#f2f4f8,#dde2ea)')
  }`;
  for (const e of [document.documentElement, document.body]) Object.assign(e.style, { width: `${size.w}px`, height: `${size.h}px` });

  const camera = document.createElement('div');
  camera.style.cssText = `position:absolute;inset:0;transform-origin:0 0`;
  const place = document.createElement('div');
  place.style.cssText = `position:absolute;left:${(size.w - dev.W * s) / 2}px;top:${(size.h - dev.H * s) / 2}px;width:${dev.W}px;height:${dev.H}px;transform:scale(${s});transform-origin:0 0`;
  const tilt = document.createElement('div');
  tilt.style.cssText = `position:absolute;inset:0;transform-origin:50% 50%`;
  if (!bare) {
    // Soft contact shadow under the device.
    const sh = document.createElement('div');
    sh.style.cssText = `position:absolute;left:8%;right:8%;bottom:-3%;height:8%;border-radius:50%;
      background:radial-gradient(closest-side, rgb(0 0 0 / ${dark ? 0.55 : 0.28}), transparent);filter:blur(6px)`;
    tilt.append(sh);
    if (!['laptop', 'monitor'].includes(device)) {
      const drop = `0 24px 60px -16px rgb(0 0 0 / ${dark ? 0.6 : 0.3})`;
      dev.el.style.boxShadow = dev.el.style.boxShadow ? `${dev.el.style.boxShadow}, ${drop}` : drop;
    }
  }
  tilt.append(dev.el);
  place.append(tilt);
  camera.append(place);
  canvas.append(camera);
  await document.fonts.ready;

  // The app, in the device screen (the frame must be in the document before it loads).
  // scale > 1 enlarges the UI inside the screen (like browser zoom): the app gets a smaller viewport, drawn bigger.
  const ui = Number(v.scale) > 0 ? Number(v.scale) : 1;
  const vw = Math.round(dev.screen.w / ui);
  const vh = Math.round(dev.screen.h / ui);
  const { frame, fx } = await loadFrame(
    stageUrl({ ...env, w: vw, h: vh, pointer: dev.pointer, os: dev.os, safeTop: Math.round(dev.safeTop / ui), safeBottom: Math.round(dev.safeBottom / ui) }),
    dev.slot,
    vw,
    vh,
  );
  frame.style.transformOrigin = '0 0';
  if (ui !== 1) frame.style.transform = `scale(${ui})`;

  // Tilt and motion
  const base = parseTilt(v.tilt);
  const float = v.motion === 'float';
  const D = fx.duration;
  const pose = (t) => {
    const a = (2 * Math.PI * t) / D;
    const rx = base.x + (float ? 1.6 * Math.cos(a) : 0);
    const ry = base.y + (float ? 3.2 * Math.sin(a) : 0);
    const ty = float ? 6 * Math.sin(a) : 0;
    tilt.style.transform = rx || ry || ty ? `perspective(2600px) translateY(${ty}px) rotateX(${rx}deg) rotateY(${ry}deg)` : '';
  };

  // Perspective makes the near side bigger: fit the device's real outline over the whole loop into the padded canvas.
  if (!bare && (base.x || base.y || float)) {
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const c = canvas.getBoundingClientRect();
    for (let i = 0; i < 16; i++) {
      pose((D * i) / 16);
      const r = dev.el.getBoundingClientRect();
      box.x0 = Math.min(box.x0, r.left - c.left);
      box.y0 = Math.min(box.y0, r.top - c.top);
      box.x1 = Math.max(box.x1, r.right - c.left);
      box.y1 = Math.max(box.y1, r.bottom - c.top);
    }
    const f = Math.min(1, (size.w * (1 - 2 * pad)) / (box.x1 - box.x0), (size.h * (1 - 2 * pad)) / (box.y1 - box.y0));
    // Scaling about the place's origin (its top-left) moves the outline's centre by the same factor.
    const left = parseFloat(place.style.left);
    const top = parseFloat(place.style.top);
    const cx = left + ((box.x0 + box.x1) / 2 - left) * f;
    const cy = top + ((box.y0 + box.y1) / 2 - top) * f;
    s *= f;
    place.style.left = `${left + size.w / 2 - cx}px`;
    place.style.top = `${top + size.h / 2 - cy}px`;
    place.style.transform = `scale(${s})`;
  }

  // Map a point / box from screen (stage) px to canvas px, through device scale, tilt and camera.
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;pointer-events:none;visibility:hidden';
  dev.slot.append(probe);
  let view = 1; // preview only: the canvas shrunk to fit the window
  const toCanvas = (x0, y0, x1, y1) => {
    [x0, y0, x1, y1] = [x0 * ui, y0 * ui, x1 * ui, y1 * ui];
    Object.assign(probe.style, { left: `${x0}px`, top: `${y0}px`, width: `${Math.max(1, x1 - x0)}px`, height: `${Math.max(1, y1 - y0)}px` });
    const r = probe.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    return { x0: (r.left - c.left) / view, y0: (r.top - c.top) / view, x1: (r.right - c.left) / view, y1: (r.bottom - c.top) / view };
  };

  // Auto-zoom: clicks closer than `gap` share one zoom; the camera pans between them.
  const zoomScale = !v.zoom || v.zoom === 'off' || v.zoom === '0' ? 0 : Number(v.zoom) > 1 ? Number(v.zoom) : dev.pointer === 'touch' ? 1.3 : 1.5;
  const clicks = fx.clicks ?? [];
  const groups = [];
  if (zoomScale) {
    for (const c of clicks) {
      const g = groups[groups.length - 1];
      // Clicks close in time share one zoom (the camera pans between them) instead of zooming out and back in.
      if (g && c.t - g[g.length - 1].t <= 2.7) g.push(c);
      else groups.push([c]);
    }
  }
  const camAt = (t) => {
    for (const g of groups) {
      const a = g[0].t - 0.75;
      const b = g[g.length - 1].t + 1.0;
      if (t < a - 0.01 || t > b + 0.7) continue;
      const k = prog(t, a, a + 0.6) * (1 - prog(t, b, b + 0.7));
      if (k <= 0) continue;
      let p = g[0];
      for (let i = 0; i < g.length - 1; i++) {
        if (t > g[i].t + 0.15) {
          const m = prog(t, g[i].t + 0.15, g[i + 1].t - 0.1);
          p = { x: g[i].x + (g[i + 1].x - g[i].x) * m, y: g[i].y + (g[i + 1].y - g[i].y) * m };
        }
      }
      return { k, p };
    }
    return null;
  };
  const cameraAt = (t) => {
    camera.style.transform = '';
    const c = camAt(t);
    if (!c) return;
    const m = toCanvas(c.p.x, c.p.y, c.p.x, c.p.y);
    const z = 1 + (zoomScale - 1) * c.k;
    const rx = clamp(m.x0 - size.w / (2 * z), 0, size.w - size.w / z);
    const ry = clamp(m.y0 - size.h / (2 * z), 0, size.h - size.h / z);
    camera.style.transform = `scale(${z}) translate(${-rx}px, ${-ry}px)`;
  };

  const frameAt = (t) => {
    pose(t);
    cameraAt(t);
  };
  const render = (t) => {
    fx.render(t);
    frameAt(t);
  };
  /** still: camera at rest (stills and poster are taken unzoomed). */
  const seek = (t, still = false) => {
    fx.seek(t);
    pose(t);
    if (still) camera.style.transform = '';
    else cameraAt(t);
  };
  /** Box around matching elements in canvas px (for highlight marks on stills). */
  const measure = (sel, pad = 6) => {
    const r = frame.contentWindow.__fx.measure(sel, pad);
    if (!r) return null;
    return toCanvas(r.x0, r.y0, r.x1, r.y1);
  };

  // Output density: keep the app's pixels at about `dpr` 2 after the device scale, within 1080…2560 px wide.
  let dpr = bare ? sceneDpr : undefined;
  if (!bare) {
    const width = v.width ? Number(v.width) : Math.round(clamp((2 * size.w) / s, 1080, 2560) / 2) * 2;
    dpr = width / size.w;
  }

  window.__fx = {
    duration: fx.duration,
    fps: fx.fps,
    clip: fx.clip,
    poster: fx.poster,
    shots: fx.shots,
    size,
    dpr,
    device,
    render,
    seek,
    measure,
  };
  if (v.t !== undefined || v.play !== undefined) {
    view = Math.min(1, innerWidth / size.w, innerHeight / size.h);
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = `scale(${view})`;
    for (const e of [document.documentElement, document.body]) Object.assign(e.style, { width: '', height: '' });
    document.documentElement.style.background = dark ? '#101318' : '#dde2ea';
  }
  seek(0);
  if (v.t !== undefined) seek(Number(v.t));
  else if (v.play !== undefined) {
    const start = performance.now();
    const tick = (now) => {
      render(((now - start) / 1000) % fx.duration);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.__fx.ready = true;
}

main().catch((e) => {
  window.__fxError = e.message;
  throw e;
});
