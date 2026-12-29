import { Group, Matrix4, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { vacantDesks } from './deskViews.ts';
import { GLOW_LAYER, glowIntensity, glowLayerWhen, onGlowLayer } from './glow.ts';
import { batchParts, partMatrix, type Part } from './instancing.ts';
import { DESK, DESK_SLOTS, QA_STATIONS } from './layout.ts';
import { MATERIALS, surface, themeMaterials } from './materials.ts';
import { chairParts, chairPlacements, deskFrameParts, floorProps, keyboardPlacements, monitorPlacements } from './props.ts';
import { FLOORS } from './building.ts';

/** Indexing that fails the test instead of returning undefined. */
function at<T>(items: readonly T[], i: number): T {
  const item = items[i];
  if (item === undefined) throw new Error(`No item ${String(i)}`);
  return item;
}

const materials = themeMaterials(at(FLOORS, 0).theme);

/** Where a part ends up when nested the old way: group (position, rotation, scale) > mesh. */
function nestedWorld(position: [number, number, number], rotationY: number, scale: number, part: Part): Matrix4 {
  const group = new Group();
  group.position.set(...position);
  group.rotation.y = rotationY;
  group.scale.setScalar(scale);
  const mesh = new Mesh();
  mesh.applyMatrix4(partMatrix(part));
  group.add(mesh);
  group.updateMatrixWorld(true);
  return mesh.matrixWorld;
}

function expectMatrixClose(a: Matrix4, b: Matrix4) {
  a.elements.forEach((v, i) => {
    expect(v).toBeCloseTo(at(b.elements, i), 6);
  });
}

describe('batchParts', () => {
  it('puts each part where the nested meshes used to be', () => {
    const parts: Part[] = [
      { material: surface('#123456'), position: [0, 0.8, 0.23], scale: [0.5, 0.56, 0.08] },
      { geometry: 'blob', material: surface('#654321'), position: [0.1, 1.5, 0.05], scale: [0.5, 0.55, 0.5], rotation: [0, 3, 0] },
    ];
    const placement = { position: [-8, 0, 6.65] as [number, number, number], rotationY: 2.1, scale: 1.16 };
    const batches = batchParts([{ placement, parts }], true);
    expect(batches).toHaveLength(2);
    batches.forEach((batch, i) => {
      expectMatrixClose(at(batch.matrices, 0), nestedWorld(placement.position, placement.rotationY, placement.scale, at(parts, i)));
    });
  });

  it('shares one batch per geometry, material, and shadow setting across placements', () => {
    const chair = chairParts(materials);
    const placements = chairPlacements(vacantDesks());
    const batches = batchParts(placements.map((placement) => ({ placement, parts: chair })), true);
    // Fabric seat and back share a batch; so do the metal base pieces.
    expect(batches.length).toBeLessThan(chair.length);
    const total = batches.reduce((n, b) => n + b.matrices.length, 0);
    expect(total).toBe(chair.length * placements.length);
    // Thin parts (spine, back frame, arms) throw no useful shadow; the seat, back and base do.
    expect(batches.filter((b) => !b.castShadow).map((b) => b.geometry).sort()).toEqual(['chairArm', 'chairBackFrame', 'chairSpine']);
  });

  it('drops shadows on small parts only when small-prop shadows are off', () => {
    const parts: Part[] = [
      { material: MATERIALS.metal, scale: [0.26, 0.02, 0.18] },
      { material: MATERIALS.bezel, scale: [0.84, 0.53, 0.04] },
    ];
    const at = { placement: { position: [0, 0, 0] as [number, number, number] }, parts };
    const shadows = (on: boolean) => batchParts([at], on).map((b) => b.castShadow);
    expect(shadows(true)).toEqual([true, true]);
    expect(shadows(false)).toEqual([false, true]);
  });

  it('never casts a shadow from a part that opted out', () => {
    const part: Part = { material: MATERIALS.bezel, scale: [1, 1, 1], castShadow: false };
    expect(batchParts([{ placement: { position: [0, 0, 0] }, parts: [part] }], true).map((b) => b.castShadow)).toEqual([false]);
  });

  it('judges smallness after the placement scale', () => {
    const part: Part = { material: MATERIALS.metal, scale: [0.3, 0.3, 0.3] };
    const casts = (scale: number) => at(batchParts([{ placement: { position: [0, 0, 0], scale }, parts: [part] }], false), 0).castShadow;
    expect(casts(1)).toBe(false);
    expect(casts(1.4)).toBe(true);
  });
});

describe('floor props', () => {
  const desks = vacantDesks();

  it('seat every desk, QA bench and reception (meeting chairs are their own model)', () => {
    const chairs = chairPlacements(desks);
    expect(chairs).toHaveLength(DESK_SLOTS.length + QA_STATIONS.length + 1);
    // A desk chair sits just south of its desk.
    expect(at(chairs, 0).position).toEqual([at(DESK_SLOTS, 0).x, 0, at(DESK_SLOTS, 0).z + 0.75]);
  });

  it('put a monitor on every desk, QA bench, and the reception counter', () => {
    const monitors = monitorPlacements(desks);
    expect(monitors).toHaveLength(DESK_SLOTS.length + QA_STATIONS.length + 1);
    expect(at(monitors, 0).position).toEqual([at(DESK_SLOTS, 0).x, DESK.height, at(DESK_SLOTS, 0).z - 0.2]);
  });

  it('put a keyboard in front of every desk and QA bench', () => {
    const keyboards = keyboardPlacements(desks);
    expect(keyboards).toHaveLength(DESK_SLOTS.length + QA_STATIONS.length);
    expect(at(keyboards, 0).position[1]).toBe(DESK.height);
  });

  it('frame a desk under its top, with a pedestal only where asked', () => {
    const frame = deskFrameParts(materials, DESK.width, DESK.depth, DESK.height);
    const bench = deskFrameParts(materials, DESK.width, DESK.depth, DESK.height, false);
    expect(frame.length).toBeGreaterThan(bench.length);
    for (const part of frame) {
      const [, y] = part.position ?? [0, 0, 0];
      const [, h] = part.scale ?? [1, 1, 1];
      expect(y + h / 2).toBeLessThanOrEqual(DESK.height - 0.03 + 1e-9);
    }
  });

  it('draw a few hundred prop meshes in under 25 batches', () => {
    const props = floorProps(materials, desks);
    const meshes = props.reduce((n, p) => n + p.parts.length, 0);
    const batches = batchParts(props, true);
    // Potted plants are real models now, drawn by PottedPlants.
    expect(
      props.filter((p) => p.parts.some((part) => part.geometry === 'foliage')),
    ).toHaveLength(0);
    // The meeting chairs are drawn with the meeting room (`meeting.ts`), not here.
    expect(meshes).toBeGreaterThan(180);
    expect(batches.length).toBeLessThan(25);
  });
});

describe('glow layer', () => {
  it('joins screens to the glow layer and keeps them on the default layer too', () => {
    const screen = new Mesh();
    onGlowLayer(screen);
    expect(screen.layers.isEnabled(GLOW_LAYER)).toBe(true);
    expect(screen.layers.isEnabled(0)).toBe(true);
    expect(() => {
      onGlowLayer(null);
    }).not.toThrow();
  });

  it('lets lamps join only while lit', () => {
    const lamp = new Mesh();
    glowLayerWhen(true)(lamp);
    expect(lamp.layers.isEnabled(GLOW_LAYER)).toBe(true);
    glowLayerWhen(false)(lamp);
    expect(lamp.layers.isEnabled(GLOW_LAYER)).toBe(false);
  });

  it('is brighter at night than by day', () => {
    expect(glowIntensity(0.6)).toBeGreaterThan(glowIntensity(0.2));
  });
});
