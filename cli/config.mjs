// Project config: fauxui.config.mjs in the current folder (or --config <file>).
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const defaults = {
  /** Folder served as the site root; stage page and scenes live inside it. Relative to the config file. */
  root: '.',
  /** Stage page, relative to root. */
  stage: 'stage.html',
  /** Output folders; {scene} is the scene name (or --name). Relative to the config file. */
  output: { video: 'out/{scene}', images: 'out/{scene}' },
  /** Device pixel ratio of the capture: 800×500 CSS px at 2 → 1600×1000. */
  dpr: 2,
  fps: 30,
  /** Video formats: 'webm' (VP9) and 'mp4' (H.264, needs an ffmpeg build with libx264). */
  formats: ['webm'],
  /** Width of the extra small clip for phones (clip-mobile.webm); false to skip. */
  mobile: 800,
  /** VP9 quality: lower is better and bigger. Flat UI usually looks fine at 30–36. */
  crf: 32,
};

export async function loadConfig(file) {
  const path = resolve(file ?? 'fauxui.config.mjs');
  const base = dirname(path);
  let user = {};
  if (existsSync(path)) user = (await import(pathToFileURL(path).href)).default ?? {};
  else if (file) throw new Error(`fauxui: config not found: ${path}`);
  const cfg = { ...defaults, ...user, output: { ...defaults.output, ...user.output } };
  cfg.base = base;
  cfg.root = resolve(base, cfg.root);
  return cfg;
}
