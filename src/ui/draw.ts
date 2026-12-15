import { COLORS, SHAPES, cellsOf } from '../game/pieces';
import type { Game } from '../game/engine';
import { COLS, ROWS, type PieceId } from '../game/types';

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

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  mode: 'solid' | 'ghost' | 'active',
): void {
  const inset = Math.max(1, size * 0.08);
  const radius = size * 0.2;
  const px = x * size + inset;
  const py = y * size + inset;
  const edge = size - inset * 2;
  roundPath(ctx, px, py, edge, edge, radius);

  if (mode === 'ghost') {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, size * 0.065);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.save();
  if (mode === 'active') {
    ctx.shadowColor = color;
    ctx.shadowBlur = size * 0.55;
  }
  const gradient = ctx.createLinearGradient(px, py, px + edge, py + edge);
  gradient.addColorStop(0, shade(color, 55));
  gradient.addColorStop(0.42, color);
  gradient.addColorStop(1, shade(color, -35));
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  roundPath(ctx, px + edge * 0.14, py + edge * 0.1, edge * 0.42, edge * 0.2, radius * 0.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.fill();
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

export function drawBoard(canvas: HTMLCanvasElement, game: Game, flash: number): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const cell = width / COLS;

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

  for (let y = 0; y < ROWS; y += 1) {
    const row = game.grid[y];
    if (!row) continue;
    for (let x = 0; x < COLS; x += 1) {
      const id = row[x];
      if (!id) continue;
      drawCell(ctx, x, y, cell, COLORS[id], 'solid');
    }
  }

  if (game.current && game.status !== 'ready') {
    const ghost = game.ghost;
    if (ghost && ghost.y !== game.current.y) {
      drawBlocks(ctx, cellsOf(ghost), cell, COLORS[game.current.id], 'ghost');
    }
    drawBlocks(ctx, cellsOf(game.current), cell, COLORS[game.current.id], 'active');
  }

  if (flash > 0) {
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
