import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from 'three';

export interface FloorLabel {
  readonly material: MeshBasicMaterial;
  /** Width / height of the label, for scaling a unit plane. */
  readonly aspect: number;
}

export interface LabelColors {
  readonly background: string;
  readonly text: string;
  /** Outline. Defaults to none. */
  readonly border?: string | null;
  /** A small dot before the text, e.g. a runtime's colour. */
  readonly dot?: string;
  /** Corner radius as a fraction of the height; 0.5 is a pill. */
  readonly round?: number;
}

const cache = new Map<string, FloorLabel>();

/** Dark frosted glass with light text: the default sign style, like office wayfinding. */
export const SIGN: LabelColors = { background: 'rgba(22, 26, 32, 0.8)', text: '#f2f4f7', border: null, round: 0.22 };

/** Signage type: a plain grotesque, not the rounded UI face. */
export const SIGN_FONT = `'Inter', 'Helvetica Neue', 'Segoe UI', Roboto, Arial, sans-serif`;

const FONT_PX = 44;
const PAD_X = 30;
const HEIGHT = 80;
const BORDER = 6;

/**
 * A sign drawn into a canvas texture. One material per distinct text and
 * colour, cached.
 */
export function floorLabel(text: string, colors: LabelColors = SIGN): FloorLabel {
  const border = colors.border ?? null;
  const round = colors.round ?? SIGN.round ?? 0.22;
  const dot = colors.dot ?? null;
  const key = `${colors.background}|${colors.text}|${border ?? '-'}|${dot ?? '-'}|${String(round)}|${text}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  const font = `500 ${String(FONT_PX)}px ${SIGN_FONT}`;
  const dotSpace = dot ? FONT_PX * 0.75 : 0;
  let textWidth = text.length * FONT_PX * 0.55;
  if (ctx) {
    ctx.font = font;
    textWidth = ctx.measureText(text).width;
  }

  canvas.width = Math.ceil(textWidth + dotSpace + PAD_X * 2 + BORDER * 2);
  canvas.height = HEIGHT;

  if (ctx) {
    const inset = border ? BORDER / 2 : 0;
    ctx.beginPath();
    ctx.roundRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2, (HEIGHT - inset * 2) * round);
    ctx.fillStyle = colors.background;
    ctx.fill();
    if (border) {
      ctx.lineWidth = BORDER;
      ctx.strokeStyle = border;
      ctx.stroke();
    }
    if (dot) {
      ctx.beginPath();
      ctx.arc(PAD_X + BORDER + FONT_PX * 0.2, canvas.height / 2, FONT_PX * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = dot;
      ctx.fill();
    }
    ctx.font = font;
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, (canvas.width + dotSpace) / 2, canvas.height / 2 + 2);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  const label: FloorLabel = {
    material: new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }),
    aspect: canvas.width / canvas.height,
  };
  cache.set(key, label);
  return label;
}
