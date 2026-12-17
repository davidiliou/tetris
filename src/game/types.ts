export const COLS = 10;
export const ROWS = 20;
export const SPAWN_X = 3;
export const SPAWN_Y = 0;
export const PREVIEW_COUNT = 5;

export const PIECE_IDS = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const;

export type PieceId = (typeof PIECE_IDS)[number];
/** Bombe 1×1. Elle n’entre pas dans le sac : elle s’insère toutes les 10 lignes. */
export const BOMB = 'B' as const;
/** Avion 3×1. Il n’entre pas dans le sac : il s’insère toutes les 15 lignes. */
export const PLANE = 'A' as const;
export type Mino = PieceId | typeof BOMB | typeof PLANE;

/** Tir déjà résolu. L’animation ne fait que le suivre. */
export interface PlaneShot {
  x: number;
  fromY: number;
  toY: number;
  hitId: Mino | null;
  bomb: boolean;
  points: number;
}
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
  /** L’avion a quitté la grille sans y laisser de bloc. */
  departed?: boolean;
}

export const IDLE_STEP: StepResult = { cleared: 0, locked: false };
