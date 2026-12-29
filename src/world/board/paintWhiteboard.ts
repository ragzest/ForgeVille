import { CanvasTexture, SRGBColorSpace } from 'three';
import { MONO_FONT, UI_FONT } from '../../ui/fonts.ts';
import type { OfficePullRequest } from '../../office/officeState.ts';
import { assigneeLine, progress, type OfficeBoard } from './officeBoard.ts';
import { OFFICE_INK, OFFICE_PAPER, PRIORITY_MAGNET, PR_TAG, avatarColor, hash, initials, noteJitter, wrapTitle } from './whiteboard.ts';

/**
 * Paints the realistic whiteboard: glossy board with faint ghosting from old
 * marker, hand-drawn column headings and lanes, and paper sticky notes with
 * soft shadows, a curled corner, a priority magnet, and the assignee's avatar.
 * Repainted only when the board's key changes, so it costs nothing per frame.
 */

export const BOARD_PX = { width: 2048, height: 732 } as const;

const font = (size: number, weight = 600, family = UI_FONT) => `${String(weight)} ${String(size)}px ${family}`;

/** Notes per column that fit on the wall; the rest read "+N more". */
export const WALL_CARDS = 4;

export function paintWhiteboard(board: OfficeBoard, selected: string | null = null): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = BOARD_PX.width;
  canvas.height = BOARD_PX.height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;
  ctx.textBaseline = 'middle';

  paintSurface(ctx);
  paintHeader(ctx, board);

  const top = 96;
  const left = 18;
  const lane = (BOARD_PX.width - left * 2) / board.columns.length;
  board.columns.forEach((col, i) => {
    const x = left + i * lane;
    const ink = OFFICE_INK[col.column];
    const count = col.cards.length + (col.column === 'done' ? board.hiddenDone : 0);
    // Column heading in marker, underlined with a slightly wavy stroke.
    ctx.fillStyle = ink;
    ctx.font = font(30, 650);
    ctx.textAlign = 'center';
    ctx.fillText(col.label, x + lane / 2 - 16, top + 6);
    const labelWidth = ctx.measureText(col.label).width;
    // Count in a hand-drawn circle.
    const cx = x + lane / 2 - 16 + labelWidth / 2 + 26;
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.ellipse(cx, top + 6, 17, 15, 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = font(count > 99 ? 16 : 22, 700);
    ctx.fillText(String(count), cx, top + 7);
    ctx.textAlign = 'left';
    marker(ctx, ink, 4, [
      [x + 22, top + 30],
      [x + lane - 22, top + 32],
    ], hash(col.column));
    if (i > 0) {
      marker(ctx, 'rgba(60,70,90,0.55)', 3, [
        [x, top - 12],
        [x + 2, BOARD_PX.height - 24],
      ], hash(col.label));
    }

    const shown = col.cards.slice(0, WALL_CARDS);
    const more = count - shown.length;
    if (shown.length === 0) {
      ctx.fillStyle = 'rgba(60,70,90,0.35)';
      ctx.font = font(24, 500);
      ctx.textAlign = 'center';
      ctx.fillText('— clear —', x + lane / 2, top + 110);
      ctx.textAlign = 'left';
    }
    shown.forEach((card, k) => {
      const size = 124;
      const { tilt, dx } = noteJitter(card.id);
      paintNote(ctx, {
        cx: x + lane / 2 + dx,
        cy: top + 58 + k * 134 + size / 2,
        w: lane - 40,
        h: size,
        tilt,
        paper: OFFICE_PAPER[col.column],
        key: card.detail ? `${card.key} · ${card.detail}` : card.key,
        title: card.title,
        assignee: assigneeLine(card),
        avatarName: card.assignees[0]?.name ?? 'Unassigned',
        magnet: card.priority ? PRIORITY_MAGNET[card.priority] : null,
        pr: card.pullRequest && card.kind !== 'pull-request' ? card.pullRequest : null,
        selected: card.id === selected,
        blocked: col.column === 'blocked',
      });
    });
    if (more > 0) {
      ctx.fillStyle = ink;
      ctx.font = font(24, 600);
      ctx.fillText(`+${String(more)} more →`, x + 24, BOARD_PX.height - 20);
    }
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function paintSurface(ctx: CanvasRenderingContext2D) {
  const { width, height } = BOARD_PX;
  // Melamine white with a soft sheen across the top-left, where the ceiling lights catch it.
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#fbfcfd');
  base.addColorStop(0.5, '#f2f4f6');
  base.addColorStop(1, '#e9ecef');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  const sheen = ctx.createRadialGradient(width * 0.28, height * 0.1, 10, width * 0.28, height * 0.1, width * 0.45);
  sheen.addColorStop(0, 'rgba(255,255,255,0.85)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);
  // Ghosting: faint smears from markers that were wiped, never quite gone.
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const h = hash(`ghost-${String(i)}`);
    const x = (h % width);
    const y = 90 + ((h >>> 11) % (height - 120));
    const len = 60 + ((h >>> 5) % 220);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(60,90,160,0.03)' : 'rgba(40,40,50,0.025)';
    ctx.lineWidth = 6 + (h % 14);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y + ((h >>> 3) % 30) - 15, x + len, y + ((h >>> 7) % 20) - 10);
    ctx.stroke();
  }
}

const SYNC_INK: Readonly<Record<OfficeBoard['syncTone'], string>> = { neutral: '#55607a', ok: '#1f7a4d', busy: '#1f5fa8', error: '#c22f2f' };

function paintHeader(ctx: CanvasRenderingContext2D, board: OfficeBoard) {
  const { width } = BOARD_PX;
  const done = progress(board);
  const barW = 260;
  const barX = width - barW - 36;
  ctx.font = font(24, 600);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1f7a4d';
  ctx.fillText(done.label, barX - 18, 40);
  const doneW = ctx.measureText(done.label).width;
  ctx.fillStyle = SYNC_INK[board.syncTone];
  ctx.font = font(22, 500);
  const syncRight = barX - 18 - doneW - 30;
  ctx.fillText(board.syncLabel, syncRight, 40);
  const syncW = ctx.measureText(board.syncLabel).width;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1d2a44';
  ctx.font = font(38, 700);
  const maxHeading = syncRight - syncW - 60;
  let heading = board.heading;
  while (heading.length > 4 && ctx.measureText(heading).width > maxHeading) heading = `${heading.slice(0, -2)}…`;
  ctx.fillText(heading, 30, 40);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1f7a4d';
  ctx.beginPath();
  ctx.roundRect(barX, 26, barW, 28, 14);
  ctx.stroke();
  if (done.ratio > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(barX + 4, 30, Math.max(20, (barW - 8) * done.ratio), 20, 10);
    ctx.clip();
    // Hatched fill, like someone coloured it in with a marker.
    ctx.strokeStyle = 'rgba(31,122,77,0.85)';
    ctx.lineWidth = 5;
    for (let x = barX - 20; x < barX + barW; x += 9) {
      ctx.beginPath();
      ctx.moveTo(x, 54);
      ctx.lineTo(x + 22, 26);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** A marker stroke with a little wobble. */
function marker(ctx: CanvasRenderingContext2D, color: string, width: number, points: readonly (readonly [number, number])[], seed: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const [first, ...rest] = points;
  if (!first) return;
  ctx.moveTo(first[0], first[1]);
  let prev = first;
  rest.forEach((p, i) => {
    const wob = (((seed >>> (i * 3)) % 9) - 4) * 1.2;
    ctx.quadraticCurveTo((prev[0] + p[0]) / 2 + wob, (prev[1] + p[1]) / 2 - wob, p[0], p[1]);
    prev = p;
  });
  ctx.stroke();
}

interface NoteSpec {
  cx: number;
  cy: number;
  w: number;
  h: number;
  tilt: number;
  paper: string;
  key: string;
  title: string;
  assignee: string;
  avatarName: string;
  magnet: string | null;
  pr: OfficePullRequest | null;
  selected: boolean;
  blocked: boolean;
}

function paintNote(ctx: CanvasRenderingContext2D, n: NoteSpec) {
  const { w, h } = n;
  ctx.save();
  ctx.translate(n.cx, n.cy);
  ctx.rotate(n.tilt);
  const x0 = -w / 2;
  const y0 = -h / 2;

  if (n.selected) {
    // The selected note glows: someone is holding it under the light.
    ctx.save();
    ctx.shadowColor = 'rgba(255,138,91,0.95)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = 'rgba(255,138,91,0.9)';
    ctx.fillRect(x0 - 6, y0 - 6, w + 12, h + 12);
    ctx.restore();
  }

  // Paper with a soft shadow that falls down and right; the curled bottom corner lifts off the board.
  ctx.save();
  ctx.shadowColor = 'rgba(20,25,40,0.28)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 7;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + w, y0);
  ctx.lineTo(x0 + w, y0 + h - 16);
  ctx.quadraticCurveTo(x0 + w - 4, y0 + h - 2, x0 + w - 22, y0 + h + 2);
  ctx.lineTo(x0, y0 + h);
  ctx.closePath();
  ctx.fillStyle = n.paper;
  ctx.fill();
  ctx.restore();

  // Adhesive strip at the top is a touch darker; the paper falls into light toward the curl.
  const shade = ctx.createLinearGradient(0, y0, 0, y0 + h);
  shade.addColorStop(0, 'rgba(0,0,0,0.07)');
  shade.addColorStop(0.16, 'rgba(0,0,0,0.0)');
  shade.addColorStop(0.75, 'rgba(255,255,255,0.10)');
  shade.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = shade;
  ctx.fillRect(x0, y0, w, h);
  const curl = ctx.createLinearGradient(x0 + w - 30, y0 + h - 30, x0 + w, y0 + h);
  curl.addColorStop(0, 'rgba(0,0,0,0)');
  curl.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = curl;
  ctx.fillRect(x0 + w - 34, y0 + h - 34, 34, 36);

  // Text in pen.
  const pad = 14;
  ctx.fillStyle = '#26324a';
  ctx.font = font(19, 700, MONO_FONT);
  ctx.fillText(n.key, x0 + pad, y0 + 20);
  ctx.fillStyle = '#1b1b24';
  ctx.font = font(21, 550);
  const maxW = w - pad * 2;
  const lines = wrapTitle(n.title, (t) => ctx.measureText(t).width <= maxW, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, x0 + pad, y0 + 50 + i * 25);
  });

  // Assignee avatar dot and name along the bottom.
  const ay = y0 + h - 22;
  ctx.fillStyle = avatarColor(n.avatarName);
  ctx.beginPath();
  ctx.arc(x0 + pad + 12, ay, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = font(13, 700);
  ctx.textAlign = 'center';
  ctx.fillText(initials(n.avatarName), x0 + pad + 12, ay + 1);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(30,30,40,0.7)';
  ctx.font = font(17, 500);
  ctx.fillText(n.assignee, x0 + pad + 32, ay + 1);

  if (n.pr && !n.blocked) {
    // The linked pull request as a small tag in the top corner.
    const tag = PR_TAG[n.pr.state];
    const text = `PR #${String(n.pr.number)}`;
    ctx.font = font(15, 700);
    const tw = ctx.measureText(text).width + 16;
    ctx.fillStyle = tag.color;
    ctx.beginPath();
    ctx.roundRect(x0 + w - tw - 10, y0 + 9, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x0 + w - tw - 2, y0 + 21);
  }

  if (n.blocked) {
    // A red marker stamp across the corner.
    ctx.save();
    ctx.translate(x0 + w - 44, y0 + 22);
    ctx.rotate(-0.25);
    ctx.strokeStyle = 'rgba(194,47,47,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-34, -12, 68, 24);
    ctx.fillStyle = 'rgba(194,47,47,0.9)';
    ctx.font = font(15, 800);
    ctx.textAlign = 'center';
    ctx.fillText('STUCK', 0, 1);
    ctx.restore();
  }

  if (n.magnet) {
    // A round magnet pinning the note: shaded dome with a highlight.
    const mx = x0 + w / 2;
    const my = y0 + 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    const dome = ctx.createRadialGradient(mx - 4, my - 4, 2, mx, my, 13);
    dome.addColorStop(0, '#ffffff');
    dome.addColorStop(0.25, n.magnet);
    dome.addColorStop(1, shadeOf(n.magnet));
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** The same hue, darker: the far side of a magnet. */
function shadeOf(hex: string): string {
  const v = parseInt(hex.slice(1), 16);
  const r = Math.round(((v >> 16) & 255) * 0.55);
  const g = Math.round(((v >> 8) & 255) * 0.55);
  const b = Math.round((v & 255) * 0.55);
  return `rgb(${String(r)},${String(g)},${String(b)})`;
}
