// Shrinks a Poly Haven glTF into a small GLB for `public/assets/`.
//
//   node scripts/assets/build-model.mjs <in.gltf> <out.glb> [triangle ratio = 0.15] [texture px = 512] [max error = 0.01]
//
// Simplifies the meshes with meshoptimizer, resizes textures to WebP, and
// meshopt-compresses the result (drei's useGLTF decodes it). Tools are not app
// dependencies: `npm i --no-save @gltf-transform/core @gltf-transform/extensions
// @gltf-transform/functions meshoptimizer sharp`.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [input, output, ratio = '0.15', px = '512', error = '0.01'] = process.argv.slice(2);
if (!input || !output) throw new Error('usage: build-model.mjs <in.gltf> <out.glb> [ratio] [px]');
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const count = () =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);
const before = count();
await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratio), error: Number(error), lockBorder: false }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [Number(px), Number(px)], quality: 80 }),
  prune(),
  dedup(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(output, doc);
console.log(JSON.stringify({ output, trianglesBefore: before, trianglesAfter: count() }));
