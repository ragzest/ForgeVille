import { describe, expect, it } from 'vitest';
import { PLANTS } from './layout.ts';
import { PLANT_MODELS, plantMatrix, plantUrl, pottedPlants } from './plants.ts';

describe('pottedPlants', () => {
  const plants = pottedPlants();

  it('puts one plant on every plant spot, the same on every call', () => {
    expect(plants.map((p) => p.at)).toEqual(PLANTS);
    expect(pottedPlants()).toEqual(plants);
  });

  it('mixes both models at believable heights', () => {
    expect(new Set(plants.map((p) => p.model)).size).toBe(PLANT_MODELS.length);
    for (const p of plants) {
      const model = PLANT_MODELS[p.model];
      if (!model) throw new Error('Unknown model');
      const height = model.height * p.scale;
      expect(height).toBeGreaterThanOrEqual(model.planted[0] - 1e-9);
      expect(height).toBeLessThanOrEqual(model.planted[1] + 1e-9);
    }
  });

  it('stands each plant on the floor at its spot', () => {
    const [first] = plants;
    if (!first) throw new Error('No plants');
    const e = plantMatrix(first).elements;
    expect([e[12], e[13], e[14]]).toEqual([first.at.x, 0, first.at.z]);
  });

  it('loads models from public/assets/plants', () => {
    const [model] = PLANT_MODELS;
    if (!model) throw new Error('No models');
    expect(plantUrl(model, '/')).toBe('/assets/plants/potted_plant_01.glb');
  });
});
