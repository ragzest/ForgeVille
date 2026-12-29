import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Modelled workstation parts at real size (metres, origin at the part's
 * centre unless noted), built once and shared by every desk: a mesh-back task
 * chair, a thin-bezel monitor on a plate foot, and a low-profile keyboard and
 * mouse. Parts use them with scale 1.
 */

/** Non-indexed, so geometries of every kind merge. */
const flat = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);

function roundedRect(width: number, height: number, radius: number): Shape {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);
  const s = new Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

/** A soft slab: a rounded rectangle `width` × `depth`, `thickness` thick with a rounded edge, lying flat, centred. */
function slab(width: number, depth: number, thickness: number, radius: number, bevel: number, segments = 3): BufferGeometry {
  const core = Math.max(0.001, thickness - bevel * 2);
  const g = new ExtrudeGeometry(roundedRect(width - bevel * 2, depth - bevel * 2, radius), {
    depth: core,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segments,
    curveSegments: 3,
  });
  // Extruded along +z; lay it flat (thickness along y) and centre it.
  g.translate(0, 0, -core / 2);
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Contoured seat cushion: soft slab with a raised front lip and a slight dish. Top at y ≈ +0.035. */
function chairSeat(): BufferGeometry {
  const g = slab(0.49, 0.47, 0.07, 0.09, 0.022);
  const p = g.attributes.position;
  if (p) {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      if (y > 0) {
        // Dish in the middle, waterfall front edge (front is -z).
        const dish = 0.012 * (1 - Math.min(1, (x * x) / 0.05 + (z * z) / 0.05));
        p.setY(i, y - Math.max(0, dish) + (z < -0.15 ? 0.006 : 0));
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Mesh back: a rounded panel curved round the sitter, with a lumbar bulge. Centred; faces -z. */
function chairBack(): BufferGeometry {
  const g = new ExtrudeGeometry(roundedRect(0.44, 0.58, 0.12), {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 5,
    steps: 1,
  });
  g.translate(0, 0, -0.006);
  // More vertices across the panel so it can curve: tessellate via a finer shape is heavy, so bend what is there.
  const p = g.attributes.position;
  if (p) {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      // Wrap: edges come forward. Lumbar: the lower third bulges forward.
      const wrap = -0.5 * x * x;
      const lumbar = -0.025 * Math.exp(-((y + 0.12) * (y + 0.12)) / 0.01);
      p.setZ(i, p.getZ(i) + wrap + lumbar);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** The back's frame: a slim tube round the mesh panel's edge. Centred like `chairBack`. */
function chairBackFrame(): BufferGeometry {
  const w = 0.225;
  const h = 0.295;
  const points: Vector3[] = [];
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    // A superellipse: a rounded rectangle traced smoothly.
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = w * Math.sign(c) * Math.abs(c) ** 0.45;
    const y = h * Math.sign(s) * Math.abs(s) ** 0.45;
    points.push(new Vector3(x, y, -0.5 * x * x - 0.025 * Math.exp(-((y + 0.12) * (y + 0.12)) / 0.01)));
  }
  return new TubeGeometry(new CatmullRomCurve3(points, true), 40, 0.011, 5, true);
}

/** Spine from under the seat's rear up to the back, origin under the seat centre. */
function chairSpine(): BufferGeometry {
  const curve = new CatmullRomCurve3([new Vector3(0, 0, 0.05), new Vector3(0, -0.01, 0.2), new Vector3(0, 0.08, 0.27), new Vector3(0, 0.26, 0.3)]);
  const tube = new TubeGeometry(curve, 8, 0.022, 6, false);
  tube.scale(1.8, 1, 1);
  return tube;
}

/** One armrest: an upright post curving forward into a pad, origin at its foot under the seat edge. */
function chairArm(): BufferGeometry {
  const curve = new CatmullRomCurve3([new Vector3(0, 0, 0.06), new Vector3(0, 0.1, 0.05), new Vector3(0, 0.2, 0.02), new Vector3(0, 0.22, -0.02)]);
  const post = new TubeGeometry(curve, 6, 0.016, 5, false);
  post.scale(1.2, 1, 1);
  const pad = slab(0.07, 0.25, 0.028, 0.03, 0.01);
  pad.translate(0, 0.235, -0.02);
  return mergeGeometries([flat(post), flat(pad)]);
}

/** Five-star base with tapered legs, a hub, and twin-wheel casters. Origin on the floor at the centre. */
function chairBase(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const hub = new CylinderGeometry(0.045, 0.05, 0.06, 10);
  hub.translate(0, 0.1, 0);
  parts.push(hub);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
    // A leg tapering outward and dipping toward its tip.
    const leg = new ExtrudeGeometry(
      (() => {
        const s = new Shape();
        s.moveTo(0.03, -0.02);
        s.lineTo(0.31, -0.008);
        s.lineTo(0.31, 0.01);
        s.lineTo(0.03, 0.03);
        s.closePath();
        return s;
      })(),
      { depth: 0.04, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 },
    );
    leg.translate(0, 0, -0.02);
    // Shape is in x/y with y up; taper the width (z) toward the tip.
    const p = leg.attributes.position;
    if (p) {
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setZ(i, p.getZ(i) * (1 - ((x - 0.03) / 0.28) * 0.45));
      }
    }
    leg.rotateY(-a + Math.PI / 2);
    leg.translate(0, 0.09, 0);
    parts.push(leg);
    // Caster: twin wheels under a hood, at the leg tip.
    const tip = new Vector3(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
    const wheel = new CylinderGeometry(0.026, 0.026, 0.04, 8);
    wheel.rotateZ(Math.PI / 2);
    wheel.rotateY(a);
    wheel.translate(tip.x, 0.026, tip.z);
    const hood = new SphereGeometry(0.03, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);
    hood.scale(1, 0.7, 1.2);
    hood.rotateY(a);
    hood.translate(tip.x, 0.04, tip.z);
    parts.push(wheel, hood);
  }
  return mergeGeometries(parts.map((p) => (p.index ? flat(p) : p)));
}

/** Monitor shell: thin front bezel and a deeper rounded back, screen-sized `width` × `height`. Front face at z = 0. */
function monitorShell(width: number, height: number): BufferGeometry {
  const front = new ExtrudeGeometry(roundedRect(width + 0.016, height + 0.016, 0.008), {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 3,
  });
  front.translate(0, 0, -0.008);
  const back = new ExtrudeGeometry(roundedRect(width * 0.7, height * 0.66, 0.06), {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 4,
  });
  back.translate(0, -height * 0.06, -0.044);
  return mergeGeometries([flat(front), flat(back)]);
}

/** Monitor stand: a flat rounded plate and a slim neck rising behind the screen. Origin on the desk, under the screen. */
function monitorStand(neckTop: number): BufferGeometry {
  const plate = slab(0.24, 0.17, 0.008, 0.03, 0.003, 1);
  plate.translate(0, 0.004, -0.04);
  const neck = new ExtrudeGeometry(roundedRect(0.06, neckTop, 0.012), { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 3 });
  neck.rotateX(-0.12);
  neck.translate(0, neckTop / 2 + 0.006, -0.075);
  return mergeGeometries([flat(plate), flat(neck)]);
}

/** Low-profile aluminium keyboard, slightly wedged. Origin at the centre of its footprint on the desk. */
function keyboard(): BufferGeometry {
  const g = slab(0.42, 0.125, 0.012, 0.01, 0.003, 1);
  const p = g.attributes.position;
  if (p) {
    for (let i = 0; i < p.count; i++) {
      // Back edge (−z) a few millimetres higher than the front.
      p.setY(i, p.getY(i) + 0.006 + (p.getY(i) > 0 ? -p.getZ(i) * 0.03 : 0));
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Key tops as one thin slab, a touch smaller than the keyboard, to carry the key texture. */
function keyField(): BufferGeometry {
  const g = slab(0.395, 0.105, 0.003, 0.004, 0.001, 1);
  g.translate(0, 0.0135, 0);
  return g;
}

/** A sculpted mouse. Origin on the desk. */
function mouse(): BufferGeometry {
  const g = new SphereGeometry(0.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(0.062, 0.034, 0.105);
  return g;
}

export const MONITOR = { width: 0.78, height: 0.47 } as const;
export const MONITOR_SCREEN_Y = 0.42;

/** Every modelled workstation geometry, by name. */
export function workstationGeometries() {
  return {
    chairSeat: chairSeat(),
    chairBack: chairBack(),
    chairBackFrame: chairBackFrame(),
    chairSpine: chairSpine(),
    chairArm: chairArm(),
    chairBase: chairBase(),
    monitorShell: monitorShell(MONITOR.width, MONITOR.height),
    monitorStand: monitorStand(MONITOR_SCREEN_Y - 0.1),
    keyboard: keyboard(),
    keyField: keyField(),
    mouse: mouse(),
  };
}
