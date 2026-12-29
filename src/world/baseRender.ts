/**
 * How the office itself is drawn this frame: straight to the screen, or
 * through the ambient occlusion composer. The glow pass draws the office this
 * way, then adds its glow on top. One canvas, so one module-level slot.
 */
let current: (() => void) | null = null;

export function setBaseRender(render: (() => void) | null): void {
  current = render;
}

export function baseRender(): (() => void) | null {
  return current;
}
