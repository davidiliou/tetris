export const COLS = 10;
export const ROWS = 20;
export const SPAWN_X = 3;
export const SPAWN_Y = 0;
export const PREVIEW_COUNT = 5;

export const PIECE_IDS = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const;

export type PieceId = (typeof PIECE_IDS)[number];
/** Bombe 1×1. Elle n’entre pas dans le sac : elle s’insère toutes les 25 lignes. */
export const BOMB = 'B' as const;
export type Mino = PieceId | typeof BOMB;
export type Rotation = 0 | 1 | 2 | 3;
export type Cell = Mino | null;
export type Grid = Cell[][];

export interface Piece {
  id: Mino;
  rotation: Rotation;
  x: number;
  y: number;
}

export type Status = 'ready' | 'running' | 'paused' | 'over';

export interface StepResult {
  cleared: number;
  locked: boolean;
}

export const IDLE_STEP: StepResult = { cleared: 0, locked: false };
