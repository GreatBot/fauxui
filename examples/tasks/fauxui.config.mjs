// Example project: a made-up to-do app. Run from this folder:
//   npx fauxui serve                          → preview URLs
//   npx fauxui record add-task                → out/add-task/<variant>/ for every variant below
//   npx fauxui record add-task --variant ios  → only variants whose name contains "ios"
export default {
  root: '.',
  stage: 'stage.html',
  output: { video: 'out/{scene}', images: 'out/{scene}' },
  formats: ['webm'],
  mobile: 800,
  // One scene, four devices. A matrix form is also possible: { device: [...], theme: ['light', 'dark'] }.
  variants: [
    { device: 'laptop', aspect: '16:10', zoom: 'on' },
    { device: 'tablet', aspect: '4:3', scale: 1.3, tilt: 'left', motion: 'float', padding: 0.06 },
    { device: 'phone-ios', aspect: '4:5', zoom: 'on' },
    { device: 'phone-android', aspect: '9:16', theme: 'dark', locale: 'ru' },
  ],
};
