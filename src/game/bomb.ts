import { clearLines } from './board';
import { CLEAR_FLASH_MS, LINE_CLEAR_EFFECT_MS } from './lineClear';
import { BOMB, COLS, ROWS, type Cell, type Grid } from './types';

/** Une bombe entre dans la file toutes les 10 lignes de la partie en cours. */
export const BOMB_EVERY = 10;
/** Deux cases de chaque côté : le carré fait 5×5, coupé par les bords. */
export const BOMB_RADIUS = 2;
/** Points par bloc détruit par l’explosion, encore multipliés par le niveau. */
export const BOMB_BLOCK_POINTS = 5;
/** Colonne d’apparition : au centre de la grille, la bombe ne fait qu’une case. */
export const BOMB_SPAWN_X = 4;

export interface Blast {
  x: number;
  y: number;
}

export interface Shift {
  x: number;
  from: number;
  to: number;
}

export interface ClearResolution {
  grid: Grid;
  cleared: number;
  rows: number[];
  blasts: Blast[];
  /** Cases retirées par l’explosion, dans la grille d’avant l’effacement. */
  destroyed: Blast[];
  /** Déplacement de chaque bloc qui bouge, de sa ligne d’origine à sa ligne finale. */
  shifts: Shift[];
}

/**
 * Nombre de bombes à insérer quand le total de lignes passe de `before` à `after`.
 * Seuls les paliers franchis par cet effacement comptent.
 */
export function bombsDue(before: number, after: number): number {
  const crossed =
    Math.floor(Math.max(0, after) / BOMB_EVERY) - Math.floor(Math.max(0, before) / BOMB_EVERY);
  return Math.max(0, crossed);
}

/**
 * Efface les lignes pleines, puis fait exploser les bombes qui s’y trouvaient.
 *
 * La gravité choisie est celle des colonnes, et seulement là où l’explosion
 * a retiré un bloc. D’abord les lignes pleines partent comme d’habitude :
 * chaque rangée au-dessus descend d’un seul tenant. Ensuite, dans chaque
 * colonne touchée par le carré 5×5, les blocs tombent droit vers le bas et
 * comblent tous les trous. Les autres colonnes gardent leurs trous.
 * Une ligne qui se remplirait en tombant n’est pas enchaînée : elle attend
 * le verrouillage suivant. Une bombe détruite par une autre n’explose pas.
 */
export function resolveClear(grid: Grid): ClearResolution {
  const found = clearLines(grid);
  if (found.cleared === 0) {
    return { grid: found.grid, cleared: 0, rows: [], blasts: [], destroyed: [], shifts: [] };
  }

  const blasts: Blast[] = [];
  for (const y of found.rows) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < COLS; x += 1) {
      if (row[x] === BOMB) blasts.push({ x, y });
    }
  }
  if (blasts.length === 0) {
    return { grid: found.grid, cleared: found.cleared, rows: found.rows, blasts, destroyed: [], shifts: [] };
  }

  const next = found.grid.map((row) => row.slice());
  const destroyed: Blast[] = [];
  const seen = new Set<string>();
  const columns = new Set<number>();

  for (const blast of blasts) {
    for (let y = blast.y - BOMB_RADIUS; y <= blast.y + BOMB_RADIUS; y += 1) {
      for (let x = blast.x - BOMB_RADIUS; x <= blast.x + BOMB_RADIUS; x += 1) {
        if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
        const key = `${x},${y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (found.rows.includes(y)) continue;
        const ny = mapKeptY(y, found.rows);
        if (ny === null) continue;
        const cell = next[ny]?.[x];
        if (!cell) continue;
        next[ny]![x] = null;
        destroyed.push({ x, y });
        columns.add(x);
      }
    }
  }

  return {
    grid: collapseColumns(next, columns),
    cleared: found.cleared,
    rows: found.rows,
    blasts,
    destroyed,
    shifts: shiftsFor(grid, found.rows, destroyed, columns),
  };
}

/**
 * Carré 5×5 d’une bombe touchée par l’avion.
 * Les trous restent en place : pas de gravité, et une autre bombe du carré n’explose pas.
 */
export function detonateBomb(grid: Grid, origin: Blast): { grid: Grid; destroyed: Blast[] } {
  const next = grid.map((row) => row.slice());
  const destroyed: Blast[] = [];
  for (let y = origin.y - BOMB_RADIUS; y <= origin.y + BOMB_RADIUS; y += 1) {
    for (let x = origin.x - BOMB_RADIUS; x <= origin.x + BOMB_RADIUS; x += 1) {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
      const cell = next[y]?.[x];
      if (!cell) continue;
      next[y]![x] = null;
      destroyed.push({ x, y });
    }
  }
  return { grid: next, destroyed };
}

function mapKeptY(y: number, rows: readonly number[]): number | null {
  if (rows.includes(y)) return null;
  let removedAbove = 0;
  for (const row of rows) if (row < y) removedAbove += 1;
  return rows.length + y - removedAbove;
}

function collapseColumns(grid: Grid, columns: Set<number>): Grid {
  if (columns.size === 0) return grid;
  const next = grid.map((row) => row.slice());
  for (const x of columns) {
    const stack: Cell[] = [];
    for (let y = ROWS - 1; y >= 0; y -= 1) {
      const cell = next[y]?.[x];
      if (cell) stack.push(cell);
    }
    for (let y = ROWS - 1; y >= 0; y -= 1) {
      const row = next[y];
      if (row) row[x] = stack[ROWS - 1 - y] ?? null;
    }
  }
  return next;
}

function shiftsFor(
  grid: Grid,
  rows: readonly number[],
  destroyed: readonly Blast[],
  columns: ReadonlySet<number>,
): Shift[] {
  const gone = new Set(destroyed.map((cell) => `${cell.x},${cell.y}`));
  const cleared = new Set(rows);
  const shifts: Shift[] = [];
  for (let x = 0; x < COLS; x += 1) {
    const survivors: number[] = [];
    for (let y = 0; y < ROWS; y += 1) {
      if (!grid[y]?.[x]) continue;
      if (cleared.has(y) || gone.has(`${x},${y}`)) continue;
      survivors.push(y);
    }
    if (columns.has(x)) {
      survivors.forEach((from, index) => {
        const to = ROWS - survivors.length + index;
        if (to !== from) shifts.push({ x, from, to });
      });
      continue;
    }
    for (const from of survivors) {
      const to = mapKeptY(from, rows);
      if (to !== null && to !== from) shifts.push({ x, from, to });
    }
  }
  return shifts;
}

export interface Shake {
  x: number;
  y: number;
}

/** Secousse de quelques pixels pendant le balayage de la ligne. */
export function explosionShake(elapsed: number, reduced = false): Shake {
  if (reduced) return { x: 0, y: 0 };
  const start = CLEAR_FLASH_MS;
  const end = LINE_CLEAR_EFFECT_MS + 180;
  if (elapsed <= start || elapsed >= end) return { x: 0, y: 0 };
  const u = (elapsed - start) / (end - start);
  const amp = Math.sin(u * Math.PI) * 3.4;
  return {
    x: Math.round(Math.sin(elapsed * 0.11) * amp * 10) / 10,
    y: Math.round(Math.cos(elapsed * 0.17) * amp * 6) / 10,
  };
}

export interface Spark {
  dx: number;
  dy: number;
  alpha: number;
  radius: number;
  heat: number;
}

/** Étincelles en coordonnées de cases, autour du centre de la bombe. */
export function explosionSparks(elapsed: number, reduced = false): Spark[] {
  if (reduced) return [];
  const start = CLEAR_FLASH_MS + 20;
  const life = 460;
  if (elapsed <= start || elapsed >= start + life) return [];
  const u = (elapsed - start) / life;
  const alpha = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
  const sparks: Spark[] = [];
  const count = 14;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.22;
    const dist = (0.3 + u * 2.5) * (0.72 + (i % 3) * 0.2);
    sparks.push({
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - u * 0.4,
      alpha: alpha * (i % 4 === 0 ? 1 : 0.82),
      radius: 0.14 + (i % 3) * 0.08,
      heat: (i % 5) / 4,
    });
  }
  return sparks;
}

/** Intensité du flash d’explosion, de 0 à 1. */
export function explosionFlash(elapsed: number, reduced = false): number {
  if (reduced) return elapsed >= 0 && elapsed < 80 ? 0.6 : 0;
  const peak = CLEAR_FLASH_MS + 30;
  if (elapsed < CLEAR_FLASH_MS * 0.35 || elapsed > LINE_CLEAR_EFFECT_MS + 90) return 0;
  const rise = Math.min(1, elapsed / peak);
  const fade = Math.max(0, 1 - (elapsed - peak) / 280);
  return Math.max(0, Math.min(1, rise * fade));
}
