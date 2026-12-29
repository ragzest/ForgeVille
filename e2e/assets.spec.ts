import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// Checks the shipped model files themselves; no browser needed.
const ROOT = join(import.meta.dirname, '../public/assets');

function glbs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return glbs(path);
    return e.name.endsWith('.glb') ? [path] : [];
  });
}

/** The JSON chunk of a binary glTF: a 12-byte header, then the chunk's length and type. */
function extensionsUsed(path: string): string[] {
  const bytes = readFileSync(path);
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8')) as { extensionsUsed?: string[] };
  return json.extensionsUsed ?? [];
}

test('models use plain glass and need no Draco decoder', () => {
  const files = glbs(ROOT);
  expect(files.length).toBeGreaterThan(5);
  for (const file of files) {
    const used = extensionsUsed(file);
    // three.js draws the whole scene again for any transmissive material, which
    // doubled the draw calls once; glass must be a plain alpha blend.
    expect(used, file).not.toContain('KHR_materials_transmission');
    // useGLTF is called without Draco, so nothing is fetched from a CDN.
    expect(used, file).not.toContain('KHR_draco_mesh_compression');
  }
});
