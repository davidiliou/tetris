import { collides } from './board';
import { cellsOf } from './pieces';
import { COLS, PIECE_IDS, ROWS, type Grid, type Mino, type Piece } from './types';

/** Première rangée après 7 secondes, puis de plus en plus vite. */
export const RISE_START_MS = 7000;
export const RISE_MIN_MS = 1600;
export const RISE_STEP_MS = 15_000;
export const RISE_STEP_CUT_MS = 450;

export function riseInterval(elapsedMs: number): number {
  const steps = Math.floor(Math.max(0, elapsedMs) / RISE_STEP_MS);
  return Math.max(RISE_MIN_MS, RISE_START_MS - steps * RISE_STEP_CUT_MS);
}

export function formatSurvival(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export interface RiseRecord {
  timeMs: number;
  score: number;
}

export function emptyRiseRecord(): RiseRecord {
  return { timeMs: 0, score: 0 };
}

export function parseRiseRecord(raw: string | null): RiseRecord {
  if (!raw) return emptyRiseRecord();
  try {
    const value = JSON.parse(raw) as { timeMs?: unknown; score?: unknown };
    const timeMs = typeof value.timeMs === 'number' && Number.isFinite(value.timeMs) ? value.timeMs : 0;
    const score = typeof value.score === 'number' && Number.isFinite(value.score) ? value.score : 0;
    return { timeMs: Math.max(0, timeMs), score: Math.max(0, score) };
  } catch {
    return emptyRiseRecord();
  }
}

export function serializeRiseRecord(record: RiseRecord): string {
  return JSON.stringify({
    timeMs: Math.max(0, Math.floor(record.timeMs)),
    score: Math.max(0, Math.floor(record.score)),
  });
}

export function mergeRiseRecord(current: RiseRecord, timeMs: number, score: number): RiseRecord {
  return {
    timeMs: Math.max(current.timeMs, Math.max(0, timeMs)),
    score: Math.max(current.score, Math.max(0, score)),
  };
}

/** Pousse toute la grille d’une rangée. Un bloc déjà sur la première ligne sort de l’écran. */
export function pushRiseRow(
  grid: Grid,
  hole: number,
  fill: (x: number) => Mino,
): { grid: Grid; topped: boolean } {
  const topped = (grid[0] ?? []).some((cell) => cell !== null);
  const clamped = Math.min(COLS - 1, Math.max(0, Math.floor(hole)));
  const next: Grid = [];
  for (let y = 0; y < ROWS - 1; y += 1) next.push((grid[y + 1] ?? []).slice());
  next.push(Array.from({ length: COLS }, (_, x) => (x === clamped ? null : fill(x))));
  return { grid: next, topped };
}

/**
 * Remonte la pièce active tant qu’elle chevauche la pile.
 * `null` si elle sort entièrement de la grille ou n’a plus de place.
 */
export function liftPiece(grid: Grid, piece: Piece): Piece | null {
  let next = piece;
  for (let i = 0; i <= ROWS + 4; i += 1) {
    if (!collides(grid, next)) {
      const cells = cellsOf(next);
      if (cells.length > 0 && cells.every((cell) => cell.y < 0)) return null;
      return next;
    }
    next = { ...next, y: next.y - 1 };
  }
  return null;
}

/** Indice de pièce ordinaire, pour remplir une rangée qui monte. */
export function riseFillId(rng: () => number): (typeof PIECE_IDS)[number] {
  const index = Math.min(PIECE_IDS.length - 1, Math.max(0, Math.floor(rng() * PIECE_IDS.length)));
  return PIECE_IDS[index] ?? 'I';
}
