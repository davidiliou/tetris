import type { Game } from '../game/engine';
import { clearCellVisibility, lineClearPose } from '../game/lineClear';
import { COLORS, SHAPES, cellsOf } from '../game/pieces';
import { COLS, ROWS, type Grid, type PieceId } from '../game/types';

export interface LineClearView {
  grid: Grid;
  rows: number[];
  elapsed: number;
  count: number;
  reduced: boolean;
}

interface CellFx {
  white?: number;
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

function mixWhite(input: string, amount: number): string {
  if (amount <= 0) return input;
  const [red, green, blue] = parseColor(input);
  const channel = (value: number) => Math.round(value + (255 - value) * Math.min(1, amount));
  return `rgb(${channel(red)}, ${channel(green)}, ${channel(blue)})`;
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  mode: 'solid' | 'ghost' | 'active',
  fx?: CellFx,
): void {
  const inset = Math.max(1, size * 0.08);
  const radius = size * 0.2;
  const px = x * size + inset;
  const py = y * size + inset;
  const edge = size - inset * 2;
  const white = fx?.white ?? 0;
  const paint = mixWhite(color, white);
  const top = white > 0.72 ? paint : mixWhite(shade(color, 55), white);
  const bottom = white > 0.72 ? paint : mixWhite(shade(color, -35), white);

  ctx.save();
  if (fx?.alpha !== undefined) ctx.globalAlpha = fx.alpha;
  if (fx?.scale && fx.scale !== 1) {
    const cx = x * size + size / 2;
    const cy = y * size + size / 2;
    ctx.translate(cx, cy);
    ctx.scale(fx.scale, fx.scale);
    ctx.translate(-cx, -cy);
  }
  roundPath(ctx, px, py, edge, edge, radius);

  if (mode === 'ghost') {
    ctx.globalAlpha *= 0.8;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, size * 0.065);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const glow = fx?.glow ?? 0;
  if (mode === 'active' || glow > 0) {
    ctx.shadowColor = glow > 0 ? 'rgba(255, 255, 255, 0.95)' : color;
    ctx.shadowBlur = size * (glow > 0 ? 0.35 + glow * 0.7 : 0.55);
  }
  const gradient = ctx.createLinearGradient(px, py, px + edge, py + edge);
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.42, paint);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = white > 0.55 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (white < 0.8) {
    roundPath(ctx, px + edge * 0.14, py + edge * 0.1, edge * 0.42, edge * 0.2, radius * 0.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fill();
  }
  ctx.restore();
}

function drawBlocks(
  ctx: CanvasRenderingContext2D,
  cells: Point[],
  cell: number,
  color: string,
  mode: 'solid' | 'ghost' | 'active',
): void {
  for (const block of cells) {
    if (block.x < 0 || block.x >= COLS || block.y < 0 || block.y >= ROWS) continue;
    drawCell(ctx, block.x, block.y, cell, color, mode);
  }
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
): void {
  if (pose.phase !== 'flash' && pose.phase !== 'sweep') return;
  const alpha = pose.phase === 'flash' ? (pose.tetris ? 0.62 : 0.42) * pose.flash : (pose.tetris ? 0.34 : 0.2) * pose.flash;
  if (alpha <= 0.01) return;
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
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
  clear: LineClearView | null = null,
): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const cell = width / COLS;
  const pose = clear ? lineClearPose(clear.elapsed, clear.count, clear.reduced) : null;
  const animating = Boolean(clear && pose && pose.phase !== 'done');
  const grid = animating && clear ? clear.grid : game.grid;

  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#12182e');
  background.addColorStop(1, '#080b16');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const inset = Math.max(1, cell * 0.1);
  const radius = cell * 0.18;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      roundPath(ctx, x * cell + inset, y * cell + inset, cell - inset * 2, cell - inset * 2, radius);
      ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.045)';
      ctx.fill();
    }
  }

  ctx.save();
  if (animating && clear && pose?.tetris && pose.phase === 'flash') {
    const kick = Math.sin(clear.elapsed * 0.11) * Math.min(3, cell * 0.16);
    ctx.translate(kick, 0);
  }

  if (animating && clear && pose) paintClearWash(ctx, clear.rows, cell, width, pose);

  const clearing = animating && clear ? new Set(clear.rows) : null;
  const drops = animating && clear && pose?.phase === 'fall' ? dropByRow(clear.rows) : null;

  for (let y = 0; y < ROWS; y += 1) {
    const row = grid[y];
    if (!row) continue;
    const isClearing = clearing?.has(y) ?? false;
    if (isClearing && pose?.phase === 'fall') continue;
    const drawY = drops ? y + (drops[y] ?? 0) * pose!.fall : y;
    for (let x = 0; x < COLS; x += 1) {
      const id = row[x];
      if (!id) continue;
      if (isClearing && pose?.phase === 'sweep') {
        const visibility = clearCellVisibility(x, COLS, pose);
        if (visibility <= 0.02) continue;
        drawCell(ctx, x, drawY, cell, COLORS[id], 'solid', {
          white: Math.min(1, pose.flash + (1 - visibility) * 0.85),
          alpha: visibility,
          scale: pose.tetris ? 1 + (1 - visibility) * 0.2 : 1,
          glow: pose.tetris ? 0.8 : 0.35,
        });
        continue;
      }
      if (isClearing && pose?.phase === 'flash') {
        drawCell(ctx, x, drawY, cell, COLORS[id], 'solid', {
          white: pose.flash,
          scale: 1 + pose.flash * (pose.tetris ? 0.08 : 0.03),
          glow: pose.tetris ? pose.flash : pose.flash * 0.4,
        });
        continue;
      }
      drawCell(ctx, x, drawY, cell, COLORS[id], 'solid');
    }
  }

  if (animating && clear && pose?.tetris && pose.phase !== 'fall') {
    const top = Math.min(...clear.rows) * cell;
    const bottom = (Math.max(...clear.rows) + 1) * cell;
    const strength = Math.max(pose.flash, 1 - pose.sweep);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * strength})`;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.strokeRect(cell * 0.06, top + cell * 0.04, width - cell * 0.12, bottom - top - cell * 0.08);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.14 * pose.flash})`;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();

  if (!animating && game.current && game.status !== 'ready') {
    const ghost = game.ghost;
    if (ghost && ghost.y !== game.current.y) {
      drawBlocks(ctx, cellsOf(ghost), cell, COLORS[game.current.id], 'ghost');
    }
    drawBlocks(ctx, cellsOf(game.current), cell, COLORS[game.current.id], 'active');
  }

  if (!animating && flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.22 * flash})`;
    ctx.fillRect(0, 0, width, height);
  }
}

function pieceCells(id: PieceId): Point[] {
  return SHAPES[id][0].map(([x, y]) => ({ x, y }));
}

function drawCenteredPiece(
  ctx: CanvasRenderingContext2D,
  id: PieceId,
  originX: number,
  originY: number,
  slotW: number,
  slotH: number,
  alpha: number,
): void {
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
    const inset = Math.max(1, cell * 0.08);
    const edge = cell - inset * 2;
    const px = offsetX + block.x * cell + inset;
    const py = offsetY + block.y * cell + inset;
    roundPath(ctx, px, py, edge, edge, cell * 0.2);
    const gradient = ctx.createLinearGradient(px, py, px + edge, py + edge);
    gradient.addColorStop(0, shade(COLORS[id], 50));
    gradient.addColorStop(1, COLORS[id]);
    ctx.fillStyle = gradient;
    ctx.fill();
  }
  ctx.restore();
}

export function drawHold(canvas: HTMLCanvasElement, id: PieceId | null, dimmed: boolean): void {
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
  drawCenteredPiece(ctx, id, 0, 0, width, height, dimmed ? 0.35 : 1);
}

export function drawNext(canvas: HTMLCanvasElement, ids: PieceId[]): void {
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
      drawCenteredPiece(ctx, id, index * slotW, 0, slotW, height, 1);
    });
    return;
  }
  const slotH = height / ids.length;
  ids.forEach((id, index) => {
    if (index > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(10, index * slotH, width - 20, 1);
    }
    drawCenteredPiece(ctx, id, 0, index * slotH, width, slotH, 1);
  });
}
