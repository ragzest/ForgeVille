import { CanvasTexture, SRGBColorSpace } from 'three';
import { UI_FONT } from '../../ui/fonts.ts';
import { MARKER_INK, NOTE_PAPER, hash, wrapTitle } from '../board/whiteboard.ts';
import type { DiagramNode, MeetingRoomModel } from './meetingRoom.ts';

/**
 * Painters for the meeting room: the wall display (a dark room-booking style
 * screen with the agenda and sprint progress) and the mobile whiteboard (the
 * open work's dependencies, drawn in marker). Repainted only when the model's
 * key changes.
 */

export const DISPLAY_PX = { width: 1600, height: 900 } as const;
export const DIAGRAM_PX = { width: 1400, height: 1000 } as const;

const font = (size: number, weight = 600) => `${String(weight)} ${String(size)}px ${UI_FONT}`;

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  return ctx ? [canvas, ctx] : null;
}

function toTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Bar colours on the dark display, by column. */
const BAR: Readonly<Record<string, string>> = {
  merged: '#7ccf9a',
  qa: '#f0a35e',
  in_review: '#a996ff',
  in_progress: '#5fb0ff',
  blocked: '#ff6b6b',
  ready: '#9fd7a0',
  backlog: '#6c7689',
};

export function paintMeetingDisplay(model: MeetingRoomModel): CanvasTexture | null {
  const made = canvas2d(DISPLAY_PX.width, DISPLAY_PX.height);
  if (!made) return null;
  const [canvas, ctx] = made;
  const { width, height } = DISPLAY_PX;
  ctx.textBaseline = 'middle';

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#141a24');
  bg.addColorStop(1, '#0c1018');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Header: room and project, and the booking state.
  ctx.fillStyle = '#e8edf5';
  ctx.font = font(40, 600);
  ctx.fillText('Meeting room', 64, 72);
  ctx.fillStyle = '#8b96a8';
  ctx.font = font(30, 500);
  ctx.fillText(model.project, 64, 118);
  const busy = model.agenda !== null;
  const pill = busy ? `In session · ${String(model.agenda.minutes)} min` : 'Free';
  ctx.font = font(32, 650);
  const pw = ctx.measureText(pill).width + 64;
  roundRect(ctx, width - 64 - pw, 50, pw, 60, 30);
  ctx.fillStyle = busy ? '#c2453b' : '#2f8f5b';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(pill, width - 64 - pw / 2, 81);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#273042';
  ctx.fillRect(64, 160, width - 128, 2);

  // Agenda, left.
  const left = 64;
  const agendaW = 860;
  const fits = (size: number, weight: number, w: number) => (text: string) => {
    ctx.font = font(size, weight);
    return ctx.measureText(text).width <= w;
  };
  if (model.agenda) {
    const a = model.agenda;
    ctx.fillStyle = '#8b96a8';
    ctx.font = font(28, 600);
    ctx.fillText('AGENDA', left, 214);
    ctx.fillStyle = '#ffffff';
    ctx.font = font(64, 650);
    ctx.fillText(a.title, left, 290);
    ctx.fillStyle = '#c9d2e0';
    const taskLines = wrapTitle(a.taskLine, fits(34, 500, agendaW), 2);
    taskLines.forEach((line, i) => {
      ctx.font = font(34, 500);
      ctx.fillText(line, left, 360 + i * 44);
    });
    let y = 360 + taskLines.length * 44 + 40;
    // Who is in the room.
    let x = left;
    for (const name of a.attendees) {
      ctx.font = font(30, 600);
      const w = ctx.measureText(name).width + 96;
      roundRect(ctx, x, y - 30, w, 60, 30);
      ctx.fillStyle = '#222b3b';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 30, y, 20, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${String(hash(name) % 360)} 45% 55%)`;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = font(22, 700);
      ctx.textAlign = 'center';
      ctx.fillText(name.slice(0, 1).toUpperCase(), x + 30, y + 1);
      ctx.textAlign = 'left';
      ctx.font = font(30, 600);
      ctx.fillStyle = '#e8edf5';
      ctx.fillText(name, x + 62, y + 1);
      x += w + 16;
    }
    y += 80;
    ctx.fillStyle = '#9aa6b9';
    wrapTitle(`“${a.note}”`, fits(30, 400, agendaW), 4).forEach((line, i) => {
      ctx.font = font(30, 400);
      ctx.fillText(line, left, y + i * 42);
    });
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = font(64, 650);
    ctx.fillText('Room is free', left, 280);
    ctx.fillStyle = '#9aa6b9';
    wrapTitle(
      'No meeting has been called. The team meets here when an agent asks for help or a review needs a conversation.',
      fits(32, 400, agendaW),
      4,
    ).forEach((line, i) => {
      ctx.font = font(32, 400);
      ctx.fillText(line, left, 370 + i * 46);
    });
  }

  // Sprint progress, right.
  const px = 1010;
  const pw2 = width - 64 - px;
  ctx.fillStyle = '#8b96a8';
  ctx.font = font(28, 600);
  ctx.fillText('SPRINT PROGRESS', px, 214);
  ctx.fillStyle = '#ffffff';
  ctx.font = font(56, 650);
  ctx.fillText(`${String(model.done)} of ${String(model.total)} done`, px, 284);
  let bx = px;
  roundRect(ctx, px, 330, pw2, 28, 14);
  ctx.fillStyle = '#222b3b';
  ctx.fill();
  ctx.save();
  roundRect(ctx, px, 330, pw2, 28, 14);
  ctx.clip();
  for (const bar of model.progress) {
    if (model.total === 0 || bar.count === 0) continue;
    const w = (bar.count / model.total) * pw2;
    ctx.fillStyle = BAR[bar.column] ?? '#888';
    ctx.fillRect(bx, 330, w, 28);
    bx += w;
  }
  ctx.restore();
  model.progress.forEach((bar, i) => {
    const y = 410 + i * 58;
    ctx.fillStyle = BAR[bar.column] ?? '#888';
    roundRect(ctx, px, y - 11, 22, 22, 6);
    ctx.fill();
    ctx.fillStyle = bar.count ? '#e8edf5' : '#5d6778';
    ctx.font = font(32, 500);
    ctx.fillText(bar.label, px + 40, y);
    ctx.textAlign = 'right';
    ctx.font = font(32, 650);
    ctx.fillText(String(bar.count), px + pw2, y);
    ctx.textAlign = 'left';
  });

  return toTexture(canvas);
}

/** A wobbly marker stroke through the points. */
function marker(ctx: CanvasRenderingContext2D, ink: string, width: number, points: readonly (readonly [number, number])[], seed: number) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    const j = (((seed >> (i % 16)) & 7) - 3.5) * 0.6;
    if (i === 0) ctx.moveTo(x + j, y - j);
    else ctx.lineTo(x + j, y + j);
  });
  ctx.stroke();
}

const NODE = { w: 500, h: 200 } as const;

function nodeBox(node: DiagramNode, layers: number, rowsIn: number): { x: number; y: number } {
  const { width, height } = DIAGRAM_PX;
  const gapX = layers > 1 ? (width - 120 - NODE.w) / (layers - 1) : 0;
  const x = layers > 1 ? 60 + node.layer * gapX : (width - NODE.w) / 2;
  const top = 170;
  const span = height - top - 60;
  const step = span / rowsIn;
  return { x, y: top + node.row * step + (step - NODE.h) / 2 };
}

export function paintMeetingWhiteboard(model: MeetingRoomModel): CanvasTexture | null {
  const made = canvas2d(DIAGRAM_PX.width, DIAGRAM_PX.height);
  if (!made) return null;
  const [canvas, ctx] = made;
  const { width, height } = DIAGRAM_PX;
  ctx.textBaseline = 'middle';

  // Melamine white with a soft sheen and faint ghosting from old marker.
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#fbfcfd');
  base.addColorStop(1, '#eceff2');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  marker(ctx, 'rgba(90,100,120,0.06)', 18, [[180, 760], [520, 700], [900, 790]], 7);
  marker(ctx, 'rgba(90,100,120,0.05)', 14, [[900, 220], [1200, 300]], 11);

  const ink = '#1f2c44';
  ctx.fillStyle = ink;
  ctx.font = font(52, 650);
  ctx.fillText(model.agenda ? model.agenda.title : 'What depends on what', 60, 70);
  marker(ctx, '#1f5fa8', 5, [[60, 108], [60 + Math.min(700, ctx.measureText(model.agenda?.title ?? 'What depends on what').width), 112]], 3);

  const { nodes, edges } = model.diagram;
  if (nodes.length === 0) {
    ctx.fillStyle = 'rgba(31,44,68,0.5)';
    ctx.font = font(40, 500);
    ctx.textAlign = 'center';
    ctx.fillText('No open work is waiting on anything.', width / 2, height / 2);
    ctx.textAlign = 'left';
    return toTexture(canvas);
  }
  const layers = Math.max(...nodes.map((n) => n.layer)) + 1;
  const rowsPerLayer = new Map<number, number>();
  for (const n of nodes) rowsPerLayer.set(n.layer, Math.max(rowsPerLayer.get(n.layer) ?? 0, n.row + 1));
  const rowsIn = Math.max(...rowsPerLayer.values());
  const at = new Map(nodes.map((n) => [n.id, nodeBox(n, layers, rowsIn)]));

  // Arrows first, so the boxes sit on top.
  for (const e of edges) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) continue;
    const x1 = a.x + NODE.w;
    const y1 = a.y + NODE.h / 2;
    const x2 = b.x - 10;
    const y2 = b.y + NODE.h / 2;
    const mid = (x1 + x2) / 2;
    marker(ctx, ink, 5, [[x1 + 6, y1], [mid, y1 + (y2 - y1) * 0.1], [mid, y2 - (y2 - y1) * 0.1], [x2, y2]], hash(e.from + e.to));
    marker(ctx, ink, 5, [[x2 - 22, y2 - 14], [x2, y2], [x2 - 22, y2 + 14]], hash(e.to));
  }

  for (const n of nodes) {
    const box = at.get(n.id);
    if (!box) continue;
    const { x, y } = box;
    const color = MARKER_INK[n.column];
    // A sticky note behind the box text, then a hand-drawn outline.
    ctx.fillStyle = NOTE_PAPER[n.column];
    ctx.globalAlpha = 0.75;
    ctx.fillRect(x, y, NODE.w, NODE.h);
    ctx.globalAlpha = 1;
    marker(ctx, color, 4, [[x, y], [x + NODE.w, y + 2], [x + NODE.w - 1, y + NODE.h], [x + 1, y + NODE.h - 1], [x, y]], hash(n.id));
    ctx.fillStyle = color;
    ctx.font = font(46, 700);
    ctx.fillText(n.key, x + 20, y + 40);
    ctx.font = font(32, 650);
    ctx.textAlign = 'right';
    ctx.fillText(n.status, x + NODE.w - 18, y + 40);
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    const lines = wrapTitle(n.title, (t) => {
      ctx.font = font(36, 500);
      return ctx.measureText(t).width <= NODE.w - 40;
    }, 2);
    lines.forEach((line, i) => {
      ctx.font = font(36, 500);
      ctx.fillText(line, x + 20, y + 100 + i * 44);
    });
    ctx.fillStyle = 'rgba(31,44,68,0.75)';
    ctx.font = font(32, 600);
    ctx.fillText(n.assignee, x + 20, y + NODE.h + 32);
    if (n.focus) {
      // Circled in red marker: what the meeting is about.
      ctx.strokeStyle = '#c22f2f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x + NODE.w / 2, y + NODE.h / 2 + 6, NODE.w / 2 + 30, NODE.h / 2 + 40, -0.03, 0.15, Math.PI * 2 - 0.05);
      ctx.stroke();
    }
  }
  return toTexture(canvas);
}
