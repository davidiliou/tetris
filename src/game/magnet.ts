import type { Shift } from './bomb';
import { COLS, ROWS, type Cell, type Grid } from './types';

/** Un aimant entre dans la file toutes les 18 lignes. */
export const MAGNET_EVERY = 18;
export const MAGNET_SPAWN_X = 4;
/** Chute visible des blocs vers le bas. */
export const MAGNET_PULL_MS = 280;

export function magnetsDue(before: number, after: number): number {
  const crossed =
    Math.floor(Math.max(0, after) / MAGNET_EVERY) - Math.floor(Math.max(0, before) / MAGNET_EVERY);
  return Math.max(0, crossed);
}

/**
 * Chaque colonne se tasse vers le bas. L’ordre des blocs, du bas vers le haut, est conservé.
 * `before` est la grille d’origine, pour animer la chute.
 */
export function compactGrid(grid: Grid): { grid: Grid; shifts: Shift[]; before: Grid } {
  const before = grid.map((row) => row.slice());
  const next = grid.map((row) => row.slice());
  const shifts: Shift[] = [];
  for (let x = 0; x < COLS; x += 1) {
    const stack: Array<{ y: number; cell: Cell }> = [];
    for (let y = ROWS - 1; y >= 0; y -= 1) {
      const cell = before[y]?.[x];
      if (cell) stack.push({ y, cell });
    }
    for (let y = 0; y < ROWS; y += 1) next[y]![x] = null;
    stack.forEach((item, index) => {
      const to = ROWS - 1 - index;
      next[to]![x] = item.cell;
      if (to !== item.y) shifts.push({ x, from: item.y, to });
    });
  }
  return { grid: next, shifts, before };
}

export function magnetPose(elapsed: number, reduced = false): { progress: number; done: boolean } {
  const total = reduced ? 90 : MAGNET_PULL_MS;
  if (elapsed >= total) return { progress: 1, done: true };
  const u = Math.max(0, elapsed / total);
  return { progress: 1 - (1 - u) * (1 - u), done: false };
}
