# fauxui — rules for agents

- fauxui is a domain-agnostic recorder. Keep product content out of this repo: no real app UIs, scenes, texts, brand assets,
  or domain rules (medical, legal…). Those live in each product's own repo, which uses fauxui as a package.
  The only scenes here are made-up examples (`examples/`).
- Public repo, closed to contributions (see CONTRIBUTING.md). Issues, PRs and wiki are off.
- Keep dependencies minimal: Playwright + ffmpeg. New libraries only for a clear need (e.g. three.js for strong 3D angles).
- Scenes are deterministic: every frame is a function of `t`. No CSS transitions, timers, `Date.now()` or unseeded randomness.
- After changes run `npm run example` and look at the stills in `examples/tasks/out/add-task/`.
- English for code, comments and docs.
