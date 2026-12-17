import { BOMB_BLOCK_POINTS, detonateBomb } from './bomb';
import { BOMB, COLS, PLANE, ROWS, type Grid, type Mino } from './types';

/** Un avion entre dans la file toutes les 15 lignes de la partie en cours. */
export const PLANE_EVERY = 15;
/** Un tir automatique toutes les 2 cases réellement descendues. */
export const PLANE_SHOT_EVERY = 2;
/** Points par case détruite par un tir, encore multipliés par le niveau. */
export const PLANE_CELL_POINTS = 5;
/** Colonne de l’aile gauche : le nez est alors au centre de la grille. */
export const PLANE_SPAWN_X = 3;
/** Disparition de l’avion quand il ne peut plus descendre. */
export const PLANE_EXIT_MS = 340;

/**
 * Nombre d’avions à insérer quand le total de lignes passe de `before` à `after`.
 * Seuls les paliers franchis par cet effacement comptent.
 */
export function planesDue(before: number, after: number): number {
  const crossed =
    Math.floor(Math.max(0, after) / PLANE_EVERY) - Math.floor(Math.max(0, before) / PLANE_EVERY);
  return Math.max(0, crossed);
}

/**
 * Bombe puis avion quand les deux paliers tombent ensemble, puis les suivants.
 * La file reçoit cette liste à l’envers, pour que le premier reste en tête.
 */
export function specialsInOrder(bombs: number, planes: number): Mino[] {
  const sequence: Mino[] = [];
  let bombsLeft = Math.max(0, bombs);
  let planesLeft = Math.max(0, planes);
  while (bombsLeft > 0 || planesLeft > 0) {
    if (bombsLeft > 0) {
      sequence.push(BOMB);
      bombsLeft -= 1;
    }
    if (planesLeft > 0) {
      sequence.push(PLANE);
      planesLeft -= 1;
    }
  }
  return sequence;
}

/** Trois cases sur une rangée : aile, nez, aile. La rotation ne change rien. */
export function planeCells(piece: { x: number; y: number }): Array<{ x: number; y: number }> {
  return [
    { x: piece.x, y: piece.y },
    { x: piece.x + 1, y: piece.y },
    { x: piece.x + 2, y: piece.y },
  ];
}

/** Colonne du nez, au milieu des trois cases. */
export function planeNoseColumn(piece: { x: number }): number {
  return piece.x + 1;
}

export interface PlaneImpact {
  grid: Grid;
  toY: number;
  hitId: Mino | null;
  bomb: boolean;
  destroyed: Array<{ x: number; y: number }>;
}

/**
 * Le tir part sous le nez et retire la première case occupée de la colonne.
 * Une case normale laisse un trou, sans gravité. Une bombe explose en 5×5,
 * toujours sans gravité et sans déclencher une autre bombe.
 */
export function resolvePlaneShot(grid: Grid, column: number, fromY: number): PlaneImpact {
  const miss: PlaneImpact = { grid, toY: ROWS, hitId: null, bomb: false, destroyed: [] };
  if (column < 0 || column >= COLS) return miss;
  for (let y = fromY + 1; y < ROWS; y += 1) {
    const id = grid[y]?.[column];
    if (!id) continue;
    if (id === BOMB) {
      const blast = detonateBomb(grid, { x: column, y });
      return { grid: blast.grid, toY: y, hitId: BOMB, bomb: true, destroyed: blast.destroyed };
    }
    const next = grid.map((row) => row.slice());
    const row = next[y];
    if (row) row[column] = null;
    return { grid: next, toY: y, hitId: id, bomb: false, destroyed: [{ x: column, y }] };
  }
  return miss;
}

export function planeShotPoints(destroyed: number, bomb: boolean, level: number): number {
  if (destroyed <= 0 || level < 1) return 0;
  const each = bomb ? BOMB_BLOCK_POINTS : PLANE_CELL_POINTS;
  return destroyed * each * level;
}

export function planeShotDuration(fromY: number, toY: number, reduced = false): number {
  const distance = Math.max(1, toY - fromY);
  if (reduced) return 80;
  return Math.min(340, Math.max(120, distance * 22));
}

export function planeShotPose(
  elapsed: number,
  fromY: number,
  toY: number,
  reduced = false,
): { progress: number; flash: number; done: boolean } {
  const total = planeShotDuration(fromY, toY, reduced);
  const progress = Math.max(0, Math.min(1, elapsed / total));
  const flashStart = 0.78;
  const flash =
    progress < flashStart ? 0 : Math.sin(((progress - flashStart) / (1 - flashStart)) * Math.PI);
  return { progress, flash, done: elapsed >= total };
}

export function planeExitPose(
  elapsed: number,
  reduced = false,
): { alpha: number; scale: number; streak: number; done: boolean } {
  const total = reduced ? 100 : PLANE_EXIT_MS;
  if (elapsed >= total) return { alpha: 0, scale: 1.22, streak: 0, done: true };
  const u = elapsed / total;
  return {
    alpha: 1 - u * u,
    scale: 1 + u * 0.22,
    streak: reduced ? 0 : Math.sin(u * Math.PI),
    done: false,
  };
}
