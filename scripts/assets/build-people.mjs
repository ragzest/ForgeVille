#!/usr/bin/env node
/**
 * Builds the office people from the Microsoft Rocketbox avatar library (MIT):
 * one small GLB per person and one GLB of motion clips per body type.
 *
 * Needs a checkout of https://github.com/microsoft/Microsoft-Rocketbox (about
 * 27 GB; a shallow clone is fine) and a few tools that are not app
 * dependencies:
 *
 *   npm i --no-save fbx2gltf @gltf-transform/core @gltf-transform/extensions \
 *     @gltf-transform/functions meshoptimizer sharp
 *   ROCKETBOX=/path/to/Microsoft-Rocketbox node scripts/assets/build-people.mjs
 *
 * Output goes to public/assets/people/. What each person or clip is, and where
 * it came from, is listed in public/assets/CREDITS.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { CLIPS, PEOPLE } from './people.config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'assets', 'people');
const ROCKETBOX = process.env.ROCKETBOX;
if (!ROCKETBOX) throw new Error('Set ROCKETBOX to a Microsoft-Rocketbox checkout.');
const FBX2GLTF = createRequire(import.meta.url).resolve(`fbx2gltf/bin/${process.platform === 'darwin' ? 'Darwin' : 'Linux'}/FBX2glTF`);
const TEXTURE_SIZE = Number(process.env.TEXTURE_SIZE || 768);
/** Faces get more pixels than clothes: they are what a close look lands on. */
const HEAD_SIZE = Number(process.env.HEAD_SIZE || 1024);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await MeshoptEncoder.ready;
const work = mkdtempSync(join(tmpdir(), 'people-'));
mkdirSync(OUT, { recursive: true });

function convert(fbx, name) {
  const out = join(work, name);
  execFileSync(FBX2GLTF, ['-b', '--pbr-metallic-roughness', '-i', fbx, '-o', out], { stdio: 'pipe' });
  return `${out}.glb`;
}

/** Decodes an uncompressed (type 2) TGA, the only kind Rocketbox ships. */
function readTga(file) {
  const b = readFileSync(file);
  const idLength = b[0];
  if (b[2] !== 2) throw new Error(`${file}: only uncompressed TGA is supported`);
  const width = b.readUInt16LE(12);
  const height = b.readUInt16LE(14);
  const channels = b[16] / 8;
  const topDown = (b[17] & 0x20) !== 0;
  const pixels = Buffer.alloc(width * height * channels);
  const start = 18 + idLength;
  for (let y = 0; y < height; y++) {
    const row = topDown ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const s = start + (y * width + x) * channels;
      const d = (row * width + x) * channels;
      pixels[d] = b[s + 2];
      pixels[d + 1] = b[s + 1];
      pixels[d + 2] = b[s];
      if (channels === 4) pixels[d + 3] = b[s + 3];
    }
  }
  return sharp(pixels, { raw: { width, height, channels } });
}

async function webp(image, { size = TEXTURE_SIZE, quality = 75, alpha = false } = {}) {
  let img = image.resize(size, size, { kernel: 'lanczos3' });
  if (!alpha) img = img.removeAlpha();
  return img.webp({ quality, alphaQuality: 90, effort: 6 }).toBuffer();
}

/** Specular maps are bright where skin and cloth shine; roughness is the inverse. */
async function roughnessFromSpecular(file) {
  const grey = await readTga(file).resize(512, 512).greyscale().raw().toBuffer();
  const out = Buffer.alloc(512 * 512 * 3);
  for (let i = 0; i < grey.length; i++) {
    const rough = Math.round(255 * Math.min(1, Math.max(0.35, 1 - (grey[i] / 255) * 0.9)));
    out[i * 3] = 255;
    out[i * 3 + 1] = rough;
    out[i * 3 + 2] = 0;
  }
  return sharp(out, { raw: { width: 512, height: 512, channels: 3 } }).webp({ quality: 80 }).toBuffer();
}

function texture(doc, name, buffer) {
  return doc.createTexture(name).setImage(buffer).setMimeType('image/webp');
}

/**
 * The body's UV islands: groups of triangles joined by shared corners. Each
 * garment is painted as its own islands, so an island is a garment (or a
 * piece of one, plus any skin that shares it).
 */
function uvIslands(doc, part) {
  const islands = [];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (!prim.getMaterial()?.getName().endsWith(`_${part}`)) continue;
      const uvs = prim.getAttribute('TEXCOORD_0');
      const index = prim.getIndices().getArray();
      const parent = Array.from({ length: uvs.getCount() }, (_, i) => i);
      const find = (i) => {
        while (parent[i] !== i) i = parent[i] = parent[parent[i]];
        return i;
      };
      for (let t = 0; t < index.length; t += 3) {
        parent[find(index[t + 1])] = find(index[t]);
        parent[find(index[t + 2])] = find(index[t]);
      }
      const groups = new Map();
      for (let t = 0; t < index.length; t += 3) {
        const root = find(index[t]);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root).push([0, 1, 2].map((k) => uvs.getElement(index[t + k], [0, 0])));
      }
      islands.push(...groups.values());
    }
  }
  return islands;
}

const inside = ([x, y], [a, b, c]) => {
  const e = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const d0 = e(a, b);
  const d1 = e(b, c);
  const d2 = e(c, a);
  return (d0 >= 0 && d1 >= 0 && d2 >= 0) || (d0 <= 0 && d1 <= 0 && d2 <= 0);
};

/** Marks the texture pixels of the islands under the given UV points, or of every island. */
function islandMask(islands, points, size) {
  const mask = new Uint8Array(size * size);
  for (const island of islands) {
    if (points !== 'all' && !points.some((pt) => island.some((tri) => inside(pt, tri)))) continue;
    for (const tri of island) fillTriangle(mask, size, tri.map(([u, v]) => [u * size, v * size]));
  }
  return mask;
}

/** Fills a triangle given in pixels, grown by about a pixel so islands keep no unpainted seam. */
function fillTriangle(mask, size, [a, b, c]) {
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 1);
  const maxX = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 1);
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 1);
  const maxY = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + 1);
  const edge = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const area = edge(a, b, c[0], c[1]);
  if (area === 0) return;
  // Signed distance (in pixels) a point may sit outside each edge.
  const grow = [[b, c], [c, a], [a, b]].map(([p, q]) => (1.5 * Math.hypot(q[0] - p[0], q[1] - p[1])) / Math.abs(area));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = edge(b, c, x + 0.5, y + 0.5) / area;
      const w1 = edge(c, a, x + 0.5, y + 0.5) / area;
      const w2 = edge(a, b, x + 0.5, y + 0.5) / area;
      if (w0 >= -grow[0] && w1 >= -grow[1] && w2 >= -grow[2]) mask[y * size + x] = 1;
    }
  }
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Repaints garments in fresh colours, in rule order: a pixel an earlier rule
 * took is left alone by later ones. A rule names the garment by UV points on
 * its islands (`at`); within them, only pixels near the garment's own colour
 * change, so skin, undershirts, prints' highlights, buttons and belts keep
 * theirs. Each pixel keeps its shading (folds, weave, seams) as brightness.
 */
async function recolor(doc, part, image, rules) {
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const size = info.width;
  const ch = info.channels;
  const islands = uvIslands(doc, part);
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const src = Buffer.from(data);
  const pixel = (p) => [src[p * ch] / 255, src[p * ch + 1] / 255, src[p * ch + 2] / 255];
  const taken = new Float32Array(size * size);
  for (const rule of rules) {
    const area = islandMask(islands, rule.all ? 'all' : rule.at, size);
    // The garment's colour: the median of the pixels right around its first point.
    const [u, v] = rule.at[0];
    const near = [[], [], []];
    const r0 = Math.round(size * 0.02);
    for (let y = -r0; y <= r0; y++) {
      for (let x = -r0; x <= r0; x++) {
        const px = Math.min(size - 1, Math.max(0, Math.round(u * size) + x));
        const py = Math.min(size - 1, Math.max(0, Math.round(v * size) + y));
        pixel(py * size + px).forEach((c, k) => near[k].push(c));
      }
    }
    const from = near.map((c) => c.sort((x, y) => x - y)[Math.floor(c.length / 2)]);
    const tol = rule.tol ?? 0.35;
    const picked = [];
    for (let p = 0; p < size * size; p++) {
      if (!area[p]) continue;
      const px = pixel(p);
      const l = lum(...px);
      const w = (1 - smooth(tol * 0.6, tol, Math.hypot(...px.map((c, k) => c - from[k])))) * (1 - taken[p]);
      if (w > 0) picked.push([p, l, w]);
    }
    const sorted = picked.map(([, l]) => l).sort((x, y) => x - y);
    const median = Math.max(0.02, sorted[Math.floor(sorted.length / 2)] ?? 0.5);
    const target = hex(rule.to);
    const contrast = rule.contrast ?? 1;
    for (const [p, l, w] of picked) {
      taken[p] += w;
      const k = Math.max(0, 1 + (l / median - 1) * contrast);
      for (let c = 0; c < 3; c++) data[p * ch + c] = Math.round(data[p * ch + c] * (1 - w) + 255 * Math.min(1, target[c] * k) * w);
    }
  }
  return sharp(data, { raw: { width: size, height: size, channels: ch } });
}

async function buildPerson(person) {
  const base = join(ROCKETBOX, 'Assets', 'Avatars', person.folder);
  const name = person.folder.split('/').pop();
  const doc = await io.read(convert(join(base, 'Export', `${name}.fbx`), person.id));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const tex = (file) => join(base, 'Textures', `${person.code}_${file}.tga`);
  for (const material of doc.getRoot().listMaterials()) {
    const part = material.getName().replace(`${person.code}_`, '');
    for (const t of [material.getBaseColorTexture(), material.getNormalTexture(), material.getMetallicRoughnessTexture()]) t?.dispose();
    material.setMetallicFactor(0).setRoughnessFactor(1).setEmissiveFactor([0, 0, 0]);
    if (part === 'opacity') {
      if (!existsSync(tex('opacity_color'))) continue;
      // Eyelashes and hair cards: colour plus a cut-out alpha.
      material.setBaseColorTexture(texture(doc, `${person.id}-opacity`, await webp(readTga(tex('opacity_color')), { size: 512, alpha: true })));
      material.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true).setRoughnessFactor(0.7);
      continue;
    }
    if (part === 'glasses') {
      // Lenses and frames in one see-through map.
      material.setBaseColorTexture(
        texture(
          doc,
          `${person.id}-glasses`,
          await webp(readTga(tex('glasses_opacity_color')), {
            size: 256,
            alpha: true,
          }),
        ),
      );
      material.setAlphaMode('BLEND').setRoughnessFactor(0.15);
      continue;
    }
    const size = part === 'head' ? HEAD_SIZE : TEXTURE_SIZE;
    let color = readTga(tex(`${part}_color`));
    if (part === 'body' && person.recolor) color = await recolor(doc, part, color, person.recolor);
    material.setBaseColorTexture(texture(doc, `${person.id}-${part}`, await webp(color, { size, quality: part === 'head' ? 80 : 75 })));
    if (existsSync(tex(`${part}_normal`))) {
      material.setNormalTexture(texture(doc, `${person.id}-${part}-normal`, await webp(readTga(tex(`${part}_normal`)), { size, quality: 85 })));
    }
    if (existsSync(tex(`${part}_specular`))) {
      material.setMetallicRoughnessTexture(texture(doc, `${person.id}-${part}-rough`, await roughnessFromSpecular(tex(`${part}_specular`))));
    }
  }
  for (const animation of doc.getRoot().listAnimations()) animation.dispose();
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = join(OUT, `${person.id}.glb`);
  await io.write(file, doc);
  return file;
}

/** Bones whose position may move; every other bone only turns, keeping the avatar's own proportions. */
const MOVING = new Set(['Bip01', 'Bip01 Pelvis']);

/** Copies one converted clip into `target`, trimmed, with the root held in place. */
function addClip(target, source, clip) {
  const nodes = new Map(target.getRoot().listNodes().map((n) => [n.getName(), n]));
  const [animation] = source.getRoot().listAnimations();
  const out = target.createAnimation(clip.name);
  const buffer = target.getRoot().listBuffers()[0];
  for (const channel of animation.listChannels()) {
    const path = channel.getTargetPath();
    const name = channel.getTargetNode()?.getName();
    const node = name ? nodes.get(name) : undefined;
    if (!node || name.endsWith('Nub') || name.endsWith('Footsteps') || path === 'scale' || (path === 'translation' && !MOVING.has(name))) continue;
    const sampler = channel.getSampler();
    const times = sampler.getInput().getArray();
    const values = sampler.getOutput().getArray();
    const size = sampler.getOutput().getElementSize();
    const from = clip.from ?? 0;
    const to = clip.to ?? Infinity;
    const keep = [];
    for (let i = 0; i < times.length; i++) if (times[i] >= from && times[i] <= to) keep.push(i);
    const t = new Float32Array(keep.map((i) => times[i] - from));
    const v = new Float32Array(keep.length * size);
    keep.forEach((k, j) => {
      for (let c = 0; c < size; c++) v[j * size + c] = values[k * size + c];
    });
    if (path === 'translation' && name === 'Bip01' && clip.inPlace) {
      // Walk clips travel; the game moves the person, so pin the root's x and z.
      for (let j = 1; j < keep.length; j++) {
        v[j * 3] = v[0];
        v[j * 3 + 2] = v[2];
      }
    }
    const input = target.createAccessor().setType('SCALAR').setArray(t).setBuffer(buffer);
    const output = target.createAccessor().setType(size === 4 ? 'VEC4' : 'VEC3').setArray(v).setBuffer(buffer);
    const s = target.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
    out.addSampler(s).addChannel(target.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
  }
  // FBX2glTF leaves out bones that hold still and bakes their pose into the
  // node instead. Add those as one-key tracks, or a bone would keep whatever
  // the previous clip left it at (or the avatar's T-pose).
  const animated = new Set(out.listChannels().filter((c) => c.getTargetPath() === 'rotation').map((c) => c.getTargetNode()?.getName()));
  for (const bone of source.getRoot().listNodes()) {
    const name = bone.getName();
    const node = nodes.get(name);
    // End markers ("Nub") and the footstep helper exist only in the clip skeletons, not in the people.
    if (!node || !name.startsWith('Bip01') || name.endsWith('Nub') || name.endsWith('Footsteps') || animated.has(name)) continue;
    const input = target.createAccessor().setType('SCALAR').setArray(new Float32Array([0])).setBuffer(buffer);
    const output = target.createAccessor().setType('VEC4').setArray(new Float32Array(bone.getRotation())).setBuffer(buffer);
    const s = target.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('STEP');
    out.addSampler(s).addChannel(target.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(s));
  }
}

async function buildClips(body) {
  const dir = (variant) => join(ROCKETBOX, 'Assets', 'Animations', `all_animations_max_motextr_${variant}`);
  let doc = null;
  for (const clip of CLIPS) {
    // A clip one body type lacks borrows the other's (`borrow`): both share the Biped skeleton, and only rotations are copied.
    const from = clip.borrow?.[body] ?? body;
    const fbx = join(dir(clip.variant ?? 'static'), `${from}_${clip.file}.max.fbx`);
    const source = await io.read(convert(fbx, `${body}-${clip.name}`));
    if (!doc) {
      doc = source;
      // Keep the skeleton, drop the source take; clips are added below.
      for (const animation of doc.getRoot().listAnimations()) animation.setName('__source');
    }
    addClip(doc, source, clip);
  }
  const source = doc.getRoot().listAnimations().find((a) => a.getName() === '__source');
  for (const sampler of source?.listSamplers() ?? []) {
    sampler.getInput()?.dispose();
    sampler.getOutput()?.dispose();
    sampler.dispose();
  }
  source?.dispose();
  for (const mesh of doc.getRoot().listMeshes()) mesh.dispose();
  await doc.transform(resample({ tolerance: 1e-3 }), prune({ keepLeaves: true }), dedup());
  // Rotations as normalised 16-bit integers (allowed by glTF for animation output): half the size, no visible loss.
  for (const animation of doc.getRoot().listAnimations()) {
    for (const sampler of animation.listSamplers()) {
      const output = sampler.getOutput();
      if (output.getType() !== 'VEC4' || output.getComponentType() !== 5126) continue;
      const src = output.getArray();
      const dst = new Int16Array(src.length);
      for (let i = 0; i < src.length; i++) dst[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 32767);
      output.setArray(dst).setNormalized(true);
    }
  }
  await doc.transform(dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = join(OUT, `clips-${body}.glb`);
  await io.write(file, doc);
  return file;
}

const kb = (file) => `${Math.round(statSync(file).size / 1024)} kB`;
const only = process.argv.slice(2);
for (const person of PEOPLE) {
  if (only.length && !only.includes(person.id) && !only.includes('people')) continue;
  console.log(person.id, kb(await buildPerson(person)));
}
for (const body of ['m', 'f']) {
  if (only.length && !only.includes('clips')) continue;
  console.log(`clips-${body}`, kb(await buildClips(body)));
}
