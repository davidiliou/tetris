import type { Game } from '../game/engine';
import { clearCellVisibility, lineClearPose } from '../game/lineClear';
import { SHAPES, cellsOf } from '../game/pieces';
import type { Theme } from '../game/themes';
import { COLS, ROWS, type Grid, type PieceId } from '../game/types';

export interface LineClearView {
  grid: Grid;
  rows: number[];
  elapsed: number;
  count: number;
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
  if (theme.style === 'pixel') return Math.min(1.5, edge * 0.08);
  if (theme.style === 'candy') return edge * 0.42;
  if (theme.style === 'soft') return edge * 0.34;
  if (theme.style === 'festive') return edge * 0.22;
  if (theme.style === 'neon') return edge * 0.16;
  return edge * 0.22;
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
): void {
  const hot = Math.min(1, fx?.hot ?? 0);
  const paint = mixToward(color, theme.clear, hot);
  const radius = blockRadius(theme, edge);
  ctx.save();
  roundPath(ctx, px, py, edge, edge, radius);

  if (mode === 'ghost') {
    if (theme.ghost === 'soft') {
      ctx.globalAlpha *= 0.32;
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.globalAlpha *= theme.ghost === 'glow' ? 0.95 : 0.82;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, edge * (theme.style === 'pixel' ? 0.14 : 0.08));
      if (theme.ghost === 'glow') {
        ctx.shadowColor = color;
        ctx.shadowBlur = edge * 0.85;
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const glow = fx?.glow ?? 0;
  const neon = theme.style === 'neon';
  if (neon || glow > 0 || (mode === 'active' && theme.style !== 'pixel')) {
    ctx.shadowColor = glow > 0 ? theme.clear : color;
    ctx.shadowBlur = edge * (neon ? 0.75 : glow > 0 ? 0.35 + glow * 0.55 : 0.4);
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
  paintBlock(ctx, px, py, edge, color, mode, theme, fx);
  ctx.restore();
}

function drawBlocks(
  ctx: CanvasRenderingContext2D,
  cells: Point[],
  cell: number,
  color: string,
  mode: 'solid' | 'ghost' | 'active',
  theme: Theme,
): void {
  for (const block of cells) {
    if (block.x < 0 || block.x >= COLS || block.y < 0 || block.y >= ROWS) continue;
    drawCell(ctx, block.x, block.y, cell, color, mode, theme);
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
  background.addColorStop(0, theme.background[0]);
  background.addColorStop(1, theme.background[1]);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const inset = Math.max(1, cell * (theme.style === 'pixel' ? 0.08 : 0.1));
  const radius = theme.style === 'pixel' ? 1 : cell * 0.18;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      roundPath(ctx, x * cell + inset, y * cell + inset, cell - inset * 2, cell - inset * 2, radius);
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.grid[0] : theme.grid[1];
      ctx.fill();
    }
  }

  ctx.save();
  if (animating && clear && pose?.tetris && pose.phase === 'flash') {
    const kick = Math.sin(clear.elapsed * 0.11) * Math.min(3, cell * 0.16);
    ctx.translate(kick, 0);
  }

  if (animating && clear && pose) paintClearWash(ctx, clear.rows, cell, width, pose, theme.clear);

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
        drawCell(ctx, x, drawY, cell, theme.colors[id], 'solid', theme, {
          hot: Math.min(1, pose.flash + (1 - visibility) * 0.85),
          alpha: visibility,
          scale: pose.tetris ? 1 + (1 - visibility) * 0.12 : 1,
          glow: pose.tetris ? 0.8 : 0.35,
        });
        continue;
      }
      if (isClearing && pose?.phase === 'flash') {
        drawCell(ctx, x, drawY, cell, theme.colors[id], 'solid', theme, {
          hot: pose.flash,
          scale: 1 + pose.flash * (pose.tetris ? 0.06 : 0.02),
          glow: pose.tetris ? pose.flash : pose.flash * 0.4,
        });
        continue;
      }
      drawCell(ctx, x, drawY, cell, theme.colors[id], 'solid', theme);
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

  if (!animating && game.current && game.status !== 'ready') {
    const ghost = game.ghost;
    if (ghost && ghost.y !== game.current.y) {
      drawBlocks(ctx, cellsOf(ghost), cell, theme.colors[game.current.id], 'ghost', theme);
    }
    drawBlocks(ctx, cellsOf(game.current), cell, theme.colors[game.current.id], 'active', theme);
  }

  if (!animating && flash > 0) {
    ctx.fillStyle = colorAlpha(theme.clear, 0.22 * flash);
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
  theme: Theme,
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
    const inset = Math.max(1, cell * (theme.style === 'pixel' ? 0.06 : 0.08));
    const edge = cell - inset * 2;
    paintBlock(ctx, offsetX + block.x * cell + inset, offsetY + block.y * cell + inset, edge, theme.colors[id], 'solid', theme);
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
  const slotW = width / PREVIEW_IDS.length;
  PREVIEW_IDS.forEach((id, index) => {
    drawCenteredPiece(ctx, id, index * slotW, 0, slotW, height, 1, theme);
  });
}

export function drawHold(canvas: HTMLCanvasElement, id: PieceId | null, dimmed: boolean, theme: Theme): void {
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
  drawCenteredPiece(ctx, id, 0, 0, width, height, dimmed ? 0.35 : 1, theme);
}

export function drawNext(canvas: HTMLCanvasElement, ids: PieceId[], theme: Theme): void {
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
      drawCenteredPiece(ctx, id, index * slotW, 0, slotW, height, 1, theme);
    });
    return;
  }
  const slotH = height / ids.length;
  ids.forEach((id, index) => {
    if (index > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(10, index * slotH, width - 20, 1);
    }
    drawCenteredPiece(ctx, id, 0, index * slotH, width, slotH, 1, theme);
  });
}
