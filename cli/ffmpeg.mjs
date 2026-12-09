// Finds an ffmpeg binary: $FFMPEG, then ffmpeg on PATH, then the one Playwright downloads
// (npx playwright install ffmpeg; it has VP9 but no H.264).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const works = (bin) => spawnSync(bin, ['-hide_banner', '-version'], { stdio: 'ignore' }).status === 0;

function playwrightCaches() {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) return [process.env.PLAYWRIGHT_BROWSERS_PATH];
  if (process.platform === 'win32') return [join(process.env.LOCALAPPDATA || '', 'ms-playwright')];
  if (process.platform === 'darwin') return [join(homedir(), 'Library/Caches/ms-playwright')];
  return [join(homedir(), '.cache/ms-playwright')];
}

export function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  if (works('ffmpeg')) return 'ffmpeg';
  for (const base of playwrightCaches()) {
    if (!existsSync(base)) continue;
    for (const dir of readdirSync(base).filter((d) => d.startsWith('ffmpeg')).sort().reverse()) {
      const exe = readdirSync(join(base, dir)).find((f) => /^ffmpeg/.test(f));
      if (exe) return join(base, dir, exe);
    }
  }
  throw new Error('fauxui: ffmpeg not found. Install ffmpeg, set FFMPEG=<path>, or run: npx playwright install ffmpeg');
}

export function hasEncoder(bin, name) {
  const out = spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '';
  return new RegExp(`\\s${name}\\s`).test(out);
}
