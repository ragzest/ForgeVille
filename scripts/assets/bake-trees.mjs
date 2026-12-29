// Bakes a Poly Haven tree into a billboard strip for `src/world/trees.ts`.
//
//   node scripts/assets/bake-trees.mjs <dir with the model's 1k glTF> <asset id> [out.webp]
//
// Download the 1k glTF (saved as <id>.gltf) and its files from https://api.polyhaven.com/files/<id>
// first. Needs Playwright's Chromium and, for the WebP step, `npm i --no-save sharp`.
// Prints the numbers to copy into TREE_SPECIES.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const [modelDir, id, out = `public/assets/trees/${id}.webp`] = process.argv.slice(2);
if (!modelDir || !id) throw new Error('usage: bake-trees.mjs <model dir> <asset id> [out.webp]');
const FRAMES = 4;
const SIZE = 512;
const ELEVATION = 8;

const page = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
window.bake = async (url, frames, size, elevationDeg) => {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xc8dcf0, 0x6a5a40, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
  scene.add(sun);
  const tree = (await new GLTFLoader().loadAsync(url)).scene;
  scene.add(tree);
  tree.traverse((o) => { if (o.material) { o.material.alphaTest = 0.4; o.material.transparent = false; } });
  const box = new THREE.Box3().setFromObject(tree);
  const s = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const half = (Math.max(s.y, Math.hypot(s.x, s.z)) / 2) * 1.02;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 1000);
  const atlas = document.createElement('canvas');
  atlas.width = size * frames;
  atlas.height = size;
  const ctx = atlas.getContext('2d');
  const el = THREE.MathUtils.degToRad(elevationDeg);
  for (let f = 0; f < frames; f++) {
    const az = (f / frames) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    cam.position.copy(c).addScaledVector(dir, 200);
    cam.lookAt(c);
    // Sun from the viewer's upper left, so every view is lit the same way.
    const left = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    sun.position.copy(c).addScaledVector(dir, 50).addScaledVector(left, 40).add(new THREE.Vector3(0, 60, 0));
    sun.target.position.copy(c);
    sun.target.updateMatrixWorld();
    renderer.render(scene, cam);
    ctx.drawImage(renderer.domElement, f * size, 0);
  }
  return { png: atlas.toDataURL('image/png'), height: s.y, frameMetres: 2 * half, groundFrac: (box.min.y - (c.y - half)) / (2 * half) };
};
window.ready = true;
</script>`;

const roots = { '/three/': resolve('node_modules/three') + '/', '/model/': resolve(modelDir) + '/' };
const types = { '.js': 'text/javascript', '.gltf': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(page);
    return;
  }
  const prefix = Object.keys(roots).find((p) => url.startsWith(p));
  const file = prefix ? join(roots[prefix], url.slice(prefix.length)) : null;
  if (!file || !file.startsWith(roots[prefix])) {
    res.writeHead(404).end();
    return;
  }
  try {
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const { port } = server.address();

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const tab = await browser.newPage();
await tab.goto(`http://localhost:${String(port)}/`);
await tab.waitForFunction(() => window.ready);
const r = await tab.evaluate(([u, f, s, e]) => window.bake(u, f, s, e), [`/model/${id}.gltf`, FRAMES, SIZE, ELEVATION]);
await browser.close();
server.close();

const sharp = (await import('sharp')).default;
const png = Buffer.from(r.png.split(',')[1], 'base64');
const info = await sharp(png).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(out);
console.log(JSON.stringify({ id, frames: FRAMES, frameMetres: +r.frameMetres.toFixed(3), height: +r.height.toFixed(3), groundFrac: +r.groundFrac.toFixed(4), bytes: info.size }));
