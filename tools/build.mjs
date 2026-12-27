// 產生 vendor/three-kit.js。只有升級 Three.js 或要多用它的功能時才需要重跑：node tools/build.mjs
import { build } from 'esbuild';
import fs from 'node:fs';
const v = JSON.parse(fs.readFileSync('node_modules/three/package.json', 'utf8')).version;
await build({ entryPoints: ['tools/three-kit.entry.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'vendor/three-kit.js', banner: { js: `/* three.js ${v} (MIT) https://threejs.org/license — tree-shaken by tools/build.mjs */` }, legalComments: 'none' });
console.log('vendor/three-kit.js', (fs.statSync('vendor/three-kit.js').size / 1024).toFixed(0) + ' KB');
