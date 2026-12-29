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
const TEXTURE_SIZE = 1024;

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

async function webp(image, { size = TEXTURE_SIZE, quality = 82, alpha = false } = {}) {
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
      material.setBaseColorTexture(texture(doc, `${person.id}-glasses`, await webp(readTga(tex('glasses_opacity_color')), { size: 256, alpha: true })));
      material.setAlphaMode('BLEND').setRoughnessFactor(0.15);
      continue;
    }
    material.setBaseColorTexture(texture(doc, `${person.id}-${part}`, await webp(readTga(tex(`${part}_color`)))));
    if (existsSync(tex(`${part}_normal`))) {
      material.setNormalTexture(texture(doc, `${person.id}-${part}-normal`, await webp(readTga(tex(`${part}_normal`)), { quality: 90 })));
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
    const fbx = join(dir(clip.variant ?? 'static'), `${body}_${clip.file}.max.fbx`);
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
