import { CylinderGeometry, ExtrudeGeometry, LatheGeometry, Shape, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MEETING_TABLE } from './layout.ts';

/**
 * Soft furniture shapes built at their real size (not scaled from unit
 * shapes, which would flatten their rounding): a tub chair's curved shell,
 * round cushions with a welt seam, tapered legs, a trumpet pedestal and a
 * glazed planter. Lathed and extruded, so the curves stay smooth.
 */

/** A round cushion of radius `r` and height `h`, its edge rounded by `e`, centred on the origin. */
function puck(r: number, h: number, e: number, segments = 40): BufferGeometry {
  const pts: Vector2[] = [new Vector2(0, -h / 2)];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI;
    pts.push(new Vector2(r - e + Math.cos(a) * e, (a < 0 ? -h / 2 + e : h / 2 - e) + Math.sin(a) * e));
    if (i === 3) pts.push(new Vector2(r, h / 2 - e));
  }
  pts.push(new Vector2(0, h / 2));
  return new LatheGeometry(pts, segments);
}

/**
 * A tub chair's back and arms in one curved, thick shell, open to +z, from
 * y 0 to `height`. Seen from above it is a horseshoe with rounded ends.
 */
function tubShell(outer: number, thickness: number, height: number, open: number): BufferGeometry {
  const inner = outer - thickness;
  const mid = outer - thickness / 2;
  // Shape coordinates: x is world x, y becomes world z. The opening faces +y.
  const a0 = Math.PI / 2 + open / 2;
  const a1 = Math.PI / 2 - open / 2 + Math.PI * 2;
  const s = new Shape();
  s.absarc(0, 0, outer, a0, a1, false);
  s.absarc(Math.cos(a1) * mid, Math.sin(a1) * mid, thickness / 2, a1, a1 + Math.PI, false);
  s.absarc(0, 0, inner, a1, a0, true);
  s.absarc(Math.cos(a0) * mid, Math.sin(a0) * mid, thickness / 2, a0 + Math.PI, a0 + Math.PI * 2, false);
  const bevel = 0.018;
  const g = new ExtrudeGeometry(s, { depth: height - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: 40 });
  // Extruded along +z; stand it up so it rises from y 0, with the shape's +y on world +z.
  g.rotateX(Math.PI / 2);
  g.translate(0, height - bevel, 0);
  return g;
}

/** A glazed planter: tapered body, a rolled lip, radius 0.5 at the lip and height 1 (scale to size). */
function planter(): BufferGeometry {
  const pts = [
    new Vector2(0, 0),
    new Vector2(0.36, 0),
    new Vector2(0.39, 0.02),
    new Vector2(0.46, 0.6),
    new Vector2(0.485, 0.9),
    new Vector2(0.5, 0.95),
    new Vector2(0.5, 0.99),
    new Vector2(0.48, 1),
    new Vector2(0.46, 0.97),
    new Vector2(0, 0.97),
  ];
  return new LatheGeometry(pts, 40);
}

/** A trumpet pedestal: a wide soft foot narrowing into a column, radius 0.5 at the foot, height 1. */
function pedestal(): BufferGeometry {
  const pts: Vector2[] = [new Vector2(0, 0), new Vector2(0.5, 0), new Vector2(0.5, 0.015)];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    pts.push(new Vector2(0.09 + 0.41 * (1 - t) ** 2.4, 0.015 + t * 0.3));
  }
  pts.push(new Vector2(0.09, 1), new Vector2(0, 1));
  return new LatheGeometry(pts, 40);
}

/**
 * The boardroom table's top, `thickness` thick and centred on the origin:
 * long sides bowing gently out to the full width at the middle, narrowing to
 * softly rounded ends, as in a boat-shaped conference table.
 */
function boatTop(length: number, width: number, thickness: number): BufferGeometry {
  const L = length / 2;
  const W = width / 2;
  const E = W * 0.72;
  const r = 0.12;
  const s = new Shape();
  s.moveTo(-L + r, -E);
  s.quadraticCurveTo(0, -(2 * W - E), L - r, -E);
  s.quadraticCurveTo(L, -E + 0.01, L, -E + r);
  s.lineTo(L, E - r);
  s.quadraticCurveTo(L, E - 0.01, L - r, E);
  s.quadraticCurveTo(0, 2 * W - E, -L + r, E);
  s.quadraticCurveTo(-L, E - 0.01, -L, E - r);
  s.lineTo(-L, -E + r);
  s.quadraticCurveTo(-L, -E + 0.01, -L + r, -E);
  const bevel = 0.008;
  const g = new ExtrudeGeometry(s, { depth: thickness - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 32 });
  g.rotateX(Math.PI / 2);
  g.translate(0, thickness / 2 - bevel, 0);
  return g;
}

export function upholsteryGeometries() {
  return {
    /** Tub chair shell: outer radius 0.3, open to +z, 0.36 high from its base. */
    tubShell: tubShell(0.3, 0.06, 0.36, 2.1),
    /** Tub chair base and seat cushion. */
    tubBase: puck(0.3, 0.09, 0.035),
    tubCushion: puck(0.245, 0.075, 0.032),
    /** A welt seam round a cushion of radius ~0.245. */
    tubSeam: new TorusGeometry(0.247, 0.0045, 6, 48).rotateX(Math.PI / 2),
    /** Leg, 1 long, 0.5 radius at the top tapering to 0.3 at the foot (scale to size). */
    taperLeg: new CylinderGeometry(0.5, 0.3, 1, 12),
    pedestal: pedestal(),
    /** The meeting table's top, 4 cm thick, at its real size. */
    boatTop: boatTop(MEETING_TABLE.length, MEETING_TABLE.width, 0.04),
    /** A swivel chair's leather seat pad and its curved back shell (open to +z, 0.46 high). */
    leatherSeat: new RoundedBoxGeometry(0.5, 0.08, 0.48, 4, 0.035),
    leatherBack: tubShell(0.28, 0.04, 0.46, 3.7),
    /** A modular sofa, one seat module at a time: base block, seat and back cushions, back frame and an arm. */
    sofaBase: new RoundedBoxGeometry(0.78, 0.24, 0.95, 3, 0.04),
    sofaSeat: new RoundedBoxGeometry(0.75, 0.15, 0.7, 4, 0.06),
    sofaBackFrame: new RoundedBoxGeometry(0.78, 0.46, 0.16, 3, 0.05),
    sofaBack: new RoundedBoxGeometry(0.72, 0.36, 0.2, 4, 0.08),
    sofaArm: new RoundedBoxGeometry(0.17, 0.44, 0.95, 4, 0.07),
    /** An arc floor lamp's bow: a half circle of tube, radius 1, rising in the x-y plane from (1, 0) over to (-1, 0). */
    lampArc: new TorusGeometry(1, 0.012, 6, 40, Math.PI),
    /** A dome lamp shade, radius 0.5, open underneath. */
    lampDome: new SphereGeometry(0.5, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    planter: planter(),
  } as const;
}
