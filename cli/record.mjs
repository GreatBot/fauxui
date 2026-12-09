// Records a scene in every variant from the config: looping video (WebM VP9 + small phone version, optional MP4),
// poster and stills with highlight boxes. Each variant is rendered through the compose page
// (device frame, background, tilt, camera); the default variant is the bare scene.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';
import { findFfmpeg, hasEncoder } from './ffmpeg.mjs';
import { serve } from './serve.mjs';
import { expandVariants, variantName } from './variants.mjs';

/**
 * scene — scene name, optionally with a query passed to the page: "pricing?plan=pro".
 * opts: { shots: only stills, clip: only video, name: output name instead of the scene name,
 *         variant: only variants whose name contains this, stills: [t…] quick review frames instead of a recording }
 */
export async function record(cfg, scene, opts = {}) {
  const [sceneName, query = ''] = scene.split('?');
  const name = opts.name ?? sceneName;
  const variants = expandVariants(cfg.variants).filter((v) => !opts.variant || variantName(v).includes(opts.variant));
  if (!variants.length) throw new Error(`fauxui: no variant matches "${opts.variant}"`);
  const multi = expandVariants(cfg.variants).length > 1;
  const rel = (p) => relative(process.cwd(), p).replaceAll('\\', '/');

  const server = await serve(cfg.root, 0, { index: cfg.stage });
  const port = server.address().port;
  let browser;
  try {
    browser = await chromium.launch();
    for (const v of variants) {
      const vname = variantName(v) || (multi ? 'bare' : '');
      const dir = (tpl) => {
        let p = tpl.replaceAll('{scene}', name).replaceAll('{variant}', vname);
        if (multi && !tpl.includes('{variant}')) p = join(p, vname);
        return resolve(cfg.base, p);
      };
      if (vname) console.log(`  [${vname}]`);
      await recordVariant({ cfg, browser, port, sceneName, query, v, opts, videoDir: dir(cfg.output.video), imageDir: dir(cfg.output.images), rel });
    }
  } finally {
    await browser?.close();
    server.close();
  }
}

async function recordVariant({ cfg, browser, port, sceneName, query, v, opts, videoDir, imageDir, rel }) {
  const params = new URLSearchParams({ stage: '/' + cfg.stage.replaceAll('\\', '/'), scene: sceneName });
  for (const [k, val] of Object.entries(v)) if (k !== 'name' && val !== undefined && val !== false) params.set(k, String(val === true ? 'on' : val));
  const url = `http://127.0.0.1:${port}/@fauxui/compose.html?${params}${query ? '&' + query : ''}`;
  const errors = [];

  const open = async (viewport, dpr) => {
    const page = await browser.newPage({ viewport, deviceScaleFactor: dpr, colorScheme: v.theme === 'dark' ? 'dark' : 'light' });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__fx?.ready === true || window.__fxError, null, { timeout: 30000 }).catch(() => {});
    const err = await page.evaluate(() => window.__fxError);
    if (err || !(await page.evaluate(() => window.__fx?.ready))) {
      throw new Error(`fauxui: scene "${sceneName}" did not start: ${err || errors.join('; ') || 'timeout'}`);
    }
    return page;
  };
  let page = await open({ width: 800, height: 500 }, cfg.dpr);
  const info = await page.evaluate(() => {
    const { duration, size, dpr, clip, poster, shots } = window.__fx;
    return { duration, size, dpr, clip, poster, shots };
  });
  const dpr = info.dpr || cfg.dpr;
  if (dpr !== cfg.dpr) {
    await page.close();
    page = await open({ width: info.size.w, height: info.size.h }, dpr);
  } else await page.setViewportSize({ width: info.size.w, height: info.size.h });
  const seek = (t, still = false) => page.evaluate(([t, still]) => window.__fx.seek(t, still), [t, still]);
  const W = info.size.w;
  const H = info.size.h;

  // Quick review frames
  if (opts.stills) {
    mkdirSync(imageDir, { recursive: true });
    for (const t of opts.stills) {
      await seek(t);
      const file = join(imageDir, `still-${t.toFixed(2)}.png`);
      await page.screenshot({ path: file });
      console.log(`  ${rel(file)}`);
    }
    await page.close();
    return;
  }

  // Stills
  if (!opts.clip && info.shots.length) {
    mkdirSync(imageDir, { recursive: true });
    const manifest = [];
    for (const s of info.shots) {
      await seek(s.t, true);
      const file = join(imageDir, `${s.name}.png`);
      mkdirSync(join(file, '..'), { recursive: true });
      await page.screenshot({ path: file });
      let mark = null;
      if (s.mark) {
        const r = await page.evaluate(({ sel, pad }) => window.__fx.measure(sel, pad), { sel: s.mark, pad: s.pad ?? 6 });
        if (r) {
          const [x0, y0, x1, y1] = [Math.max(2, r.x0), Math.max(2, r.y0), Math.min(W - 2, r.x1), Math.min(H - 2, r.y1)];
          const f = (val, d) => Math.round((val / d) * 1000) / 10;
          mark = { x: f(x0, W), y: f(y0, H), w: f(x1 - x0, W), h: f(y1 - y0, H) };
        } else console.warn(`  ${s.name}: nothing matches ${JSON.stringify(s.mark)}`);
      }
      manifest.push({ ...s, file: `${s.name}.png`, mark });
      console.log(`  ${rel(file)}${mark ? `  mark ${JSON.stringify(mark)}` : ''}`);
    }
    writeFileSync(join(imageDir, 'shots.json'), JSON.stringify({ scene: sceneName, variant: v, size: info.size, shots: manifest }, null, 2) + '\n');
  }

  // Video and poster
  if (!opts.shots && info.clip) {
    mkdirSync(videoDir, { recursive: true });
    const bin = findFfmpeg();
    const outW = Math.round(W * dpr);
    const even = 'crop=trunc(iw/2)*2:trunc(ih/2)*2';
    const outs = [];
    const vp9 = ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', '0', '-crf', String(cfg.crf), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2'];
    if (cfg.formats.includes('webm')) {
      outs.push({ file: join(videoDir, 'clip.webm'), args: ['-vf', even, ...vp9] });
      if (cfg.mobile && outW > cfg.mobile) {
        outs.push({ file: join(videoDir, 'clip-mobile.webm'), args: ['-vf', `scale=${cfg.mobile}:-2:flags=lanczos,${even}`, ...vp9] });
      }
    }
    if (cfg.formats.includes('mp4')) {
      if (!hasEncoder(bin, 'libx264')) throw new Error(`fauxui: ${bin} has no libx264; install a full ffmpeg or drop 'mp4' from formats`);
      outs.push({
        file: join(videoDir, 'clip.mp4'),
        args: ['-vf', even, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow', '-tune', 'stillimage', '-movflags', '+faststart'],
      });
    }
    const encoders = outs.map(({ file, args }) => {
      const ff = spawn(bin, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(cfg.fps), '-i', 'pipe:0', ...args, file], {
        stdio: ['pipe', 'inherit', 'inherit'],
      });
      const done = new Promise((ok, fail) => ff.on('close', (c) => (c === 0 ? ok() : fail(new Error(`ffmpeg exited with ${c} for ${file}`)))));
      return { ff, done };
    });
    await seek(0);
    const frames = Math.round(info.duration * cfg.fps);
    for (let i = 0; i < frames; i++) {
      await page.evaluate((t) => window.__fx.render(t), i / cfg.fps);
      const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
      for (const { ff } of encoders) if (!ff.stdin.write(jpg)) await new Promise((ok) => ff.stdin.once('drain', ok));
    }
    for (const { ff } of encoders) ff.stdin.end();
    await Promise.all(encoders.map((e) => e.done));
    for (const { file } of outs) console.log(`  ${rel(file)}  ${info.duration} s`);

    mkdirSync(imageDir, { recursive: true });
    await seek(info.poster, true);
    const poster = join(imageDir, 'poster.png');
    await page.screenshot({ path: poster });
    console.log(`  ${rel(poster)}`);
  }
  if (errors.length) console.warn(`  page errors: ${errors.join('; ')}`);
  await page.close();
}
