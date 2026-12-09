/*
 * fauxui stage runtime. Runs inside the page that shows a scene (on its own, or in an iframe of the compose page,
 * which adds the device frame, background and camera).
 *
 * A scene is an ES module in the project's scenes folder:
 *
 *   export default {
 *     duration: 8,                         // seconds
 *     size: { w: 800, h: 500 },            // CSS pixels when shown without a device screen (default 800×500)
 *     dpr: 2.35,                           // capture density for this scene (optional, default from config)
 *     html: '<div class="app">…</div>',    // initial markup, or (kit) => markup (kit.locale, kit.device…)
 *     setup(root, kit) {},                 // grab elements, build helpers (cursor, tokens…)
 *     render(t, dt, kit) {},               // put the frame into its state at time t
 *     poster: 6.5,                         // poster time (optional, default duration − 1)
 *     shots: [{ name: 'menu', t: 2.4, mark: '.menu', pad: 6 }],  // still frames (optional)
 *     clip: true,                          // record a video (optional, default true)
 *   }
 *
 * The frame must be a function of time: no CSS transitions, timers or Date.now(). The only exception is
 * state that integrates over time (e.g. smooth scroll following a target): it gets dt, and seek(t)
 * replays the scene from 0 so the result is still the same for the same t.
 *
 * Page URL parameters:
 *   ?scene=<name>                    scene module to load (required)
 *   &play                            loop in real time (preview)
 *   &t=7.5                           freeze at time t (frame picking)
 *   &w=393&h=852                     viewport size (a device screen) instead of scene.size
 *   &device=phone-ios&os=ios&pointer=touch&theme=dark&locale=ru&safeTop=54&safeBottom=30
 *                                    set by the compose page; also readable by the scene through kit
 */

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, p) => a + (b - a) * p;
export const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
export const easeOut = (p) => 1 - Math.pow(1 - p, 3);

/** Eased progress through the segment [a, b] at time t: 0…1. */
export const prog = (t, a, b, ease = easeInOut) => ease(clamp((t - a) / (b - a)));

/** Is t inside [a, b)? */
export const between = (t, a, b) => t >= a && t < b;

/** Splits an element's text into word tokens (and keeps .chip / img as single tokens) for word-by-word reveal. */
export function tokenize(el) {
  const tokens = [];
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const parts = child.textContent.split(/(\s+)/).filter(Boolean);
        const frag = document.createDocumentFragment();
        let cur = null;
        for (const part of parts) {
          if (/^\s+$/.test(part)) {
            if (cur) cur.textContent += part;
            else frag.append(part);
            continue;
          }
          cur = document.createElement('span');
          cur.textContent = part;
          frag.append(cur);
          tokens.push(cur);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.classList.contains('chip') || child.tagName === 'IMG') tokens.push(child);
        else walk(child);
      }
    }
  };
  walk(el);
  return tokens;
}

/** Shows the first p·N tokens; the leading token fades in. */
export function reveal(tokens, p) {
  const x = p * tokens.length;
  tokens.forEach((tok, i) => {
    const o = clamp(x - i);
    tok.style.display = o > 0 ? '' : 'none';
    tok.style.opacity = o >= 1 ? '' : String(o);
  });
}

/** Text typed into a field: the first p·N characters, with a caret while typing. */
export function typeText(el, text, p, { caret = true } = {}) {
  const n = Math.round(clamp(p) * text.length);
  el.textContent = text.slice(0, n);
  el.classList.toggle('fx-typing', caret && p > 0 && p < 1);
}

const CURSOR_CSS = `
.fx-cursor { position: absolute; left: 0; top: 0; width: 20px; height: 20px; z-index: 1000; pointer-events: none;
  transform-origin: 2px 2px; filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.3)); }
.fx-cursor svg { display: block; width: 100%; height: 100%; }
.fx-ripple { position: absolute; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; z-index: 999;
  pointer-events: none; opacity: 0; background: var(--fx-ripple, rgb(0 0 0 / 0.18)); }
.fx-touch { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; z-index: 1000;
  pointer-events: none; opacity: 0; background: var(--fx-touch, rgb(120 120 128 / 0.35));
  box-shadow: 0 0 0 1.5px var(--fx-touch-ring, rgb(255 255 255 / 0.7)) inset; }
.fx-typing::after { content: ''; display: inline-block; width: 1.5px; height: 1.1em; margin-left: 1px;
  vertical-align: -0.15em; background: currentColor; }
`;

function injectCss() {
  if (document.getElementById('fx-css')) return;
  const style = document.createElement('style');
  style.id = 'fx-css';
  style.textContent = CURSOR_CSS;
  document.head.append(style);
}

/** Center of an element relative to the stage root. */
export function centerOf(root, sel) {
  const el = typeof sel === 'string' ? root.querySelector(sel) : sel;
  if (!el) throw new Error(`fauxui: nothing matches ${sel}`);
  const r = el.getBoundingClientRect();
  const o = root.getBoundingClientRect();
  return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 };
}

const cursors = [];

/**
 * Fake pointer. path: waypoints [{t, x, y}] — x/y in px or '%' of the stage — or [{t, at: '.selector', dx, dy}]:
 * the centre of that element as laid out at time t (resolved once after setup, so it works for any screen size).
 * clicks: [t]. With a touch pointer (phones, tablets) there is no arrow: a touch spot appears around each click.
 * Colors: CSS variables --fx-cursor-fill, --fx-cursor-stroke, --fx-ripple, --fx-touch, --fx-touch-ring.
 * Returns render(t).
 */
export function makeCursor(root, path, clicks = [], { pointer = root.dataset.pointer || 'mouse' } = {}) {
  injectCss();
  const touch = pointer === 'touch';
  const el = document.createElement('div');
  const ripple = document.createElement('div');
  if (touch) el.className = 'fx-touch';
  else {
    el.className = 'fx-cursor';
    el.innerHTML =
      '<svg viewBox="0 0 20 20"><path d="M3 2.2 3 16.4 6.9 12.9 9.4 18.4 11.9 17.3 9.5 11.9 14.8 11.6Z" fill="var(--fx-cursor-fill, #111)" stroke="var(--fx-cursor-stroke, #fff)" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    ripple.className = 'fx-ripple';
    root.append(ripple);
  }
  root.append(el);

  const pts = path.map((p) => ({ ...p })).sort((a, b) => a.t - b.t);
  const state = { resolved: false, pts, clicks: [...clicks].sort((a, b) => a - b) };
  const px = (v, size) => (typeof v === 'string' && v.endsWith('%') ? (parseFloat(v) / 100) * size : v);

  const at = (t) => {
    if (t <= pts[0].t) return pts[0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (t < b.t) {
        const p = easeInOut((t - a.t) / (b.t - a.t));
        return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) };
      }
    }
    return pts[pts.length - 1];
  };

  const draw = (t) => {
    if (!state.resolved) {
      el.style.opacity = '0';
      return;
    }
    const { x, y } = at(t);
    if (touch) {
      // Spot fades in just before the tap, presses, and fades out.
      // A finger does not glide: the spot stays where the tap lands.
      let o = 0;
      let s = 1;
      let spot = { x, y };
      for (const c of state.clicks) {
        if (!between(t, c - 0.3, c + 0.45)) continue;
        const k = prog(t, c - 0.3, c - 0.1) * (1 - prog(t, c + 0.15, c + 0.45));
        if (k > o) {
          o = k;
          spot = at(c);
        }
        if (between(t, c, c + 0.22)) s = 1 - 0.2 * Math.sin((Math.PI * (t - c)) / 0.22);
      }
      el.style.opacity = String(o);
      el.style.left = `${spot.x}px`;
      el.style.top = `${spot.y}px`;
      el.style.transform = `scale(${s})`;
      return;
    }
    el.style.opacity = '';
    let scale = 1;
    let rip = null;
    for (const c of state.clicks) {
      if (between(t, c, c + 0.22)) scale = 1 - 0.16 * Math.sin((Math.PI * (t - c)) / 0.22);
      if (between(t, c, c + 0.5)) rip = (t - c) / 0.5;
    }
    el.style.transform = `translate(${x - 2}px, ${y - 2}px) scale(${scale})`;
    if (rip === null) ripple.style.opacity = '0';
    else {
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      ripple.style.opacity = String(1 - easeOut(rip));
      ripple.style.transform = `scale(${0.3 + 0.9 * easeOut(rip)})`;
    }
  };

  /** Turns '%' and `at` waypoints into pixels. seekTo(t) puts the scene into its state at t. */
  state.resolve = (seekTo) => {
    const W = root.clientWidth;
    const H = root.clientHeight;
    for (const p of pts) {
      if (p.at) {
        seekTo(p.t);
        const c = centerOf(root, p.at);
        p.x = c.x + (p.dx ?? 0);
        p.y = c.y + (p.dy ?? 0);
      } else {
        p.x = px(p.x, W);
        p.y = px(p.y, H);
      }
    }
    state.resolved = true;
  };
  state.points = () => state.clicks.map((t) => ({ t, ...at(t) }));
  cursors.push(state);
  return draw;
}

/** Short "press" of a button clicked at time c: a scale factor for its transform. */
export const pressScale = (t, c) => (between(t, c, c + 0.2) ? 1 - 0.08 * Math.sin((Math.PI * (t - c)) / 0.2) : 1);

const kit = { clamp, lerp, prog, between, easeInOut, easeOut, tokenize, reveal, typeText, makeCursor, pressScale, centerOf };

/** Box around the elements matching sel (string or array) in px of the stage, with padding. */
function measure(sel, pad = 6) {
  const els = [].concat(sel).flatMap((q) => [...document.querySelectorAll(q)]).filter((e) => e.getClientRects().length);
  if (!els.length) return null;
  const rs = els.map((e) => e.getBoundingClientRect());
  return {
    x0: Math.min(...rs.map((r) => r.left)) - pad,
    y0: Math.min(...rs.map((r) => r.top)) - pad,
    x1: Math.max(...rs.map((r) => r.right)) + pad,
    y1: Math.max(...rs.map((r) => r.bottom)) + pad,
  };
}

/**
 * Boots the stage page: loads the scene named in ?scene=, renders frame 0 and exposes window.__fx for the recorder.
 * scenes — URL of the scenes folder, relative to the stage page (default './scenes/').
 */
export async function boot({ scenes = './scenes/', root = document.getElementById('stage'), fps = 30 } = {}) {
  const params = new URLSearchParams(location.search);
  const name = params.get('scene');
  if (!name) throw new Error('fauxui: add ?scene=<name> to the URL');
  const base = new URL(scenes, location.href);
  const { default: scene } = await import(new URL(`${name}.js`, base).href);

  const screen = params.has('w') ? { w: Number(params.get('w')), h: Number(params.get('h')) } : null;
  const size = screen ?? scene.size ?? { w: 800, h: 500 };
  const env = {
    device: params.get('device') || 'none',
    os: params.get('os') || '',
    pointer: params.get('pointer') || 'mouse',
    theme: params.get('theme') || 'light',
    locale: params.get('locale') || document.documentElement.lang || 'en',
  };
  const html = document.documentElement;
  html.dataset.theme = env.theme;
  html.style.colorScheme = env.theme === 'dark' ? 'dark' : 'light';
  if (params.has('locale')) html.lang = env.locale;
  html.style.setProperty('--fx-safe-top', `${Number(params.get('safeTop')) || 0}px`);
  html.style.setProperty('--fx-safe-bottom', `${Number(params.get('safeBottom')) || 0}px`);
  for (const el of [html, document.body, root]) {
    el.style.width = `${size.w}px`;
    el.style.height = `${size.h}px`;
  }
  Object.assign(root.dataset, { device: env.device, pointer: env.pointer, theme: env.theme });
  if (env.os) root.dataset.os = env.os;
  root.style.position = 'relative';
  root.style.overflow = 'hidden';

  const k = { ...kit, root, params, size, ...env };
  root.innerHTML = (typeof scene.html === 'function' ? scene.html(k) : scene.html) ?? '';
  await document.fonts.ready;
  await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));

  cursors.length = 0;
  await scene.setup?.(root, k);

  let last = 0;
  const render = (t) => {
    const dt = t >= last ? t - last : 1;
    last = t;
    scene.render(t, dt, k);
  };
  /** Deterministic jump to t: replays from 0 so dt-driven state (scroll) catches up the same way every time. */
  const seek = (t) => {
    last = 0;
    for (let x = 0; x < t; x += 1 / fps) render(x);
    render(t);
  };
  for (const c of cursors) c.resolve(seek);

  window.__fx = {
    duration: scene.duration,
    size,
    dpr: scene.dpr,
    fps,
    clip: scene.clip !== false,
    poster: scene.poster ?? Math.max(0, scene.duration - 1),
    shots: (scene.shots ?? []).map(({ name, t, mark, pad, ...rest }) => ({ ...rest, name, t, mark, pad })),
    /** Click points [{t, x, y}] in stage px — for the camera's auto-zoom. */
    clicks: cursors.flatMap((c) => c.points()).sort((a, b) => a.t - b.t),
    zoom: scene.zoom,
    render,
    seek,
    measure,
  };
  seek(0);

  if (params.has('t')) seek(Number(params.get('t')));
  else if (params.has('play')) {
    const start = performance.now();
    const tick = (now) => {
      render(((now - start) / 1000) % scene.duration);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.__fx.ready = true;
}
