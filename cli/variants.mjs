// Variants: how one scene is rendered — device, canvas aspect, theme, locale, tilt, motion, zoom…
//
//   variants: undefined                    → one bare variant (the scene as is)
//   variants: [{ device: 'phone-ios' }, …] → exactly these
//   variants: { device: ['laptop', 'phone-ios'], theme: ['light', 'dark'] }
//                                          → every combination (a matrix); plain values apply to all
//   variants: { matrix: {…}, plus: [{…}] } → a matrix plus extra variants
//
// Each variant gets a name for its output folder: `name`, or its values joined with "-" (aspect 4:5 → 4x5).

const NAME_KEYS = ['device', 'orientation', 'aspect', 'tilt', 'motion', 'theme', 'locale', 'zoom'];

function product(obj) {
  let out = [{}];
  for (const [k, val] of Object.entries(obj)) {
    const vals = Array.isArray(val) ? val : [val];
    out = out.flatMap((o) => vals.map((x) => ({ ...o, [k]: x })));
  }
  return out;
}

export function expandVariants(spec) {
  if (!spec) return [{}];
  if (Array.isArray(spec)) return spec.length ? spec : [{}];
  if (spec.matrix || spec.plus) return [...(spec.matrix ? product(spec.matrix) : []), ...(spec.plus ?? [])];
  return product(spec);
}

export function variantName(v) {
  if (v.name) return v.name;
  return NAME_KEYS.filter((k) => v[k] !== undefined && v[k] !== false && v[k] !== 'none')
    .map((k) => (k === 'zoom' ? 'zoom' : String(v[k]).replace(':', 'x').replace(',', '_')))
    .join('-');
}
