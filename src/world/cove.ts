import {
  AdditiveBlending,
  CanvasTexture,
  MeshBasicMaterial,
  SRGBColorSpace,
} from "three";

/** Hidden warm light (style guide v4): its colour and the soft wash it throws. See `CoveStrip.tsx`. */
export const COVE_WARM = "#ffd9a8";

let wash: CanvasTexture | null | undefined;

/** A vertical gradient, bright at the top edge and gone by the bottom. */
function washTexture(): CanvasTexture | null {
  if (wash !== undefined) return wash;
  if (typeof document === "undefined") return (wash = null);
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return (wash = null);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  wash = new CanvasTexture(canvas);
  wash.colorSpace = SRGBColorSpace;
  return wash;
}

const washMaterials = new Map<string, MeshBasicMaterial>();

/** The additive wash material for a colour and strength. */
export function coveWash(
  color = COVE_WARM,
  strength = 0.35,
): MeshBasicMaterial {
  const key = `${color}|${strength.toFixed(2)}`;
  let m = washMaterials.get(key);
  if (!m) {
    m = new MeshBasicMaterial({
      color,
      map: washTexture(),
      transparent: true,
      opacity: strength,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    washMaterials.set(key, m);
  }
  return m;
}
