/*
 * Device frames, drawn in HTML/CSS. Unbranded on purpose: they read as "a modern phone / tablet / laptop",
 * with only the iOS-like vs Android-like cues (island vs punch-hole, status bar, corner radii).
 *
 * Each device: build({ theme, screen, orientation, url, color }) → {
 *   el,          // the device element, natural size W×H (CSS px), screen slot inside
 *   slot,        // element the app iframe goes into (screen area, its own coordinate space)
 *   W, H,        // natural size of the whole device
 *   screen,      // { w, h } viewport the app gets
 *   safeTop, safeBottom, pointer, os,
 * }
 * screen: the scene's own size, used by devices that take any screen (none, browser, laptop, monitor).
 */

const CSS = `
.fx-dev { position: relative; box-sizing: border-box; }
.fx-dev * { box-sizing: border-box; }
.fx-slot { position: absolute; overflow: hidden; background: #000; }
.fx-slot iframe { position: absolute; left: 0; top: 0; border: 0; display: block; background: transparent; }
.fx-status { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; justify-content: space-between;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; pointer-events: none; z-index: 2; }
.fx-status svg { display: block; }
.fx-icons { display: flex; align-items: center; gap: 6px; }
.fx-pill { position: absolute; left: 50%; transform: translateX(-50%); border-radius: 99px; z-index: 2; pointer-events: none; }
.fx-btn { position: absolute; border-radius: 2px; }
`;

const STATUS = {
  signal: (c) =>
    `<svg width="18" height="12" viewBox="0 0 18 12"><g fill="${c}"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>`,
  wifi: (c) =>
    `<svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5 5.6 8.9a3.4 3.4 0 0 1 4.8 0zM3.5 6.8a6.4 6.4 0 0 1 9 0l-1.4 1.4a4.4 4.4 0 0 0-6.2 0zM1.3 4.6a9.5 9.5 0 0 1 13.4 0l-1.4 1.4a7.5 7.5 0 0 0-10.6 0z" fill="${c}"/></svg>`,
  battery: (c) =>
    `<svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.2" fill="none" stroke="${c}" stroke-opacity=".45"/><rect x="2" y="2" width="17" height="8" rx="2" fill="${c}"/><path d="M24 4v4c.8-.3 1.3-1.1 1.3-2S24.8 4.3 24 4z" fill="${c}" fill-opacity=".45"/></svg>`,
  batteryA: (c) =>
    `<svg width="12" height="18" viewBox="0 0 12 18"><rect x="3.5" y="0" width="5" height="2" rx="1" fill="${c}"/><rect x="0.8" y="1.8" width="10.4" height="15.4" rx="2" fill="none" stroke="${c}" stroke-width="1.5"/><rect x="2.6" y="5" width="6.8" height="10.4" rx="1" fill="${c}"/></svg>`,
};

const ink = (theme) => (theme === 'dark' ? '#fff' : '#000');

function el(tag, cls, style = '', html = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (style) e.style.cssText = style;
  if (html) e.innerHTML = html;
  return e;
}

/** Phone, iOS-like: dynamic island, 9:41-style status bar, home indicator. */
function phoneIos({ theme, color = '#1c1c1e' }) {
  const sw = 393;
  const sh = 852;
  const b = 12;
  const W = sw + b * 2;
  const H = sh + b * 2;
  const c = ink(theme);
  const dev = el('div', 'fx-dev fx-phone-ios', `width:${W}px;height:${H}px;border-radius:64px;background:${color};
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.14), inset 0 0 0 4px rgb(0 0 0 / 0.5);`);
  for (const [side, top, h] of [['left', 150, 32], ['left', 210, 62], ['left', 284, 62], ['right', 236, 98]])
    dev.append(el('div', 'fx-btn', `${side}:-3px;top:${top}px;width:4px;height:${h}px;background:${color};filter:brightness(1.4)`));
  const slot = el('div', 'fx-slot', `left:${b}px;top:${b}px;width:${sw}px;height:${sh}px;border-radius:52px`);
  const status = el('div', 'fx-status', `height:54px;padding:6px 34px 0 50px;color:${c};font-size:17px;font-weight:600`,
    `<span>10:24</span><span class="fx-icons">${STATUS.signal(c)}${STATUS.wifi(c)}${STATUS.battery(c)}</span>`);
  const island = el('div', 'fx-pill', 'top:11px;width:124px;height:36px;background:#000');
  const home = el('div', 'fx-pill', `bottom:8px;width:136px;height:5px;background:${c}`);
  slot.append(status, island, home);
  dev.append(slot);
  return { el: dev, slot, W, H, screen: { w: sw, h: sh }, safeTop: 54, safeBottom: 30, pointer: 'touch', os: 'ios' };
}

/** Phone, Android-like: punch-hole camera, left clock, gesture bar. */
function phoneAndroid({ theme, color = '#202124' }) {
  const sw = 412;
  const sh = 915;
  const b = 10;
  const W = sw + b * 2;
  const H = sh + b * 2;
  const c = ink(theme);
  const dev = el('div', 'fx-dev fx-phone-android', `width:${W}px;height:${H}px;border-radius:46px;background:${color};
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.12), inset 0 0 0 3px rgb(0 0 0 / 0.5);`);
  for (const [top, h] of [[200, 64], [300, 120]])
    dev.append(el('div', 'fx-btn', `right:-3px;top:${top}px;width:4px;height:${h}px;background:${color};filter:brightness(1.4)`));
  const slot = el('div', 'fx-slot', `left:${b}px;top:${b}px;width:${sw}px;height:${sh}px;border-radius:38px`);
  const status = el('div', 'fx-status', `height:40px;padding:2px 26px 0 28px;color:${c};font-size:14px;font-weight:500`,
    `<span>12:30</span><span class="fx-icons">${STATUS.wifi(c)}${STATUS.signal(c)}${STATUS.batteryA(c)}</span>`);
  const hole = el('div', 'fx-pill', 'top:12px;width:22px;height:22px;background:#000');
  const bar = el('div', 'fx-pill', `bottom:9px;width:110px;height:4px;background:${c};opacity:.8`);
  slot.append(status, hole, bar);
  dev.append(slot);
  return { el: dev, slot, W, H, screen: { w: sw, h: sh }, safeTop: 40, safeBottom: 24, pointer: 'touch', os: 'android' };
}

/** Tablet, landscape by default. os: 'ios' | 'android' changes the status bar. */
function tablet({ theme, orientation = 'landscape', os = 'ios', color = '#1c1c1e' }) {
  const land = orientation !== 'portrait';
  const sw = land ? 1180 : 820;
  const sh = land ? 820 : 1180;
  const b = 24;
  const W = sw + b * 2;
  const H = sh + b * 2;
  const c = ink(theme);
  const dev = el('div', 'fx-dev fx-tablet', `width:${W}px;height:${H}px;border-radius:46px;background:${color};
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.14), inset 0 0 0 4px rgb(0 0 0 / 0.5);`);
  dev.append(el('div', 'fx-pill', 'top:9px;width:7px;height:7px;background:#2c2c30;box-shadow:inset 0 0 0 1.5px #3a3a40'));
  dev.append(el('div', 'fx-btn', `right:${land ? 80 : -3}px;top:${land ? -3 : 80}px;width:${land ? 56 : 4}px;height:${land ? 4 : 56}px;background:${color};filter:brightness(1.4)`));
  const slot = el('div', 'fx-slot', `left:${b}px;top:${b}px;width:${sw}px;height:${sh}px;border-radius:22px`);
  const icons = os === 'android' ? `${STATUS.wifi(c)}${STATUS.batteryA(c)}` : `${STATUS.wifi(c)}${STATUS.battery(c)}`;
  const status = el('div', 'fx-status', `height:26px;padding:2px 22px 0 24px;color:${c};font-size:13px;font-weight:600`,
    `<span>${os === 'android' ? '12:30' : '10:24'}</span><span class="fx-icons">${icons}</span>`);
  const home = el('div', 'fx-pill', `bottom:7px;width:${land ? 300 : 240}px;height:5px;background:${c};opacity:${os === 'android' ? 0.8 : 1}`);
  slot.append(status, home);
  dev.append(slot);
  return { el: dev, slot, W, H, screen: { w: sw, h: sh }, safeTop: 26, safeBottom: 20, pointer: 'touch', os };
}

/** Laptop: lid with thin bezels and a camera, aluminium base with a notch. */
function laptop({ screen, color = '#c9ccd2' }) {
  const { w: sw, h: sh } = screen;
  const side = 18;
  const top = 26;
  const bottom = 20;
  const lidW = sw + side * 2;
  const lidH = sh + top + bottom;
  const baseW = Math.round(lidW * 1.16);
  const baseH = 18;
  const W = baseW;
  const H = lidH + baseH;
  const dev = el('div', 'fx-dev fx-laptop', `width:${W}px;height:${H}px`);
  const lid = el('div', '', `position:absolute;left:${(W - lidW) / 2}px;top:0;width:${lidW}px;height:${lidH}px;border-radius:20px 20px 8px 8px;
    background:#0e0e10;box-shadow: inset 0 0 0 2px ${color}, inset 0 0 0 3.5px #2a2a2e;`);
  lid.append(el('div', 'fx-pill', 'top:10px;width:6px;height:6px;background:#26262a;box-shadow:inset 0 0 0 1.5px #3a3a40'));
  const slot = el('div', 'fx-slot', `left:${side}px;top:${top}px;width:${sw}px;height:${sh}px;border-radius:4px`);
  lid.append(slot);
  const base = el('div', '', `position:absolute;left:0;top:${lidH - 2}px;width:${baseW}px;height:${baseH}px;border-radius:3px 3px 16px 16px / 3px 3px 12px 12px;
    background:linear-gradient(${color}, #9da2aa 70%, #7d828a);`);
  base.append(el('div', '', `position:absolute;left:50%;top:0;transform:translateX(-50%);width:${Math.round(baseW * 0.15)}px;height:6px;border-radius:0 0 8px 8px;background:#8d929a`));
  dev.append(lid, base);
  return { el: dev, slot, W, H, screen, safeTop: 0, safeBottom: 0, pointer: 'mouse', os: '' };
}

/** Desktop monitor on a stand. */
function monitor({ screen, color = '#c9ccd2' }) {
  const { w: sw, h: sh } = screen;
  const b = 14;
  const bodyW = sw + b * 2;
  const bodyH = sh + b * 2;
  const neckH = Math.round(sh * 0.16);
  const footH = 12;
  const W = bodyW;
  const H = bodyH + neckH + footH;
  const dev = el('div', 'fx-dev fx-monitor', `width:${W}px;height:${H}px`);
  const neckW = Math.round(sw * 0.12);
  dev.append(el('div', '', `position:absolute;left:${(W - neckW) / 2}px;top:${bodyH - 4}px;width:${neckW}px;height:${neckH + 6}px;background:linear-gradient(90deg,#9da2aa,${color} 45%,#a9aeb5)`));
  const footW = Math.round(sw * 0.34);
  dev.append(el('div', '', `position:absolute;left:${(W - footW) / 2}px;top:${bodyH + neckH}px;width:${footW}px;height:${footH}px;border-radius:6px 6px 8px 8px;background:linear-gradient(${color},#8d929a)`));
  const body = el('div', '', `position:absolute;left:0;top:0;width:${bodyW}px;height:${bodyH}px;border-radius:14px;background:#0e0e10;
    box-shadow: inset 0 0 0 2px ${color}, inset 0 0 0 3.5px #2a2a2e;`);
  const slot = el('div', 'fx-slot', `left:${b}px;top:${b}px;width:${sw}px;height:${sh}px;border-radius:3px`);
  body.append(slot);
  dev.append(body);
  return { el: dev, slot, W, H, screen, safeTop: 0, safeBottom: 0, pointer: 'mouse', os: '' };
}

/** Browser window: neutral title bar with an address field. */
function browser({ screen, theme, url = '' }) {
  const { w: sw, h: sh } = screen;
  const bar = 44;
  const W = sw;
  const H = sh + bar;
  const dark = theme === 'dark';
  const dev = el('div', 'fx-dev fx-browser', `width:${W}px;height:${H}px;border-radius:12px;overflow:hidden;
    background:${dark ? '#2b2d31' : '#eceef1'};box-shadow:0 0 0 1px rgb(0 0 0 / ${dark ? 0.5 : 0.1})`);
  const dot = (x) => `<i style="position:absolute;left:${x}px;top:16px;width:12px;height:12px;border-radius:50%;background:${dark ? '#55585f' : '#cfd2d8'}"></i>`;
  const lock = `<svg width="11" height="12" viewBox="0 0 11 12" style="flex:none"><rect x="1" y="5" width="9" height="7" rx="1.5" fill="currentColor"/><path d="M3 5V3.5a2.5 2.5 0 0 1 5 0V5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;
  dev.append(el('div', '', `position:absolute;left:0;top:0;width:${W}px;height:${bar}px;font:13px system-ui,-apple-system,'Segoe UI',Roboto,sans-serif`,
    `${dot(16)}${dot(36)}${dot(56)}<div style="position:absolute;left:50%;top:8px;transform:translateX(-50%);width:${Math.round(Math.min(560, sw * 0.5))}px;height:28px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:7px;color:${dark ? '#a7abb3' : '#6b6f78'};background:${dark ? '#1e1f23' : '#fff'}">${lock}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${url}</span></div>`));
  const slot = el('div', 'fx-slot', `left:0;top:${bar}px;width:${sw}px;height:${sh}px`);
  dev.append(slot);
  return { el: dev, slot, W, H, screen, safeTop: 0, safeBottom: 0, pointer: 'mouse', os: '' };
}

/** No device: just the screen (a card when the canvas is bigger than the screen). */
function none({ screen, card }) {
  const dev = el('div', 'fx-dev fx-none', `width:${screen.w}px;height:${screen.h}px;${card ? 'border-radius:14px;overflow:hidden' : ''}`);
  const slot = el('div', 'fx-slot', `left:0;top:0;width:${screen.w}px;height:${screen.h}px;background:transparent`);
  dev.append(slot);
  return { el: dev, slot, W: screen.w, H: screen.h, screen, safeTop: 0, safeBottom: 0, pointer: 'mouse', os: '' };
}

export const devices = {
  none,
  browser,
  laptop,
  monitor,
  tablet,
  'phone-ios': phoneIos,
  'phone-android': phoneAndroid,
};

/** Devices whose screen size is fixed (the app adapts to it); the others take the scene's size. */
export const fixedScreen = new Set(['tablet', 'phone-ios', 'phone-android']);

/** Default canvas aspect per device. */
export const defaultAspect = { browser: '16:10', laptop: '16:10', monitor: '16:10', tablet: '4:3', 'phone-ios': '4:5', 'phone-android': '4:5' };

export function deviceCss() {
  if (document.getElementById('fx-dev-css')) return;
  const s = document.createElement('style');
  s.id = 'fx-dev-css';
  s.textContent = CSS;
  document.head.append(s);
}

/** Screen size a fixed-screen device gives the app (before the scene loads). */
export function screenOf(name, opts) {
  return devices[name]({ ...opts, screen: { w: 800, h: 500 } }).screen;
}
