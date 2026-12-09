// Example project: a made-up to-do app. Run from this folder:
//   npx fauxui serve            → http://localhost:4410/?scene=add-task&play
//   npx fauxui record add-task  → out/add-task/
export default {
  root: '.',
  stage: 'stage.html',
  output: { video: 'out/{scene}', images: 'out/{scene}' },
  formats: ['webm'],
  mobile: 800,
};
