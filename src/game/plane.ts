import { BOMB_BLOCK_POINTS, detonateBomb } from './bomb';
import { BOMB, COLS, HOURGLASS, MAGNET, PLANE, ROWS, type Grid, type Mino } from './types';

/** Un avion entre dans la file toutes les 15 lignes de la partie en cours. */
export const PLANE_EVERY = 15;
/** Un tir automatique à chaque case réellement descendue. */
export const PLANE_SHOT_EVERY = 1;
/** Descente rapide : une rangée en 45 ms, glissée au lieu d’être sautée. */
export const PLANE_SOFT_INTERVAL_MS = 45;
/** Éclair de l’explosion 1×1 au contact d’un bloc. */
export const PLANE_CRASH_MS = 420;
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
 * Bombe, sablier, avion, puis aimant quand les paliers tombent ensemble.
 * La file reçoit cette liste à l’envers, pour que le premier reste en tête.
 */
export function specialsInOrder(bombs: number, planes: number, hourglasses = 0, magnets = 0): Mino[] {
  const sequence: Mino[] = [];
  let bombsLeft = Math.max(0, bombs);
  let glassesLeft = Math.max(0, hourglasses);
  let planesLeft = Math.max(0, planes);
  let magnetsLeft = Math.max(0, magnets);
  while (bombsLeft > 0 || glassesLeft > 0 || planesLeft > 0 || magnetsLeft > 0) {
    if (bombsLeft > 0) {
      sequence.push(BOMB);
      bombsLeft -= 1;
    }
    if (glassesLeft > 0) {
      sequence.push(HOURGLASS);
      glassesLeft -= 1;
    }
    if (planesLeft > 0) {
      sequence.push(PLANE);
      planesLeft -= 1;
    }
    if (magnetsLeft > 0) {
      sequence.push(MAGNET);
      magnetsLeft -= 1;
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

export interface PlaneFootprint {
  grid: Grid;
  /** La case unique touchée, celle qui s’embrase. */
  cells: Array<{ x: number; y: number }>;
  /** Cases ordinaires retirées dans cette zone, avant l’explosion des bombes. */
  footprint: Array<{ x: number; y: number }>;
  /** Bombes présentes dans la zone : chacune explose en 5×5. */
  blasts: Array<{ x: number; y: number }>;
  /** Cases retirées par ces explosions, sans recompter l’empreinte. */
  blastCells: number;
}

/**
 * Explosion 1×1 sur la rangée d’impact.
 * Le nez (`left + 1`) passe en premier s’il est occupé, sinon l’aile gauche, sinon l’aile droite.
 * Une bombe sur cette case explose en 5×5, sans enchaîner une autre bombe.
 */
export function explodePlaneFootprint(grid: Grid, left: number, impactY: number): PlaneFootprint {
  const empty: PlaneFootprint = { grid, cells: [], footprint: [], blasts: [], blastCells: 0 };
  if (impactY < 0 || impactY >= ROWS) return empty;
  let chosen: number | null = null;
  for (const x of [left + 1, left, left + 2]) {
    if (x < 0 || x >= COLS) continue;
    if (grid[impactY]?.[x]) {
      chosen = x;
      break;
    }
  }
  if (chosen === null) return empty;
  const next = grid.map((row) => row.slice());
  const cells = [{ x: chosen, y: impactY }];
  const footprint: Array<{ x: number; y: number }> = [];
  const blasts: Array<{ x: number; y: number }> = [];
  const id = next[impactY]?.[chosen];
  if (id === BOMB) blasts.push({ x: chosen, y: impactY });
  else if (id) {
    next[impactY]![chosen] = null;
    footprint.push({ x: chosen, y: impactY });
  }
  let current = next;
  let blastCells = 0;
  for (const origin of blasts) {
    const boom = detonateBomb(current, origin);
    blastCells += boom.destroyed.length;
    current = boom.grid;
  }
  return { grid: current, cells, footprint, blasts, blastCells };
}

export function planeCrashPoints(footprint: number, blastCells: number, level: number): number {
  if (level < 1) return 0;
  return footprint * PLANE_CELL_POINTS * level + blastCells * BOMB_BLOCK_POINTS * level;
}

export interface PlaneCrashState {
  cells: Array<{ x: number; y: number }>;
  blasts: Array<{ x: number; y: number }>;
  points: number;
}

/** Avance continue : `offset` est la fraction de case déjà parcourue, entre 0 et 1. */
export function planeFallProgress(
  offset: number,
  dt: number,
  dropMs: number,
  soft: boolean,
): { offset: number; rows: number } {
  const interval = Math.max(40, soft ? PLANE_SOFT_INTERVAL_MS : dropMs);
  const next = Math.max(0, offset) + Math.max(0, dt) / interval;
  const rows = Math.floor(next);
  const remain = next - rows;
  return { offset: remain >= 1 ? 0 : remain, rows };
}

export function planeCrashPose(
  elapsed: number,
  reduced = false,
): { flash: number; spark: number; done: boolean } {
  const total = reduced ? 120 : PLANE_CRASH_MS;
  if (elapsed >= total) return { flash: 0, spark: 0, done: true };
  const u = elapsed / total;
  const flash = u < 0.22 ? u / 0.22 : Math.max(0, 1 - (u - 0.22) / 0.78);
  const spark = Math.sin(Math.min(1, u) * Math.PI);
  return { flash, spark, done: false };
}
