import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhysicalMaterial, MeshToonMaterial } from 'three';
import { strayMaterials } from './sceneAudit.ts';
import { glow, surface } from './materials.ts';

describe('scene material audit', () => {
  it('accepts the standard, physical, and glow materials the office uses', () => {
    const root = new Group();
    const box = new BoxGeometry();
    root.add(new Mesh(box, surface('#4fb3e8')), new Mesh(box, glow('#ffffff')), new Mesh(box, new MeshPhysicalMaterial()));
    root.add(new Mesh(box, [surface('#ffffff', 'metal'), new MeshBasicMaterial()]));
    expect(strayMaterials(root)).toEqual([]);
  });

  it('reports a leftover toon material by object name', () => {
    const root = new Group();
    const mesh = new Mesh(new BoxGeometry(), new MeshToonMaterial());
    mesh.name = 'lamp';
    root.add(new Group().add(mesh));
    expect(strayMaterials(root)).toEqual(['lamp: MeshToonMaterial']);
  });

  it('also catches one hidden in a material array', () => {
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), [surface('#ffffff'), new MeshLambertMaterial()]));
    expect(strayMaterials(root)).toEqual(['Mesh: MeshLambertMaterial']);
  });
});
