// Records a scene: looping video (WebM VP9 + small phone version, optional MP4), poster and step screenshots
// with highlight boxes computed from the DOM.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';
import { findFfmpeg, hasEncoder } from './ffmpeg.mjs';
import { serve } from './serve.mjs';

/**
 * scene — scene name, optionally with a query passed to the page: "pricing?plan=pro".
 * opts: { shots: only stills, clip: only video, name: output name instead of the scene name }
 */
export async function record(cfg, scene, opts = {}) {
  const [sceneName, query = ''] = scene.split('?');
  const name = opts.name ?? sceneName;
  const dir = (tpl) => resolve(cfg.base, tpl.replaceAll('{scene}', name));
  const videoDir = dir(cfg.output.video);
  const imageDir = dir(cfg.output.images);
  const rel = (p) => relative(process.cwd(), p).replaceAll('\\', '/');

  const server = await serve(cfg.root, 0, { index: cfg.stage });
  const port = server.address().port;
  let browser;
  try {
    browser = await chromium.launch();
    const errors = [];
    const stage = cfg.stage.replaceAll('\\', '/');
    const url = `http://127.0.0.1:${port}/${stage}?scene=${encodeURIComponent(sceneName)}${query ? '&' + query : ''}`;
    const open = async (viewport, dpr) => {
      const p = await browser.newPage({ viewport, deviceScaleFactor: dpr });
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(url);
      await p.waitForFunction(() => window.__fx?.ready === true, null, { timeout: 15000 }).catch(() => {
        throw new Error(`fauxui: scene "${sceneName}" did not start${errors.length ? ': ' + errors.join('; ') : ''}`);
      });
      return p;
    };
    let page = await open({ width: 800, height: 500 }, cfg.dpr);
    const info = await page.evaluate(() => {
      const { duration, size, dpr, clip, poster, shots } = window.__fx;
      return { duration, size, dpr, clip, poster, shots };
    });
    if (info.dpr && info.dpr !== cfg.dpr) {
      // The scene asks for its own capture density: reopen the page with it.
      await page.close();
      page = await open({ width: info.size.w, height: info.size.h }, info.dpr);
    } else await page.setViewportSize({ width: info.size.w, height: info.size.h });
    const seek = (t) => page.evaluate((t) => window.__fx.seek(t), t);

    // Stills
    if (!opts.clip && info.shots.length) {
      mkdirSync(imageDir, { recursive: true });
      const manifest = [];
      for (const s of info.shots) {
        await seek(s.t);
        const file = join(imageDir, `${s.name}.png`);
        mkdirSync(join(file, '..'), { recursive: true });
        await page.screenshot({ path: file });
        const mark = s.mark ? await measure(page, s.mark, s.pad ?? 6, info.size) : null;
        if (s.mark && !mark) console.warn(`  ${s.name}: nothing matches ${JSON.stringify(s.mark)}`);
        manifest.push({ ...s, file: `${s.name}.png`, mark });
        console.log(`  ${rel(file)}${mark ? `  mark ${JSON.stringify(mark)}` : ''}`);
      }
      writeFileSync(join(imageDir, 'shots.json'), JSON.stringify({ scene: name, size: info.size, shots: manifest }, null, 2) + '\n');
    }

    // Video and poster
    if (!opts.shots && info.clip) {
      mkdirSync(videoDir, { recursive: true });
      const bin = findFfmpeg();
      const outs = [];
      const vp9 = ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', '0', '-crf', String(cfg.crf),
        '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2'];
      if (cfg.formats.includes('webm')) {
        outs.push({ file: join(videoDir, 'clip.webm'), args: vp9 });
        if (cfg.mobile) {
          outs.push({ file: join(videoDir, 'clip-mobile.webm'), args: ['-vf', `scale=${cfg.mobile}:-2:flags=lanczos`, ...vp9] });
        }
      }
      if (cfg.formats.includes('mp4')) {
        if (!hasEncoder(bin, 'libx264')) throw new Error(`fauxui: ${bin} has no libx264; install a full ffmpeg or drop 'mp4' from formats`);
        outs.push({
          file: join(videoDir, 'clip.mp4'),
          args: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow', '-tune', 'stillimage', '-movflags', '+faststart'],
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
      await seek(info.poster);
      const poster = join(imageDir, 'poster.png');
      await page.screenshot({ path: poster });
      console.log(`  ${rel(poster)}`);
    }
    if (errors.length) console.warn(`  page errors: ${errors.join('; ')}`);
  } finally {
    await browser?.close();
    server.close();
  }
}

/** Box around the elements matching sel (string or array), in percent of the frame. */
function measure(page, sel, pad, size) {
  return page.evaluate(
    ({ sel, pad, W, H }) => {
      const els = [].concat(sel).flatMap((q) => [...document.querySelectorAll(q)]).filter((e) => e.getClientRects().length);
      if (!els.length) return null;
      const rs = els.map((e) => e.getBoundingClientRect());
      let x0 = Math.min(...rs.map((r) => r.left)) - pad;
      let y0 = Math.min(...rs.map((r) => r.top)) - pad;
      let x1 = Math.max(...rs.map((r) => r.right)) + pad;
      let y1 = Math.max(...rs.map((r) => r.bottom)) + pad;
      [x0, y0, x1, y1] = [Math.max(2, x0), Math.max(2, y0), Math.min(W - 2, x1), Math.min(H - 2, y1)];
      const f = (v, d) => Math.round((v / d) * 1000) / 10;
      return { x: f(x0, W), y: f(y0, H), w: f(x1 - x0, W), h: f(y1 - y0, H) };
    },
    { sel, pad, W: size.w, H: size.h },
  );
}
