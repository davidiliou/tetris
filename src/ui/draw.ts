import { explosionFlash, explosionShake, explosionSparks, type Blast, type Shift } from '../game/bomb';
import { collides } from '../game/board';
import type { Game } from '../game/engine';
import { clearCellVisibility, lineClearPose } from '../game/lineClear';
import { magnetPose } from '../game/magnet';
import { planeCrashPose, planeExitPose, planeShotPose } from '../game/plane';
import { SHAPES, cellsOf } from '../game/pieces';
import type { Theme } from '../game/themes';
import {
  BOMB,
  COLS,
  HOURGLASS,
  MAGNET,
  PLANE,
  ROWS,
  type Grid,
  type Mino,
  type Piece,
  type PieceId,
  type PlaneShot,
} from '../game/types';

export interface LineClearView {
  grid: Grid;
  rows: number[];
  elapsed: number;
  count: number;
  reduced: boolean;
  blasts?: Blast[];
  destroyed?: Blast[];
  shifts?: Shift[];
}

export interface PlaneFlightView {
  exit: { x: number; y: number; elapsed: number } | null;
  shots: Array<PlaneShot & { elapsed: number }>;
  crash: { cells: Array<{ x: number; y: number }>; blasts: Array<{ x: number; y: number }>; elapsed: number } | null;
  reduced: boolean;
}

export interface MagnetFallView {
  before: Grid;
  shifts: Shift[];
  elapsed: number;
  reduced: boolean;
}

interface CellFx {
  /** Intensité du flash, de 0 à 1, vers la couleur d’effacement du thème. */
  hot?: number;
  alpha?: number;
  scale?: number;
  glow?: number;
}

interface Point {
  x: number;
  y: number;
}

function prepare(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (cssW < 2 || cssH < 2) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function roundPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function shade(hex: string, amount: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) =>
    Math.max(0, Math.min(255, ((value >> shift) & 255) + amount));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

function parseColor(input: string): [number, number, number] {
  if (input.startsWith('#')) {
    const value = Number.parseInt(input.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  const channels = input.match(/\d+/g);
  return [Number(channels?.[0] ?? 0), Number(channels?.[1] ?? 0), Number(channels?.[2] ?? 0)];
}

function mixToward(hex: string, target: string, amount: number): string {
  if (amount <= 0) return hex;
  const [red, green, blue] = parseColor(hex);
  const [toRed, toGreen, toBlue] = parseColor(target);
  const channel = (from: number, to: number) => Math.round(from + (to - from) * Math.min(1, amount));
  return `rgb(${channel(red, toRed)}, ${channel(green, toGreen)}, ${channel(blue, toBlue)})`;
}

function colorAlpha(input: string, alpha: number): string {
  const [red, green, blue] = parseColor(input);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function blockRadius(theme: Theme, edge: number): number {
  if (theme.style === 'pixel' || theme.style === 'code') return Math.min(1.5, edge * 0.08);
  if (theme.style === 'candy' || theme.style === 'water') return edge * 0.46;
  if (theme.style === 'soft') return edge * 0.34;
  if (theme.style === 'crystal') return edge * 0.08;
  if (theme.style === 'grain' || theme.style === 'magma') return edge * 0.12;
  if (theme.style === 'frost') return edge * 0.18;
  if (theme.style === 'festive') return edge * 0.22;
  if (theme.style === 'neon') return edge * 0.16;
  return edge * 0.22;
}

function hash2(x: number, y: number): number {
  let n = Math.imul(x + 13, 374761393) ^ Math.imul(y + 29, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

const CODE_GLYPHS = '01<>[]{}#+*$@%&';

function paintMotif(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  width: number,
  height: number,
  cell: number,
): void {
  const style = theme.style;
  if (style !== 'crystal' && style !== 'water' && style !== 'magma' && style !== 'grain' && style !== 'frost' && style !== 'code') {
    return;
  }
  ctx.save();
  const cols = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(height / cell));
  if (style === 'grain') {
    ctx.save();
    ctx.lineWidth = 1;
    for (let y = 5; y < height; y += 6) {
      ctx.strokeStyle = y % 12 === 0 ? 'rgba(74, 42, 18, 0.45)' : 'rgba(240, 210, 160, 0.08)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      const wobble = Math.sin(y * 0.33) * 2.2;
      ctx.bezierCurveTo(width * 0.33, y + wobble, width * 0.66, y - wobble, width, y + wobble * 0.4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const h = hash2(x, y + (style === 'code' ? 3 : 0));
      const cx = x * cell + ((h % 17) / 17) * cell;
      const cy = y * cell + (((h >> 4) % 19) / 19) * cell;
      if (style === 'crystal' && h % 5 === 0) {
        const arm = (h % 3) + 0.7;
        ctx.fillStyle = h % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(186, 214, 255, 0.75)';
        ctx.fillRect(cx, cy - arm, 1.3, arm * 2);
        ctx.fillRect(cx - arm, cy, arm * 2, 1.3);
      } else if (style === 'water' && h % 4 === 0) {
        const radius = 1.6 + (h % 5);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(190, 240, 255, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.32)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (style === 'magma' && h % 6 === 0) {
        const radius = cell * 0.42;
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        glow.addColorStop(0, 'rgba(255, 150, 40, 0.55)');
        glow.addColorStop(1, 'rgba(255, 40, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      } else if (style === 'frost' && h % 3 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(cx, cy, h % 2 === 0 ? 1.6 : 1, 1);
      } else if (style === 'code' && h % 2 === 0) {
        ctx.fillStyle = 'rgba(80, 255, 120, 0.22)';
        ctx.font = `${Math.max(8, cell * 0.38)}px "IBM Plex Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(CODE_GLYPHS[h % CODE_GLYPHS.length] ?? '0', x * cell + cell / 2, y * cell + cell / 2);
      }
    }
  }
  ctx.restore();
}

function gemPath(ctx: CanvasRenderingContext2D, px: number, py: number, edge: number): void {
  const cx = px + edge / 2;
  const cy = py + edge / 2;
  const radius = edge * 0.52;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function paintBlock(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  edge: number,
  color: string,
  mode: 'solid' | 'ghost' | 'active',
  theme: Theme,
  fx?: CellFx,
  mark = 0,
): void {
  const hot = Math.min(1, fx?.hot ?? 0);
  const paint = mixToward(color, theme.clear, hot);
  const radius = blockRadius(theme, edge);
  const textured = theme.style === 'crystal' || theme.style === 'water' || theme.style === 'magma'
    || theme.style === 'grain' || theme.style === 'frost' || theme.style === 'code';
  ctx.save();
  if (theme.style === 'crystal') gemPath(ctx, px, py, edge);
  else roundPath(ctx, px, py, edge, edge, radius);

  if (mode === 'ghost') {
    if (theme.style === 'grain') {
      ctx.globalAlpha *= 0.95;
      ctx.strokeStyle = '#140c08';
      ctx.lineWidth = Math.max(2.8, edge * 0.16);
      ctx.stroke();
      ctx.strokeStyle = mixToward(color, '#f6e6c8', 0.62);
      ctx.lineWidth = Math.max(1.6, edge * 0.08);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (theme.ghost === 'soft') {
      ctx.globalAlpha *= 0.4;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, edge * 0.07);
      ctx.stroke();
    } else {
      ctx.globalAlpha *= theme.ghost === 'glow' ? 0.95 : 0.9;
      ctx.strokeStyle = theme.style === 'frost' ? '#f7fbff' : color;
      ctx.lineWidth = Math.max(1.7, edge * (theme.style === 'pixel' || theme.style === 'code' ? 0.14 : 0.09));
      if (theme.ghost === 'glow') {
        ctx.shadowColor = color;
        ctx.shadowBlur = edge * 0.9;
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const glow = fx?.glow ?? 0;
  const neon = theme.style === 'neon';
  const castsGlow = neon || theme.style === 'crystal' || theme.style === 'magma' || theme.style === 'water';
  if (castsGlow || glow > 0 || (mode === 'active' && theme.style !== 'pixel' && theme.style !== 'code' && theme.style !== 'grain')) {
    ctx.shadowColor = glow > 0 ? theme.clear : color;
    ctx.shadowBlur = edge * (neon || theme.style === 'magma' ? 0.75 : glow > 0 ? 0.35 + glow * 0.55 : 0.35);
  }

  if (theme.style === 'pixel' || hot > 0.72) {
    ctx.fillStyle = paint;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = theme.style === 'pixel' && hot < 0.45 ? shade(color, -60) : colorAlpha(theme.clear, 0.55);
    ctx.lineWidth = theme.style === 'pixel' ? Math.max(1, edge * 0.1) : 1;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (textured) {
    paintTextured(ctx, px, py, edge, color, theme, mark);
    ctx.shadowBlur = 0;
    if (hot > 0) {
      ctx.fillStyle = colorAlpha(theme.clear, hot * 0.82);
      if (theme.style === 'crystal') gemPath(ctx, px, py, edge);
      else roundPath(ctx, px, py, edge, edge, radius);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const top = theme.style === 'soft' ? shade(color, 28) : shade(color, neon ? -10 : 55);
  const bottom = theme.style === 'soft' ? shade(color, -12) : shade(color, neon ? -45 : -35);
  const gradient = ctx.createLinearGradient(px, py, px + edge, py + edge);
  gradient.addColorStop(0, top);
  gradient.addColorStop(neon ? 0.2 : 0.42, paint);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.shadowBlur = 0;

  if (neon) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, edge * 0.1);
    ctx.stroke();
  } else {
    ctx.strokeStyle = theme.style === 'soft' ? 'rgba(255,255,255,0.28)' : 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (theme.style === 'festive') {
    ctx.save();
    roundPath(ctx, px, py, edge, edge, radius);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(px, py, edge, edge * 0.28);
    ctx.restore();
  } else if (theme.style !== 'neon') {
    const highlight = theme.style === 'candy' ? 0.55 : 0.38;
    const cap = theme.style === 'candy' ? 0.34 : 0.2;
    roundPath(ctx, px + edge * 0.16, py + edge * 0.1, edge * (theme.style === 'candy' ? 0.52 : 0.4), edge * cap, radius * 0.5);
    ctx.fillStyle = `rgba(255, 255, 255, ${highlight})`;
    ctx.fill();
  }
  ctx.restore();
}

function paintTextured(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  edge: number,
  color: string,
  theme: Theme,
  mark: number,
): void {
  if (theme.style === 'crystal') {
    const gradient = ctx.createLinearGradient(px, py, px + edge, py + edge);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.28, shade(color, 40));
    gradient.addColorStop(1, shade(color, -50));
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1, edge * 0.06);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + edge * 0.5, py + edge * 0.08);
    ctx.lineTo(px + edge * 0.22, py + edge * 0.78);
    ctx.lineTo(px + edge * 0.5, py + edge * 0.48);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fill();
    return;
  }

  if (theme.style === 'water') {
    const gradient = ctx.createLinearGradient(px, py, px, py + edge);
    gradient.addColorStop(0, shade(color, 50));
    gradient.addColorStop(0.45, color);
    gradient.addColorStop(1, shade(color, -40));
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1, edge * 0.06);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(px + edge * 0.32, py + edge * 0.28, edge * 0.16, edge * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(px + edge * 0.68, py + edge * 0.62, edge * 0.1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (theme.style === 'magma') {
    ctx.fillStyle = shade(color, -55);
    ctx.fill();
    ctx.shadowBlur = 0;
    const core = ctx.createRadialGradient(px + edge * 0.5, py + edge * 0.55, edge * 0.05, px + edge * 0.5, py + edge * 0.5, edge * 0.42);
    core.addColorStop(0, '#fff6c8');
    core.addColorStop(0.45, color);
    core.addColorStop(1, shade(color, -35));
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.ellipse(px + edge * 0.5, py + edge * 0.55, edge * 0.32, edge * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 8, 0, 0.65)';
    ctx.lineWidth = Math.max(1, edge * 0.045);
    ctx.beginPath();
    ctx.moveTo(px + edge * 0.2, py + edge * 0.35);
    ctx.lineTo(px + edge * 0.48, py + edge * 0.55);
    ctx.lineTo(px + edge * 0.32, py + edge * 0.78);
    ctx.moveTo(px + edge * 0.62, py + edge * 0.28);
    ctx.lineTo(px + edge * 0.7, py + edge * 0.62);
    ctx.stroke();
    ctx.strokeStyle = shade(color, -70);
    ctx.lineWidth = Math.max(1.5, edge * 0.08);
    roundPath(ctx, px, py, edge, edge, blockRadius(theme, edge));
    ctx.stroke();
    return;
  }

  if (theme.style === 'grain') {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowBlur = 0;
    const [red, green, blue] = parseColor(color);
    const tone = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
    ctx.save();
    roundPath(ctx, px, py, edge, edge, blockRadius(theme, edge));
    ctx.clip();
    ctx.strokeStyle = tone > 0.55 ? 'rgba(72, 40, 16, 0.38)' : 'rgba(255, 228, 190, 0.3)';
    ctx.lineWidth = Math.max(1, edge * 0.045);
    for (let band = 0; band < 4; band += 1) {
      const y = py + edge * (0.18 + band * 0.2) + ((mark + band) % 3) - 1;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.bezierCurveTo(px + edge * 0.35, y + 1.6, px + edge * 0.7, y - 1.4, px + edge, y + 0.4);
      ctx.stroke();
    }
    const bevel = Math.max(2.2, edge * 0.11);
    const radius = blockRadius(theme, edge);
    ctx.lineWidth = bevel;
    ctx.strokeStyle = 'rgba(28, 14, 6, 0.9)';
    roundPath(ctx, px + bevel * 0.35, py + bevel * 0.35, edge, edge, radius);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 236, 214, 0.92)';
    roundPath(ctx, px - bevel * 0.35, py - bevel * 0.35, edge, edge, radius);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (theme.style === 'frost') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.fillStyle = colorAlpha(color, 0.62);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1.4, edge * 0.07);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    const ticks: Array<[number, number, number, number]> = [
      [px + 2, py + edge * 0.22, px + edge * 0.18, py + 2],
      [px + edge - 2, py + edge * 0.2, px + edge * 0.82, py + 2],
      [px + 2, py + edge * 0.78, px + edge * 0.16, py + edge - 2],
    ];
    for (const [x1, y1, x2, y2] of ticks) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    return;
  }

  ctx.fillStyle = '#031208';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.4, edge * 0.08);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `700 ${Math.max(8, edge * 0.42)}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const glyph = CODE_GLYPHS[Math.abs(mark) % CODE_GLYPHS.length] ?? '0';
  const second = CODE_GLYPHS[Math.abs(mark * 3 + 5) % CODE_GLYPHS.length] ?? '1';
  ctx.fillText(glyph, px + edge * 0.36, py + edge * 0.42);
  ctx.globalAlpha *= 0.75;
  ctx.font = `600 ${Math.max(7, edge * 0.28)}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.fillText(second, px + edge * 0.7, py + edge * 0.68);
}

function fuseAmount(now: number, reduced: boolean): number {
  if (reduced) return 0.85;
  return 0.5 + 0.5 * Math.sin(now / 80);
}

/** Silhouette nez en bas, dans une boîte 300×100. Les couleurs ne suivent pas le thème. */
function traceJet(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(150, 96);
  ctx.lineTo(168, 74);
  ctx.lineTo(286, 52);
  ctx.lineTo(278, 36);
  ctx.lineTo(164, 46);
  ctx.lineTo(162, 28);
  ctx.lineTo(196, 24);
  ctx.lineTo(188, 14);
  ctx.lineTo(158, 18);
  ctx.lineTo(168, 4);
  ctx.lineTo(150, 10);
  ctx.lineTo(132, 4);
  ctx.lineTo(142, 18);
  ctx.lineTo(112, 14);
  ctx.lineTo(104, 24);
  ctx.lineTo(138, 28);
  ctx.lineTo(136, 46);
  ctx.lineTo(22, 36);
  ctx.lineTo(14, 52);
  ctx.lineTo(132, 74);
  ctx.closePath();
}

function paintEngine(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#d7dee8';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1208';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 2, y - 2, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#f4d78a';
  ctx.fill();
}

function paintPlane(ctx: CanvasRenderingContext2D, px: number, py: number, cell: number, ghost: boolean): void {
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(cell / 100, cell / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (ghost) {
    traceJet(ctx);
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#10141c';
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#f4f8ff';
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(146, 18);
  ctx.lineTo(150, 2);
  ctx.lineTo(154, 18);
  ctx.closePath();
  ctx.fillStyle = '#ffb15a';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(148, 16);
  ctx.lineTo(150, 6);
  ctx.lineTo(152, 16);
  ctx.closePath();
  ctx.fillStyle = '#fff1c4';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(138, 58);
  ctx.lineTo(16, 48);
  ctx.lineTo(24, 32);
  ctx.lineTo(146, 40);
  ctx.closePath();
  ctx.fillStyle = '#8ea0b6';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(138, 58);
  ctx.lineTo(16, 48);
  ctx.lineTo(28, 42);
  ctx.lineTo(142, 50);
  ctx.closePath();
  ctx.fillStyle = '#e7eef6';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(162, 58);
  ctx.lineTo(284, 48);
  ctx.lineTo(276, 32);
  ctx.lineTo(154, 40);
  ctx.closePath();
  ctx.fillStyle = '#66788e';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(162, 58);
  ctx.lineTo(284, 48);
  ctx.lineTo(272, 42);
  ctx.lineTo(158, 50);
  ctx.closePath();
  ctx.fillStyle = '#c5d0de';
  ctx.fill();

  paintEngine(ctx, 22, 40);
  paintEngine(ctx, 278, 40);

  ctx.beginPath();
  ctx.moveTo(112, 26);
  ctx.lineTo(138, 22);
  ctx.lineTo(136, 16);
  ctx.lineTo(108, 18);
  ctx.closePath();
  ctx.moveTo(188, 26);
  ctx.lineTo(162, 22);
  ctx.lineTo(164, 16);
  ctx.lineTo(192, 18);
  ctx.closePath();
  ctx.fillStyle = '#9aabbf';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(150, 8);
  ctx.lineTo(166, 22);
  ctx.lineTo(150, 26);
  ctx.lineTo(134, 22);
  ctx.closePath();
  ctx.fillStyle = '#d5deea';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(150, 10);
  ctx.lineTo(160, 20);
  ctx.lineTo(150, 24);
  ctx.closePath();
  ctx.fillStyle = '#f7fbff';
  ctx.fill();

  const body = ctx.createLinearGradient(134, 0, 166, 0);
  body.addColorStop(0, '#f7fbff');
  body.addColorStop(0.45, '#c5d0de');
  body.addColorStop(1, '#5e7086');
  ctx.beginPath();
  ctx.moveTo(150, 94);
  ctx.quadraticCurveTo(168, 86, 164, 62);
  ctx.lineTo(158, 24);
  ctx.lineTo(142, 24);
  ctx.lineTo(136, 62);
  ctx.quadraticCurveTo(132, 86, 150, 94);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(150, 90);
  ctx.lineTo(156, 64);
  ctx.lineTo(150, 28);
  ctx.lineTo(146, 64);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(150, 97);
  ctx.lineTo(162, 78);
  ctx.lineTo(150, 84);
  ctx.lineTo(138, 78);
  ctx.closePath();
  ctx.fillStyle = '#ff5a32';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(150, 94);
  ctx.lineTo(157, 82);
  ctx.lineTo(150, 86);
  ctx.lineTo(143, 82);
  ctx.closePath();
  ctx.fillStyle = '#ffe08a';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(150, 86, 5, 3.2, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#121820';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(150, 66, 7.5, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#143e66';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(147, 60, 3, 5, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  traceJet(ctx);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#121820';
  ctx.stroke();
  ctx.restore();
}

function paintHourglass(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  now: number,
  reduced: boolean,
  ghost: boolean,
): void {
  const flow = reduced ? 0.62 : (now % 1600) / 1600;
  const upper = 1 - flow;
  ctx.save();
  ctx.translate(px, py);
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.6, size * 0.07);
  ctx.strokeStyle = ghost ? '#f4f8ff' : '#1a1208';
  const gold = '#f6c445';
  const sand = '#e08914';
  const glass = ghost ? 'rgba(255,255,255,0.22)' : '#fff8e4';
  const left = size * 0.18;
  const right = size * 0.82;
  ctx.fillStyle = gold;
  ctx.fillRect(left, size * 0.06, right - left, size * 0.1);
  ctx.strokeRect(left, size * 0.06, right - left, size * 0.1);
  ctx.fillRect(left, size * 0.84, right - left, size * 0.1);
  ctx.strokeRect(left, size * 0.84, right - left, size * 0.1);

  const upperBulb = new Path2D();
  upperBulb.moveTo(left, size * 0.18);
  upperBulb.lineTo(right, size * 0.18);
  upperBulb.lineTo(size * 0.56, size * 0.48);
  upperBulb.lineTo(size * 0.44, size * 0.48);
  upperBulb.closePath();
  ctx.fillStyle = glass;
  ctx.fill(upperBulb);
  ctx.stroke(upperBulb);

  const lowerBulb = new Path2D();
  lowerBulb.moveTo(left, size * 0.82);
  lowerBulb.lineTo(right, size * 0.82);
  lowerBulb.lineTo(size * 0.56, size * 0.52);
  lowerBulb.lineTo(size * 0.44, size * 0.52);
  lowerBulb.closePath();
  ctx.fillStyle = glass;
  ctx.fill(lowerBulb);
  ctx.stroke(lowerBulb);

  ctx.save();
  ctx.clip(upperBulb);
  ctx.fillStyle = sand;
  ctx.fillRect(left, size * 0.18, right - left, size * 0.3 * upper);
  ctx.restore();
  ctx.save();
  ctx.clip(lowerBulb);
  ctx.fillStyle = gold;
  const pile = size * 0.3 * flow;
  ctx.fillRect(left, size * 0.82 - pile, right - left, pile + 1);
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(size * 0.36, size * 0.28, size * 0.05, size * 0.08, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintMagnet(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  ghost: boolean,
): void {
  const cx = px + size * 0.5;
  const cy = py + size * 0.46;
  const radius = size * 0.3;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.4, size * 0.16);
  ctx.strokeStyle = ghost ? '#f4f8ff' : '#d0122f';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI, 0);
  ctx.stroke();
  ctx.strokeStyle = ghost ? '#10141c' : '#7a1020';
  ctx.lineWidth = Math.max(1.2, size * 0.045);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI, 0);
  ctx.stroke();
  const leg = size * 0.28;
  ctx.strokeStyle = ghost ? '#f4f8ff' : '#d0122f';
  ctx.lineWidth = Math.max(2.4, size * 0.16);
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx - radius, cy + leg);
  ctx.moveTo(cx + radius, cy);
  ctx.lineTo(cx + radius, cy + leg);
  ctx.stroke();
  ctx.fillStyle = ghost ? '#10141c' : '#f4f7fb';
  const tipW = size * 0.16;
  const tipH = size * 0.12;
  ctx.fillRect(cx - radius - tipW / 2, cy + leg - tipH, tipW, tipH);
  ctx.fillRect(cx + radius - tipW / 2, cy + leg - tipH, tipW, tipH);
  ctx.fillStyle = '#ffd15c';
  ctx.beginPath();
  ctx.arc(cx, py + size * 0.18, Math.max(1.4, size * 0.06), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintBomb(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  edge: number,
  spark: number,
  ghost: boolean,
): void {
  const cx = px + edge * 0.5;
  const cy = py + edge * 0.64;
  const radius = edge * 0.34;
  const tipX = px + edge * 0.7;
  const tipY = py + edge * 0.06;
  const hot = ghost ? 0.75 : 0.62 + 0.38 * spark;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ghost ? 'rgba(214, 186, 148, 0.9)' : '#8d6242';
  ctx.lineWidth = Math.max(1.7, edge * 0.09);
  ctx.beginPath();
  ctx.moveTo(cx + radius * 0.15, cy - radius * 0.78);
  ctx.quadraticCurveTo(cx + edge * 0.2, py + edge * 0.28, tipX, tipY);
  ctx.stroke();

  ctx.save();
  ctx.translate(tipX, tipY);
  const ray = edge * (0.11 + 0.09 * spark);
  ctx.strokeStyle = `rgba(255, 236, 180, ${hot})`;
  ctx.lineWidth = Math.max(1, edge * 0.055);
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI + spark;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * ray * 0.25, Math.sin(angle) * ray * 0.25);
    ctx.lineTo(Math.cos(angle) * ray, Math.sin(angle) * ray);
    ctx.stroke();
  }
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, ray * 1.15);
  glow.addColorStop(0, `rgba(255, 250, 230, ${0.95 * hot})`);
  glow.addColorStop(0.45, `rgba(255, 168, 32, ${0.8 * hot})`);
  glow.addColorStop(1, 'rgba(255, 70, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, ray * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (ghost) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(236, 236, 245, 0.9)';
    ctx.lineWidth = Math.max(1.4, edge * 0.07);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const body = ctx.createRadialGradient(cx - radius * 0.38, cy - radius * 0.42, radius * 0.08, cx, cy, radius);
  body.addColorStop(0, '#5e5e6a');
  body.addColorStop(0.4, '#141418');
  body.addColorStop(1, '#050506');
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + Math.max(1.5, edge * 0.06), 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.7, edge * 0.07);
  ctx.strokeStyle = '#f0dcc0';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1, edge * 0.04);
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx - radius * 0.32, cy - radius * 0.32, radius * 0.26, radius * 0.15, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBombAt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  now: number,
  reduced: boolean,
  ghost: boolean,
  fx?: CellFx,
): void {
  const inset = Math.max(1, size * 0.08);
  const px = x * size + inset;
  const py = y * size + inset;
  const edge = size - inset * 2;
  ctx.save();
  if (fx?.alpha !== undefined) ctx.globalAlpha = fx.alpha;
  if (fx?.scale && fx.scale !== 1) {
    const cx = x * size + size / 2;
    const cy = y * size + size / 2;
    ctx.translate(cx, cy);
    ctx.scale(fx.scale, fx.scale);
    ctx.translate(-cx, -cy);
  }
  paintBomb(ctx, px, py, edge, fuseAmount(now, reduced), ghost);
  ctx.restore();
}

function paintGridMino(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  id: Mino,
  theme: Theme,
  now: number,
  reduced: boolean,
  fx?: CellFx,
): void {
  if (id === BOMB) {
    drawBombAt(ctx, x, y, size, now, reduced, false, fx);
    return;
  }
  if (id === HOURGLASS) {
    paintHourglass(ctx, x * size, y * size, size, now, reduced, false);
    return;
  }
  if (id === MAGNET) {
    paintMagnet(ctx, x * size, y * size, size, false);
    return;
  }
  if (id === PLANE) return;
  drawCell(ctx, x, y, size, theme.colors[id], 'solid', theme, fx);
}

function drawPiece(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  size: number,
  theme: Theme,
  mode: 'solid' | 'ghost' | 'active',
  now: number,
  reduced: boolean,
  glide = 0,
  grid: Grid | null = null,
): void {
  if (piece.id === PLANE) {
    const offset = mode === 'active' ? glide : 0;
    const top = (piece.y + offset) * size;
    const nextBlocked = offset > 0 && grid !== null && collides(grid, { ...piece, y: piece.y + 1 });
    if (nextBlocked) {
      ctx.save();
      ctx.beginPath();
      const clipBottom = Math.min((piece.y + 1) * size, ROWS * size);
      ctx.rect(piece.x * size - size, 0, size * 5, Math.max(0, clipBottom));
      ctx.clip();
      paintPlane(ctx, piece.x * size, top, size, false);
      ctx.restore();
      return;
    }
    paintPlane(ctx, piece.x * size, top, size, mode === 'ghost');
    return;
  }
  for (const block of cellsOf(piece)) {
    if (block.x < 0 || block.x >= COLS || block.y < 0 || block.y >= ROWS) continue;
    if (piece.id === BOMB) {
      drawBombAt(ctx, block.x, block.y, size, now, reduced, mode === 'ghost');
      continue;
    }
    if (piece.id === HOURGLASS) {
      paintHourglass(ctx, block.x * size, block.y * size, size, now, reduced, mode === 'ghost');
      continue;
    }
    if (piece.id === MAGNET) {
      paintMagnet(ctx, block.x * size, block.y * size, size, mode === 'ghost');
      continue;
    }
    drawCell(ctx, block.x, block.y, size, theme.colors[piece.id], mode, theme);
  }
}

const SPARK_COLORS = ['#fff7d6', '#ffe14a', '#ff9f43', '#ff5b3a', '#ffffff'];

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  mode: 'solid' | 'ghost' | 'active',
  theme: Theme,
  fx?: CellFx,
): void {
  const inset = Math.max(1, size * (theme.style === 'pixel' ? 0.06 : 0.08));
  const px = x * size + inset;
  const py = y * size + inset;
  const edge = size - inset * 2;
  ctx.save();
  if (fx?.alpha !== undefined) ctx.globalAlpha = fx.alpha;
  if (fx?.scale && fx.scale !== 1) {
    const cx = x * size + size / 2;
    const cy = y * size + size / 2;
    ctx.translate(cx, cy);
    ctx.scale(fx.scale, fx.scale);
    ctx.translate(-cx, -cy);
  }
  paintBlock(ctx, px, py, edge, color, mode, theme, fx, x * 13 + y * 29);
  ctx.restore();
}

function dropByRow(rows: number[]): number[] {
  const drops = new Array<number>(ROWS).fill(0);
  for (let y = 0; y < ROWS; y += 1) {
    let count = 0;
    for (const row of rows) if (row > y) count += 1;
    drops[y] = count;
  }
  return drops;
}

function paintClearWash(
  ctx: CanvasRenderingContext2D,
  rows: number[],
  cell: number,
  width: number,
  pose: ReturnType<typeof lineClearPose>,
  flashColor: string,
): void {
  if (pose.phase !== 'flash' && pose.phase !== 'sweep') return;
  const alpha = pose.phase === 'flash' ? (pose.tetris ? 0.62 : 0.42) * pose.flash : (pose.tetris ? 0.34 : 0.2) * pose.flash;
  if (alpha <= 0.01) return;
  ctx.fillStyle = colorAlpha(flashColor, alpha);
  for (const y of rows) {
    if (pose.phase === 'flash') {
      ctx.fillRect(0, y * cell, width, cell);
      continue;
    }
    if (!pose.tetris) {
      const edge = pose.sweep * width;
      ctx.fillRect(edge, y * cell, Math.max(0, width - edge), cell);
      continue;
    }
    const reach = pose.sweep * (width / 2);
    const mid = width / 2;
    const side = Math.max(0, mid - reach);
    ctx.fillRect(0, y * cell, side, cell);
    ctx.fillRect(mid + reach, y * cell, side, cell);
  }
}

export function drawBoard(
  canvas: HTMLCanvasElement,
  game: Game,
  flash: number,
  clear: LineClearView | null,
  theme: Theme,
  now = 0,
  reduced = false,
  flight: PlaneFlightView | null = null,
  magnet: MagnetFallView | null = null,
): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const cell = width / COLS;
  const blasts = clear?.blasts ?? [];
  const explosion = blasts.length > 0;
  const pose = clear ? lineClearPose(clear.elapsed, clear.count, clear.reduced, explosion) : null;
  const animating = Boolean(clear && pose && pose.phase !== 'done');
  const magnetNow = magnet ? magnetPose(magnet.elapsed, magnet.reduced || reduced) : null;
  const pulling = Boolean(magnet && magnetNow && !magnetNow.done && !animating);
  const grid = animating && clear ? clear.grid : pulling && magnet ? magnet.before : game.grid;
  const magnetShift =
    pulling && magnet ? new Map(magnet.shifts.map((shift) => [`${shift.x},${shift.from}`, shift.to])) : null;

  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, theme.background[0]);
  background.addColorStop(1, theme.background[1]);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  paintMotif(ctx, theme, width, height, cell);

  const inset = Math.max(1, cell * (theme.style === 'pixel' ? 0.08 : 0.1));
  const radius = theme.style === 'pixel' ? 1 : cell * 0.18;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      roundPath(ctx, x * cell + inset, y * cell + inset, cell - inset * 2, cell - inset * 2, radius);
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.grid[0] : theme.grid[1];
      ctx.fill();
    }
  }

  const shake = explosion && clear ? explosionShake(clear.elapsed, reduced || clear.reduced) : { x: 0, y: 0 };
  ctx.save();
  if (animating && clear && pose?.tetris && pose.phase === 'flash') {
    const kick = Math.sin(clear.elapsed * 0.11) * Math.min(3, cell * 0.16);
    ctx.translate(kick + shake.x, shake.y);
  } else if (shake.x !== 0 || shake.y !== 0) {
    ctx.translate(shake.x, shake.y);
  }

  if (animating && clear && pose) paintClearWash(ctx, clear.rows, cell, width, pose, theme.clear);

  const clearing = animating && clear ? new Set(clear.rows) : null;
  const drops = animating && clear && pose?.phase === 'fall' && !explosion ? dropByRow(clear.rows) : null;
  const destroyed = new Set((clear?.destroyed ?? []).map((block) => `${block.x},${block.y}`));
  const shiftTo = new Map((clear?.shifts ?? []).map((shift) => [`${shift.x},${shift.from}`, shift.to]));

  for (let y = 0; y < ROWS; y += 1) {
    const row = grid[y];
    if (!row) continue;
    const isClearing = clearing?.has(y) ?? false;
    if (isClearing && pose?.phase === 'fall') continue;
    for (let x = 0; x < COLS; x += 1) {
      const id = row[x];
      if (!id) continue;
      const blasted = destroyed.has(`${x},${y}`);
      if (blasted && pose?.phase === 'fall') continue;
      let drawY = y;
      if (magnetShift && magnetNow) {
        const to = magnetShift.get(`${x},${y}`) ?? y;
        drawY = y + (to - y) * magnetNow.progress;
      } else if (drops) drawY = y + (drops[y] ?? 0) * pose!.fall;
      else if (explosion && pose?.phase === 'fall') {
        const to = shiftTo.get(`${x},${y}`) ?? y;
        drawY = y + (to - y) * pose.fall;
      }
      if (blasted && pose?.phase === 'sweep') {
        const visibility = 1 - pose.sweep;
        if (visibility <= 0.02) continue;
        paintGridMino(ctx, x, drawY, cell, id, theme, now, reduced, {
          alpha: visibility,
          scale: 1 + pose.sweep * 0.5,
          hot: 1,
          glow: 1,
        });
        continue;
      }
      if (isClearing && pose?.phase === 'sweep') {
        const visibility = clearCellVisibility(x, COLS, pose);
        if (visibility <= 0.02) continue;
        paintGridMino(ctx, x, drawY, cell, id, theme, now, reduced, {
          hot: Math.min(1, pose.flash + (1 - visibility) * 0.85),
          alpha: visibility,
          scale: pose.tetris ? 1 + (1 - visibility) * 0.12 : 1,
          glow: pose.tetris ? 0.8 : 0.35,
        });
        continue;
      }
      if (isClearing && pose?.phase === 'flash') {
        paintGridMino(ctx, x, drawY, cell, id, theme, now, reduced, {
          hot: pose.flash,
          scale: 1 + pose.flash * (pose.tetris ? 0.06 : 0.02),
          glow: pose.tetris ? pose.flash : pose.flash * 0.4,
        });
        continue;
      }
      paintGridMino(ctx, x, drawY, cell, id, theme, now, reduced);
    }
  }

  if (explosion && clear) {
    const burst = explosionFlash(clear.elapsed, reduced || clear.reduced);
    const sparks = explosionSparks(clear.elapsed, reduced || clear.reduced);
    for (const blast of blasts) {
      const cx = (blast.x + 0.5) * cell;
      const cy = (blast.y + 0.5) * cell;
      if (burst > 0.02) {
        const radius = cell * (1.25 + burst * 2.7);
        const glow = ctx.createRadialGradient(cx, cy, cell * 0.15, cx, cy, radius);
        glow.addColorStop(0, `rgba(255, 248, 220, ${0.92 * burst})`);
        glow.addColorStop(0.38, `rgba(255, 148, 36, ${0.5 * burst})`);
        glow.addColorStop(1, 'rgba(255, 50, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const spark of sparks) {
        const color = SPARK_COLORS[Math.min(SPARK_COLORS.length - 1, Math.round(spark.heat * (SPARK_COLORS.length - 1)))] ?? '#fff7d6';
        ctx.fillStyle = colorAlpha(color, spark.alpha);
        ctx.beginPath();
        ctx.arc(
          cx + spark.dx * cell,
          cy + spark.dy * cell,
          Math.max(1.4, spark.radius * cell),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    if (burst > 0.02) {
      ctx.fillStyle = `rgba(255, 236, 200, ${0.14 * burst})`;
      ctx.fillRect(-8, -8, width + 16, height + 16);
    }
  }

  if (animating && clear && pose?.tetris && pose.phase !== 'fall') {
    const top = Math.min(...clear.rows) * cell;
    const bottom = (Math.max(...clear.rows) + 1) * cell;
    const strength = Math.max(pose.flash, 1 - pose.sweep);
    const pad = Math.max(3, cell * 0.16);
    ctx.strokeStyle = colorAlpha(theme.clear, 0.9 * strength);
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.strokeRect(pad, top + pad * 0.35, width - pad * 2, Math.max(0, bottom - top - pad));
    ctx.fillStyle = colorAlpha(theme.clear, 0.14 * pose.flash);
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();

  if (!animating && !pulling && game.current && game.status !== 'ready') {
    const ghost = game.visibleGhost();
    if (ghost) drawPiece(ctx, ghost, cell, theme, 'ghost', now, reduced);
    drawPiece(ctx, game.current, cell, theme, 'active', now, reduced, game.planeGlide, game.grid);
  }
  if (!animating && flight) paintFlight(ctx, flight, cell, theme, now, reduced, height);

  if (!animating && flash > 0) {
    ctx.fillStyle = colorAlpha(theme.clear, 0.22 * flash);
    ctx.fillRect(0, 0, width, height);
  }
}

function paintFlight(
  ctx: CanvasRenderingContext2D,
  flight: PlaneFlightView,
  cell: number,
  theme: Theme,
  now: number,
  reduced: boolean,
  height: number,
): void {
  for (const shot of flight.shots) {
    const pose = planeShotPose(shot.elapsed, shot.fromY, shot.toY, flight.reduced);
    if (!shot.hitId || shot.bomb || pose.progress > 0.84) continue;
    const fade = pose.progress < 0.7 ? 1 : Math.max(0, 1 - (pose.progress - 0.7) / 0.14);
    paintGridMino(ctx, shot.x, shot.toY, cell, shot.hitId, theme, now, reduced, {
      alpha: fade,
      scale: 1 + pose.progress * 0.08,
    });
  }

  if (flight.exit) {
    const pose = planeExitPose(flight.exit.elapsed, flight.reduced);
    if (!pose.done && pose.alpha > 0.02) {
      const px = flight.exit.x * cell;
      const py = flight.exit.y * cell;
      const cx = px + cell * 1.5;
      const cy = py + cell * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pose.scale, pose.scale);
      ctx.translate(-cx, -cy);
      ctx.globalAlpha = pose.alpha;
      paintPlane(ctx, px, py, cell, false);
      ctx.restore();
      if (pose.streak > 0.05) {
        ctx.save();
        ctx.globalAlpha = pose.streak * 0.8;
        ctx.strokeStyle = '#f7fbff';
        ctx.lineWidth = Math.max(1.5, cell * 0.06);
        ctx.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          const x = cx + (i - 1) * cell * 0.7;
          const y = py - cell * (0.15 + i * 0.08);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y - cell * 0.35 * pose.streak);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  for (const shot of flight.shots) {
    const pose = planeShotPose(shot.elapsed, shot.fromY, shot.toY, flight.reduced);
    const noseY = (shot.fromY + 0.96) * cell;
    const endY = shot.toY >= ROWS ? height - cell * 0.12 : (shot.toY + 0.42) * cell;
    const x = (shot.x + 0.5) * cell;
    const y = noseY + (endY - noseY) * pose.progress;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#fff6c8';
    ctx.strokeStyle = '#1a1208';
    ctx.lineWidth = Math.max(1.2, cell * 0.06);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.32);
    ctx.lineTo(cell * 0.13, 0);
    ctx.lineTo(0, cell * 0.32);
    ctx.lineTo(-cell * 0.13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 214, 90, 0.9)';
    ctx.lineWidth = Math.max(1.4, cell * 0.07);
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.28);
    ctx.lineTo(0, -cell * 0.72);
    ctx.stroke();
    ctx.restore();

    if (pose.flash > 0.04 && shot.hitId) {
      const hx = (shot.x + 0.5) * cell;
      const hy = (shot.toY + 0.5) * cell;
      const radius = cell * (0.35 + pose.flash * (shot.bomb ? 2.4 : 0.9));
      const glow = ctx.createRadialGradient(hx, hy, cell * 0.05, hx, hy, radius);
      glow.addColorStop(0, `rgba(255, 250, 230, ${0.95 * pose.flash})`);
      glow.addColorStop(0.45, shot.bomb ? `rgba(255, 140, 32, ${0.55 * pose.flash})` : `rgba(255, 214, 90, ${0.45 * pose.flash})`);
      glow.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, radius, 0, Math.PI * 2);
      ctx.fill();
      if (shot.bomb) {
        const count = 8;
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * Math.PI * 2;
          const dist = cell * (0.25 + pose.flash * 1.35);
          ctx.fillStyle = i % 2 === 0 ? `rgba(255, 236, 180, ${pose.flash})` : `rgba(255, 120, 40, ${pose.flash})`;
          ctx.beginPath();
          ctx.arc(hx + Math.cos(angle) * dist, hy + Math.sin(angle) * dist, cell * 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  if (flight.crash && flight.crash.cells.length > 0) {
    const crashPose = planeCrashPose(flight.crash.elapsed, flight.reduced);
    if (!crashPose.done) paintCrashBand(ctx, flight.crash.cells, cell, crashPose);
  }
}

function paintCrashBand(
  ctx: CanvasRenderingContext2D,
  cells: Array<{ x: number; y: number }>,
  cell: number,
  pose: { flash: number; spark: number },
): void {
  const minX = Math.min(...cells.map((block) => block.x));
  const maxX = Math.max(...cells.map((block) => block.x));
  const y = cells[0]?.y ?? 0;
  const x0 = minX * cell;
  const y0 = y * cell;
  const w = (maxX - minX + 1) * cell;
  const alpha = Math.max(pose.flash, pose.spark * 0.85);
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(x0, y0, x0 + w, y0);
  grad.addColorStop(0, 'rgba(255, 70, 30, 0)');
  grad.addColorStop(0.18, 'rgba(255, 236, 180, 0.95)');
  grad.addColorStop(0.5, 'rgba(255, 110, 30, 0.9)');
  grad.addColorStop(0.82, 'rgba(255, 236, 180, 0.95)');
  grad.addColorStop(1, 'rgba(255, 70, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y0 + cell * 0.18, w, cell * 0.64);
  for (let i = 0; i < 9; i += 1) {
    const u = (i + 0.5) / 9;
    const px = x0 + u * w;
    const py = y0 + cell * 0.5 + Math.sin(i * 2.1) * cell * 0.22 * pose.spark;
    ctx.fillStyle = i % 2 === 0 ? '#fff7d6' : '#ff9f43';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.4, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function pieceCells(id: PieceId): Point[] {
  return SHAPES[id][0].map(([x, y]) => ({ x, y }));
}

function drawCenteredPiece(
  ctx: CanvasRenderingContext2D,
  id: Mino,
  originX: number,
  originY: number,
  slotW: number,
  slotH: number,
  alpha: number,
  theme: Theme,
  now = 0,
  reduced = false,
): void {
  if (id === PLANE) {
    const planeCell = Math.min(slotW / 3.35, slotH / 1.2);
    const planeW = planeCell * 3;
    const planeH = planeCell;
    ctx.save();
    ctx.globalAlpha = alpha;
    paintPlane(ctx, originX + (slotW - planeW) / 2, originY + (slotH - planeH) / 2, planeCell, false);
    ctx.restore();
    return;
  }
  if (id === HOURGLASS || id === MAGNET) {
    const edge = Math.min(slotW, slotH) * 0.72;
    ctx.save();
    ctx.globalAlpha = alpha;
    const iconX = originX + (slotW - edge) / 2;
    const iconY = originY + (slotH - edge) / 2;
    if (id === HOURGLASS) paintHourglass(ctx, iconX, iconY, edge, now, reduced, false);
    else paintMagnet(ctx, iconX, iconY, edge, false);
    ctx.restore();
    return;
  }
  if (id === BOMB) {
    const edge = Math.min(slotW, slotH) * 0.66;
    ctx.save();
    ctx.globalAlpha = alpha;
    paintBomb(
      ctx,
      originX + (slotW - edge) / 2,
      originY + (slotH - edge) / 2,
      edge,
      fuseAmount(now, reduced),
      false,
    );
    ctx.restore();
    return;
  }
  const cells = pieceCells(id);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const cell of cells) {
    minX = Math.min(minX, cell.x);
    minY = Math.min(minY, cell.y);
    maxX = Math.max(maxX, cell.x);
    maxY = Math.max(maxY, cell.y);
  }
  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const cell = Math.min(slotW / (cols + 0.8), slotH / (rows + 0.8));
  const offsetX = originX + (slotW - cols * cell) / 2 - minX * cell;
  const offsetY = originY + (slotH - rows * cell) / 2 - minY * cell;

  ctx.save();
  ctx.globalAlpha = alpha;
  for (const block of cells) {
    const inset = Math.max(1, cell * (theme.style === 'pixel' ? 0.06 : 0.08));
    const edge = cell - inset * 2;
    paintBlock(
      ctx,
      offsetX + block.x * cell + inset,
      offsetY + block.y * cell + inset,
      edge,
      theme.colors[id],
      'solid',
      theme,
      undefined,
      block.x * 5 + block.y * 9,
    );
  }
  ctx.restore();
}

const PREVIEW_IDS: PieceId[] = ['T', 'O', 'L', 'I'];

export function drawThemePreview(canvas: HTMLCanvasElement, theme: Theme): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);
  roundPath(ctx, 0, 0, width, height, 12);
  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, theme.background[0]);
  background.addColorStop(1, theme.background[1]);
  ctx.fillStyle = background;
  ctx.fill();
  paintMotif(ctx, theme, width, height, Math.max(12, height / 3));
  const slotW = width / PREVIEW_IDS.length;
  PREVIEW_IDS.forEach((id, index) => {
    drawCenteredPiece(ctx, id, index * slotW, 0, slotW, height, 1, theme);
  });
}

export function drawHold(
  canvas: HTMLCanvasElement,
  id: Mino | null,
  dimmed: boolean,
  theme: Theme,
  now = 0,
  reduced = false,
): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);
  if (!id) {
    const edge = Math.min(width, height) * 0.46;
    const x = (width - edge) / 2;
    const y = (height - edge) / 2;
    roundPath(ctx, x, y, edge, edge, 10);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  drawCenteredPiece(ctx, id, 0, 0, width, height, dimmed ? 0.35 : 1, theme, now, reduced);
}

export function drawNext(
  canvas: HTMLCanvasElement,
  ids: Mino[],
  theme: Theme,
  now = 0,
  reduced = false,
): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);
  if (ids.length === 0) return;
  const horizontal = width > height * 1.35;
  if (horizontal) {
    const slotW = width / ids.length;
    ids.forEach((id, index) => {
      if (index > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(index * slotW, 8, 1, height - 16);
      }
      drawCenteredPiece(ctx, id, index * slotW, 0, slotW, height, 1, theme, now, reduced);
    });
    return;
  }
  const slotH = height / ids.length;
  ids.forEach((id, index) => {
    if (index > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(10, index * slotH, width - 20, 1);
    }
    drawCenteredPiece(ctx, id, 0, index * slotH, width, slotH, 1, theme, now, reduced);
  });
}
