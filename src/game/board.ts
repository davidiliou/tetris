import { cellsOf } from './pieces';
import { COLS, ROWS, type Cell, type Grid, type Piece, type Rotation } from './types';

/** Décalages essayés dans l'ordre : sur place, puis wall kicks simples. */
export const KICKS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [-2, 0],
  [2, 0],
  [-1, -1],
  [1, -1],
  [-2, -1],
  [2, -1],
  [0, -2],
];

export function emptyGrid(): Grid {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}

export function collides(grid: Grid, piece: Piece): boolean {
  for (const cell of cellsOf(piece)) {
    if (cell.x < 0 || cell.x >= COLS || cell.y >= ROWS) return true;
    if (cell.y < 0) continue;
    if (grid[cell.y]?.[cell.x]) return true;
  }
  return false;
}

export function merge(grid: Grid, piece: Piece): Grid {
  const next = grid.map((row) => row.slice());
  for (const cell of cellsOf(piece)) {
    if (cell.y < 0 || cell.y >= ROWS || cell.x < 0 || cell.x >= COLS) continue;
    const row = next[cell.y];
    if (row) row[cell.x] = piece.id;
  }
  return next;
}

export function clearLines(grid: Grid): { grid: Grid; cleared: number } {
  const kept = grid.filter((row) => row.some((cell) => cell === null)).map((row) => row.slice());
  const cleared = grid.length - kept.length;
  const blanks = Array.from({ length: cleared }, () => Array<Cell>(COLS).fill(null));
  return { grid: [...blanks, ...kept], cleared };
}

export function tryRotate(grid: Grid, piece: Piece): Piece | null {
  const rotation = ((piece.rotation + 1) % 4) as Rotation;
  for (const [dx, dy] of KICKS) {
    const candidate: Piece = {
      id: piece.id,
      rotation,
      x: piece.x + dx,
      y: piece.y + dy,
    };
    if (!collides(grid, candidate)) return candidate;
  }
  return null;
}

export function ghostOf(grid: Grid, piece: Piece): Piece {
  let y = piece.y;
  while (!collides(grid, { ...piece, y: y + 1 })) y += 1;
  return { ...piece, y };
}
