#!/usr/bin/env node
// fauxui record <scene[,scene…]> [--shots | --clip | --stills 1,3.5] [--variant <part>] [--name <out>] [--config <file>]
// fauxui serve [port] [--config <file>]
import { loadConfig } from '../cli/config.mjs';
import { record } from '../cli/record.mjs';
import { serve } from '../cli/serve.mjs';
import { expandVariants, variantName } from '../cli/variants.mjs';

const args = process.argv.slice(2);
const takesValue = ['--name', '--config', '--variant', '--stills'];
const flag = (f) => args.includes(f);
const value = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const positional = args.filter((a, i) => !a.startsWith('--') && !takesValue.includes(args[i - 1]));
const [cmd, arg] = positional;

const usage = `fauxui — simplified-UI clips and screenshots in device frames, recorded frame by frame

  fauxui record <scene[,scene…]>   video, poster and stills for every variant in the config
      --shots | --clip              only stills | only video
      --stills 1,3.5,7              quick review frames at these times (still-<t>.png), nothing else
      --variant <part>              only variants whose name contains <part>
      --name <out>                  output name instead of the scene name
  fauxui serve [port]               preview server (default 4410), prints preview links

  --config <file>                   default: fauxui.config.mjs in the current folder`;

try {
  const cfg = await loadConfig(value('--config'));
  if (cmd === 'record' && arg) {
    const stills = value('--stills')?.split(',').map(Number).filter((x) => !Number.isNaN(x));
    for (const scene of arg.split(',')) {
      console.log(scene);
      await record(cfg, scene, { shots: flag('--shots'), clip: flag('--clip'), name: value('--name'), variant: value('--variant'), stills });
    }
  } else if (cmd === 'serve') {
    const port = Number(arg) || 4410;
    await serve(cfg.root, port, { index: cfg.stage });
    const stage = '/' + cfg.stage.replaceAll('\\', '/');
    console.log(`Scene alone:   http://localhost:${port}/?scene=<scene>&play        (freeze a frame: &t=3.5)`);
    for (const v of expandVariants(cfg.variants)) {
      const q = new URLSearchParams({ stage, scene: '<scene>' });
      for (const [k, val] of Object.entries(v)) if (k !== 'name' && val !== undefined && val !== false) q.set(k, String(val));
      console.log(`${(variantName(v) || 'bare').padEnd(14)} http://localhost:${port}/@fauxui/compose.html?${q.toString().replace('%3Cscene%3E', '<scene>')}&play`);
    }
  } else {
    console.log(usage);
    process.exitCode = cmd ? 1 : 0;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
