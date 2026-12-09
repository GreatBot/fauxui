#!/usr/bin/env node
// fauxui record <scene> [--shots | --clip] [--name <out>] [--config <file>]
// fauxui serve [port] [--config <file>]
import { loadConfig } from '../cli/config.mjs';
import { record } from '../cli/record.mjs';
import { serve } from '../cli/serve.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const value = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const positional = args.filter((a, i) => !a.startsWith('--') && !['--name', '--config'].includes(args[i - 1]));
const [cmd, arg] = positional;

const usage = `fauxui — simplified-UI clips and screenshots, recorded frame by frame

  fauxui record <scene> [--shots | --clip] [--name <out>] [--config <file>]
  fauxui serve [port] [--config <file>]

Preview: http://localhost:4410/?scene=<scene>&play   freeze a frame: &t=3.5`;

try {
  const cfg = await loadConfig(value('--config'));
  if (cmd === 'record' && arg) {
    for (const scene of arg.split(',')) {
      console.log(scene);
      await record(cfg, scene, { shots: flag('--shots'), clip: flag('--clip'), name: value('--name') });
    }
  } else if (cmd === 'serve') {
    const port = Number(arg) || 4410;
    await serve(cfg.root, port, { index: cfg.stage });
    console.log(`http://localhost:${port}/?scene=<scene>&play`);
  } else {
    console.log(usage);
    process.exitCode = cmd ? 1 : 0;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
