import { CanvasTexture, SRGBColorSpace } from 'three';
import {
  missionControlMetrics,
  type MissionControlMetrics,
  type WorkflowSnapshot,
} from '../../domain/index.ts';
import { UI_FONT } from '../../ui/fonts.ts';
import { COLORS } from '../../ui/tokens.ts';
import { CHECK_STATUS, type QaDisplay } from './qa.ts';
import type { TabletFace } from './tablet.ts';

/**
 * In-world displays: the Kanban whiteboard, the QA screen, and the project
 * status display. Each has a pure view model derived from the snapshot (so
 * tests need no canvas) and a painter that turns it into a texture. They only
 * read; the readable, interactive versions are the overlay panels.
 */

// ---------------------------------------------------------------------------
// Kanban board

export { COLUMN_NOTE, WALL_NOTES, boardColumns, type BoardCard, type BoardColumn } from './board.ts';

// ---------------------------------------------------------------------------
// QA screen

export { CHECK_STATUS, qaDisplay, type QaDisplay, type QaRow } from './qa.ts';

// ---------------------------------------------------------------------------
// Status display

export interface StatusTile {
  readonly label: string;
  readonly value: string;
  readonly tone: 'neutral' | 'success' | 'danger' | 'review';
}

/** The status display's four numbers. Mission control passes its own metrics, so both show one call's values. */
export function statusTilesFrom(m: MissionControlMetrics): StatusTile[] {
  return [
    { label: 'Active agents', value: String(m.activeAgents), tone: 'success' },
    { label: 'Open PRs', value: String(m.openPullRequests), tone: 'review' },
    { label: 'Blocked', value: String(m.blockedTasks), tone: m.blockedTasks > 0 ? 'danger' : 'neutral' },
    { label: 'Merged', value: String(m.successfulMerges), tone: 'neutral' },
  ];
}

/** A live project's four numbers, from its GitHub board (`portfolio()`), never from the simulation. */
export function liveStatusTiles(row: { readonly counts: { readonly in_progress: number; readonly in_review: number; readonly blocked: number }; readonly openPullRequests: number }): StatusTile[] {
  return [
    { label: 'In progress', value: String(row.counts.in_progress), tone: 'success' },
    { label: 'In review', value: String(row.counts.in_review), tone: 'review' },
    { label: 'Blocked', value: String(row.counts.blocked), tone: row.counts.blocked > 0 ? 'danger' : 'neutral' },
    { label: 'Open PRs', value: String(row.openPullRequests), tone: 'neutral' },
  ];
}

export function statusTiles(snapshot: WorkflowSnapshot): StatusTile[] {
  return statusTilesFrom(missionControlMetrics(snapshot));
}

// ---------------------------------------------------------------------------
// Painting

function surface(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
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
  if (!ctx) return null;
  ctx.textBaseline = 'middle';
  return [canvas, ctx];
}

function done(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** Splits text into at most two lines that fit, cutting the second with an ellipsis. */
function wrapTwo(ctx: CanvasRenderingContext2D, text: string, max: number): [string, string] {
  if (ctx.measureText(text).width <= max) return [text, ''];
  const words = text.split(' ');
  let line = '';
  let i = 0;
  for (; i < words.length; i += 1) {
    const next = line ? `${line} ${words[i] ?? ''}` : (words[i] ?? '');
    if (ctx.measureText(next).width > max && line) break;
    line = next;
  }
  return [fit(ctx, line, max), fit(ctx, words.slice(i).join(' '), max)];
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 3) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

/** QA wall screen: the pull request and one row per required check, with icon and word. */
export function paintQa(display: QaDisplay): CanvasTexture | null {
  const made = surface(960, 500);
  if (!made) return null;
  const [canvas, ctx] = made;
  ctx.fillStyle = COLORS.screen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#eeeef6';
  ctx.font = `700 40px ${UI_FONT}`;
  ctx.fillText('QA lab', 36, 52);
  rounded(ctx, canvas.width - 210, 30, 180, 44, 22, COLORS.amber);
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 22px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('SIMULATED', canvas.width - 120, 53);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#b8b8d0';
  ctx.font = `500 26px ${UI_FONT}`;
  ctx.fillText(fit(ctx, display.heading ?? 'No pull requests yet', canvas.width - 72), 36, 112);
  display.rows.forEach((row, i) => {
    const y = 180 + i * 96;
    const s = CHECK_STATUS[row.status];
    rounded(ctx, 30, y - 38, canvas.width - 60, 78, 18, '#25253a');
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(80, y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.status === 'passed' || row.status === 'failed' ? '#ffffff' : COLORS.ink;
    ctx.font = `700 28px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(s.icon, 80, y + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eeeef6';
    ctx.font = `600 30px ${UI_FONT}`;
    ctx.fillText(row.label, 124, y);
    ctx.fillStyle = s.color;
    ctx.textAlign = 'right';
    ctx.fillText(s.text, canvas.width - 60, y);
    ctx.textAlign = 'left';
  });
  return done(canvas);
}

const TILE_TONE: Readonly<Record<StatusTile['tone'], string>> = {
  neutral: '#eeeef6',
  success: COLORS.success,
  danger: COLORS.danger,
  review: '#a99bff',
};

/** Project status display: the project name and four big numbers. */
export function paintStatus(title: string, tiles: readonly StatusTile[], source = 'Simulated metrics'): CanvasTexture | null {
  const made = surface(1040, 380);
  if (!made) return null;
  const [canvas, ctx] = made;
  ctx.fillStyle = COLORS.screen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#eeeef6';
  ctx.font = `700 40px ${UI_FONT}`;
  ctx.fillText(fit(ctx, title, canvas.width - 280), 32, 48);
  ctx.fillStyle = '#8a8aa8';
  ctx.font = `500 22px ${UI_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(source, canvas.width - 32, 50);
  ctx.textAlign = 'left';
  const w = (canvas.width - 64 - 3 * 16) / 4;
  tiles.forEach((tile, i) => {
    const x = 32 + i * (w + 16);
    rounded(ctx, x, 100, w, 240, 22, '#25253a');
    ctx.fillStyle = TILE_TONE[tile.tone];
    ctx.font = `700 110px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(tile.value, x + w / 2, 205);
    ctx.fillStyle = '#c8c8de';
    ctx.font = `600 26px ${UI_FONT}`;
    ctx.fillText(tile.label, x + w / 2, 300);
    ctx.textAlign = 'left';
  });
  return done(canvas);
}

/** Desk tablet: who sits here, their task, how far along it is, and what they are doing. Large type, so it reads from the chair. */
export function paintTablet(face: TabletFace): CanvasTexture | null {
  const made = surface(512, 368);
  if (!made) return null;
  const [canvas, ctx] = made;
  const W = canvas.width;
  const pad = 26;
  ctx.fillStyle = '#121419';
  ctx.fillRect(0, 0, W, canvas.height);
  // Header: name, then status as dot and word.
  ctx.fillStyle = '#f2f3f6';
  ctx.font = `700 44px ${UI_FONT}`;
  ctx.fillText(fit(ctx, face.name || 'Vacant desk', W - pad * 2), pad, 44);
  ctx.fillStyle = face.status.color;
  ctx.beginPath();
  ctx.arc(pad + 10, 94, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e9ebf0';
  ctx.font = `600 30px ${UI_FONT}`;
  const status = fit(ctx, face.status.text, 230);
  ctx.fillText(status, pad + 30, 95);
  const after = pad + 30 + ctx.measureText(status).width + 14;
  ctx.fillStyle = '#8f95a2';
  ctx.font = `500 24px ${UI_FONT}`;
  ctx.fillText(fit(ctx, face.role ? `· ${face.role}` : '', W - pad - after), after, 96);
  // Task: key and title, over two lines.
  ctx.fillStyle = face.hasTask ? '#ffffff' : '#8a909c';
  ctx.font = `600 28px ${UI_FONT}`;
  const [first, second] = wrapTwo(ctx, face.task, W - pad * 2);
  ctx.fillText(first, pad, 144);
  if (second) ctx.fillText(second, pad, 178);
  // Progress along the board, one segment a column.
  if (face.stage) {
    const gap = 8;
    const seg = (W - pad * 2 - gap * (face.stage.of - 1)) / face.stage.of;
    const lit = face.status.color === COLORS.inkSoft ? '#c9ced8' : face.status.color;
    for (let i = 0; i < face.stage.of; i += 1) {
      rounded(ctx, pad + i * (seg + gap), 204, seg, 14, 7, i < face.stage.step ? lit : '#2c303a');
    }
    ctx.fillStyle = '#c3c8d2';
    ctx.font = `500 22px ${UI_FONT}`;
    ctx.fillText(`Step ${String(face.stage.step)} of ${String(face.stage.of)} · ${face.stage.label}`, pad, 245);
  } else if (face.hasTask) {
    ctx.fillStyle = COLORS.danger;
    ctx.font = `700 26px ${UI_FONT}`;
    ctx.fillText('Blocked', pad, 222);
  }
  if (face.pullRequest) {
    ctx.fillStyle = '#9aa0ad';
    ctx.font = `500 22px ${UI_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(face.pullRequest, W - pad, 245);
    ctx.textAlign = 'left';
  }
  // Activity.
  rounded(ctx, pad - 8, 272, W - pad * 2 + 16, 62, 14, '#1d2029');
  ctx.fillStyle = '#d5d9e1';
  ctx.font = `500 25px ${UI_FONT}`;
  ctx.fillText(fit(ctx, face.activity, W - pad * 2 - 16), pad + 4, 304);
  ctx.fillStyle = '#5e6472';
  ctx.font = `700 14px ${UI_FONT}`;
  ctx.fillText(fit(ctx, face.project, 300), pad, 352);
  if (face.source) {
    ctx.textAlign = 'right';
    ctx.fillText(face.source, W - pad, 352);
    ctx.textAlign = 'left';
  }
  return done(canvas);
}
