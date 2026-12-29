import { DoubleSide, MeshStandardMaterial } from 'three';
import type { Part } from './instancing.ts';
import { surface } from './materials.ts';

/**
 * Shared modern furniture, each piece facing +z with its origin on the floor
 * at its centre, built from the smooth real-size shapes in
 * `upholsteryGeometry.ts`: a low modular sofa, a tub armchair, a round
 * pedestal table, an arc floor lamp, a brass table lamp and tapered planters.
 * The lounge, reception and meeting room all draw from here.
 */

type Material = Part['material'];

export const BLACK = surface('#151619', 'satin');
export const BRASS = surface('#b8945a', 'metal');
export const SOIL = surface('#2b2119', 'matte');
export const PLANTER_BLACK = surface('#1d1e21', 'matte');
/** A lamp's warm glowing inside. */
export const LAMP_GLOW = new MeshStandardMaterial({ color: '#2a2018', emissive: '#ffc27a', emissiveIntensity: 1.6, roughness: 0.9, side: DoubleSide });

export const SOFA_MODULE = 0.78;
export const SOFA_DEPTH = 0.95;
export const SOFA_SEAT = 0.44;

/** Overall width of a sofa with `seats` modules and its two arms. */
export const sofaWidth = (seats: number) => seats * SOFA_MODULE + 0.34;

/** A low modular sofa: a module per seat on a recessed black plinth, deep seat and back cushions, rounded arms. */
export function sofaParts(seats: number, body: Material, cushion: Material): Part[] {
  const W = sofaWidth(seats);
  const D = SOFA_DEPTH;
  const parts: Part[] = [{ material: BLACK, position: [0, 0.03, 0], scale: [W - 0.12, 0.06, D - 0.12], castShadow: false }];
  for (let i = 0; i < seats; i++) {
    const x = -((seats - 1) * SOFA_MODULE) / 2 + i * SOFA_MODULE;
    parts.push(
      { geometry: 'sofaBase', material: body, position: [x, 0.18, 0] },
      { geometry: 'sofaSeat', material: cushion, position: [x, 0.37, 0.09] },
      { geometry: 'sofaBackFrame', material: body, position: [x, 0.52, -D / 2 + 0.08] },
      { geometry: 'sofaBack', material: cushion, position: [x, 0.6, -D / 2 + 0.25], rotation: [-0.16, 0, 0] },
    );
  }
  for (const sx of [-1, 1]) parts.push({ geometry: 'sofaArm', material: body, position: [sx * (W / 2 - 0.085), 0.28, 0] });
  return parts;
}

/** A tub armchair: a curved shell round the back and arms, a round cushion with a welt seam, on a low black plinth. */
export function tubChairParts(shell: Material, cushion: Material, seam: Material): Part[] {
  return [
    { geometry: 'cylinder', material: BLACK, position: [0, 0.08, 0], scale: [0.44, 0.16, 0.44], castShadow: false },
    { geometry: 'tubBase', material: shell, position: [0, 0.23, 0], scale: [1.1, 1.6, 1.1] },
    { geometry: 'tubShell', material: shell, position: [0, 0.24, 0], scale: [1.1, 1.25, 1.1] },
    { geometry: 'tubCushion', material: cushion, position: [0, 0.355, 0.02], scale: [1.1, 1.3, 1.1] },
    { geometry: 'tubSeam', material: seam, position: [0, 0.355, 0.02], scale: [1.1, 1, 1.1], castShadow: false },
  ];
}
/** A dining tub chair: the same curved shell and round cushion, raised on four slim tapered splayed legs. Seat 0.47. */
export function diningTubParts(shell: Material, cushion: Material, seam: Material, legs: Material): Part[] {
  const legH = 0.36;
  const tilt = 0.1;
  return [
    ...[1, 3, 5, 7].map((k): Part => {
      const a = (k * Math.PI) / 4;
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      return { geometry: 'taperLeg', material: legs, position: [sx * 0.17, legH / 2, sz * 0.17], scale: [0.032, legH, 0.032], rotation: [-sz * tilt, 0, sx * tilt], castShadow: false };
    }),
    { geometry: 'tubBase', material: shell, position: [0, 0.385, 0] },
    { geometry: 'tubShell', material: shell, position: [0, 0.38, 0], scale: [1, 0.85, 1] },
    { geometry: 'tubCushion', material: cushion, position: [0, 0.44, 0.01] },
    { geometry: 'tubSeam', material: seam, position: [0, 0.44, 0.01], castShadow: false },
  ];
}

/** Seat height of `tubChairParts`. */
export const TUB_SEAT = 0.4;

/** A round table on a trumpet pedestal: `top` material, `radius` and `height`. */
export function roundTableParts(top: Material, radius: number, height: number, base: Material = BLACK): Part[] {
  return [
    { geometry: 'pedestal', material: base, position: [0, 0, 0], scale: [radius * 1.2, height - 0.03, radius * 1.2] },
    { geometry: 'disc', material: top, position: [0, height - 0.015, 0], scale: [radius * 2, 0.03, radius * 2] },
  ];
}

/** An arc floor lamp: a heavy round base, a pole, a bow reaching `reach` forward (+z), and a dome shade lit inside. */
export function arcLampParts(reach = 1.2): Part[] {
  const pole = 1.35;
  const r = reach / 2;
  return [
    { geometry: 'disc', material: surface('#2b2a29', 'satin'), position: [0, 0.03, 0], scale: [0.34, 0.06, 0.34] },
    { geometry: 'cylinder', material: BLACK, position: [0, pole / 2, 0], scale: [0.025, pole, 0.025], castShadow: false },
    // The bow: a half circle turned to sweep from the pole top along +z, over and down to the shade.
    { geometry: 'lampArc', material: BLACK, position: [0, pole, r], scale: [r, r, 1], rotation: [0, -Math.PI / 2, 0], castShadow: false },
    { geometry: 'lampDome', material: BLACK, position: [0, pole - 0.25, reach], scale: [0.38, 0.26, 0.38] },
    { geometry: 'disc', material: LAMP_GLOW, position: [0, pole - 0.245, reach], scale: [0.34, 0.006, 0.34], castShadow: false },
  ];
}

/** A small table lamp: brass stem on a round base, a glowing drum shade. */
export function tableLampParts(): Part[] {
  return [
    { geometry: 'disc', material: BRASS, position: [0, 0.01, 0], scale: [0.14, 0.02, 0.14], castShadow: false },
    { geometry: 'cylinder', material: BRASS, position: [0, 0.17, 0], scale: [0.016, 0.32, 0.016], castShadow: false },
    { geometry: 'cylinder', material: LAMP_GLOW, position: [0, 0.36, 0], scale: [0.24, 0.16, 0.24], castShadow: false },
  ];
}

/** A tapered planter with a rolled lip and soil, `radius` at the lip. */
export function planterParts(finish: Material, radius: number, height: number): Part[] {
  return [
    { geometry: 'planter', material: finish, scale: [radius * 2, height, radius * 2] },
    { geometry: 'disc', material: SOIL, position: [0, height * 0.95, 0], scale: [radius * 1.86, 0.01, radius * 1.86], castShadow: false },
  ];
}
