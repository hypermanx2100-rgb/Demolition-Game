import { copyFile, mkdir } from 'node:fs/promises';

const assets = [
  'index.html', 'style.css', 'main.js', 'art.js', 'burst.js', 'sound.js', 'foley.js', 'patchboard.js', 'bench.js',
  'shapes.js', 'fracture.js', 'tower.js', 'physics.js', 'run.js',
  'manifest.webmanifest', 'plunger-icon.png',
];
const output = new URL('./dist/', import.meta.url);
await mkdir(output, {recursive:true});
await Promise.all(assets.map(name =>
  copyFile(new URL(name, import.meta.url), new URL(name, output))
));
