import { SevenBag } from './bag';
import { BOMB_BLOCK_POINTS, BOMB_SPAWN_X, bombsDue, resolveClear, type Blast, type Shift } from './bomb';
import { collides, emptyGrid, ghostOf, merge, tryRotate } from './board';
import { progressiveSpeed } from './difficulty';
import { cellsOf } from './pieces';
import {
  PLANE_SHOT_EVERY,
  PLANE_SPAWN_X,
  planeNoseColumn,
  planeShotPoints,
  planesDue,
  resolvePlaneShot,
  specialsInOrder,
} from './plane';
import { HARD_DROP_POINTS, SOFT_DROP_POINTS, dropInterval, levelFromLines, pointsForLines } from './scoring';
import {
  BOMB,
  IDLE_STEP,
  PLANE,
  PREVIEW_COUNT,
  SPAWN_X,
  SPAWN_Y,
  type Grid,
  type Mino,
  type Piece,
  type PlaneShot,
  type Status,
  type StepResult,
} from './types';

export interface StartOptions {
  level?: number;
  grid?: Grid;
  /** La vitesse reste celle du niveau, même après des lignes. */
  fixedSpeed?: boolean;
  /** Vitesse de chute fixe. Sans valeur, elle reprend le niveau de départ et ne suit plus les lignes. */
  speed?: number;
  /** La chute suit le niveau, tous les 10 lignes, jusqu’au maximum. */
  progressive?: boolean;
  /** Affiche la pièce fantôme. Vrai par défaut. */
  showGhost?: boolean;
}

export interface ClearSnapshot {
  rows: number[];
  grid: Grid;
  blasts: Blast[];
  destroyed: Blast[];
  shifts: Shift[];
}

export class Game {
  grid: Grid = emptyGrid();
  /** Grille avant la chute des lignes, pour l'animation. */
  clearSnapshot: ClearSnapshot | null = null;
  current: Piece | null = null;
  hold: Mino | null = null;
  holdLocked = false;
  score = 0;
  lines = 0;
  /** Niveau de score : il monte avec les lignes, sans changer la chute. */
  level = 1;
  /** Niveau de chute. Fixe, ou calé sur le niveau en Progressif. */
  speed = 1;
  progressive = false;
  showGhost = true;
  fixedSpeed = false;
  status: Status = 'ready';
  /** Position de l’avion qui vient de disparaître, en attendant la pièce suivante. */
  departure: { x: number; y: number } | null = null;
  /** Tirs produits par la dernière descente. */
  firedShots: PlaneShot[] = [];

  private readonly bag: SevenBag;
  /** Cases descendues par l’avion en vol. Remis à zéro à chaque apparition. */
  private planeDrops = 0;

  constructor(rng: () => number = Math.random) {
    this.bag = new SevenBag(rng, PREVIEW_COUNT);
  }

  get upcoming(): Mino[] {
    return this.bag.peek(PREVIEW_COUNT);
  }

  get dropMs(): number {
    return dropInterval(this.speed);
  }

  get ghost(): Piece | null {
    if (!this.current || this.status === 'ready') return null;
    return ghostOf(this.grid, this.current);
  }

  /** Pièce fantôme réellement dessinée. Nulle en Expert et en Impossible. */
  visibleGhost(): Piece | null {
    if (!this.showGhost) return null;
    const ghost = this.ghost;
    if (!ghost || !this.current || ghost.y === this.current.y) return null;
    return ghost;
  }

  start(options: StartOptions = {}): void {
    this.grid = options.grid ? options.grid.map((row) => row.slice()) : emptyGrid();
    this.clearSnapshot = null;
    this.current = null;
    this.hold = null;
    this.holdLocked = false;
    this.score = 0;
    this.lines = 0;
    this.level = Math.max(1, Math.floor(options.level ?? 1));
    this.progressive = options.progressive === true;
    this.speed = this.progressive ? 1 : Math.max(1, Math.floor(options.speed ?? this.level));
    if (this.progressive) this.level = 1;
    this.showGhost = options.showGhost !== false;
    this.fixedSpeed = options.fixedSpeed === true;
    this.departure = null;
    this.firedShots = [];
    this.planeDrops = 0;
    this.status = 'running';
    this.spawn();
  }

  togglePause(): void {
    if (this.status === 'running') this.status = 'paused';
    else if (this.status === 'paused') this.status = 'running';
  }

  move(dx: number): boolean {
    const piece = this.active();
    if (!piece || dx === 0) return false;
    const next = { ...piece, x: piece.x + dx };
    if (collides(this.grid, next)) return false;
    this.current = next;
    return true;
  }

  rotate(): boolean {
    const piece = this.active();
    if (!piece || piece.id === PLANE) return false;
    const next = tryRotate(this.grid, piece);
    if (!next) return false;
    this.current = next;
    return true;
  }

  tick(): StepResult {
    return this.descend(false);
  }

  softDrop(): StepResult {
    return this.descend(true);
  }

  hardDrop(): StepResult {
    this.firedShots = [];
    const piece = this.active();
    if (!piece || piece.id === PLANE) return IDLE_STEP;
    let distance = 0;
    while (this.current && this.status === 'running') {
      const next = { ...this.current, y: this.current.y + 1 };
      if (collides(this.grid, next)) break;
      this.current = next;
      distance += 1;
    }
    this.score += distance * HARD_DROP_POINTS;
    return this.lock();
  }

  /** Fait apparaître la pièce qui suit la disparition de l’avion. */
  resumeAfterPlane(): void {
    if (!this.departure) return;
    this.departure = null;
    if (this.status !== 'running') return;
    this.spawn();
  }

  holdPiece(): boolean {
    const piece = this.active();
    if (!piece || this.holdLocked) return false;
    const swapped = this.hold;
    this.hold = piece.id;
    this.holdLocked = true;
    this.spawn(swapped ?? undefined, true);
    return this.status === 'running';
  }

  private active(): Piece | null {
    if (this.status !== 'running' || !this.current) return null;
    return this.current;
  }

  private spawn(id?: Mino, fromHold = false): void {
    const nextId = id ?? this.bag.pull();
    const piece: Piece = {
      id: nextId,
      rotation: 0,
      x: nextId === BOMB ? BOMB_SPAWN_X : nextId === PLANE ? PLANE_SPAWN_X : SPAWN_X,
      y: SPAWN_Y,
    };
    this.current = piece;
    this.planeDrops = 0;
    if (!fromHold) this.holdLocked = false;
    if (collides(this.grid, piece)) this.status = 'over';
  }

  private descend(soft: boolean): StepResult {
    this.firedShots = [];
    const piece = this.active();
    if (!piece) return IDLE_STEP;
    const next = { ...piece, y: piece.y + 1 };
    if (collides(this.grid, next)) return piece.id === PLANE ? this.departPlane() : this.lock();
    this.current = next;
    if (soft) this.score += SOFT_DROP_POINTS;
    if (piece.id !== PLANE) return IDLE_STEP;
    this.planeDrops += 1;
    if (this.planeDrops % PLANE_SHOT_EVERY !== 0) return IDLE_STEP;
    this.firedShots = [this.firePlane()];
    return IDLE_STEP;
  }

  private firePlane(): PlaneShot {
    const piece = this.current;
    if (!piece) return { x: 0, fromY: 0, toY: 0, hitId: null, bomb: false, points: 0 };
    const column = planeNoseColumn(piece);
    const impact = resolvePlaneShot(this.grid, column, piece.y);
    this.grid = impact.grid;
    const points = planeShotPoints(impact.destroyed.length, impact.bomb, this.level);
    this.score += points;
    return {
      x: column,
      fromY: piece.y,
      toY: impact.toY,
      hitId: impact.hitId,
      bomb: impact.bomb,
      points,
    };
  }

  private departPlane(): StepResult {
    const piece = this.current;
    if (!piece) return IDLE_STEP;
    this.departure = { x: piece.x, y: piece.y };
    this.current = null;
    this.planeDrops = 0;
    return { cleared: 0, locked: true, departed: true };
  }

  private lock(): StepResult {
    const piece = this.current;
    if (!piece || this.status !== 'running') return IDLE_STEP;
    const topped = cellsOf(piece).some((cell) => cell.y < 0);
    this.grid = merge(this.grid, piece);
    if (topped) {
      this.current = null;
      this.status = 'over';
      return { cleared: 0, locked: true };
    }
    const beforeLines = this.lines;
    const cleared = resolveClear(this.grid);
    this.clearSnapshot =
      cleared.cleared > 0
        ? {
            rows: cleared.rows,
            grid: this.grid.map((row) => row.slice()),
            blasts: cleared.blasts,
            destroyed: cleared.destroyed,
            shifts: cleared.shifts,
          }
        : null;
    this.grid = cleared.grid;
    if (cleared.cleared > 0) {
      this.score += pointsForLines(cleared.cleared, this.level);
      this.score += cleared.destroyed.length * BOMB_BLOCK_POINTS * this.level;
      this.lines += cleared.cleared;
      if (!this.fixedSpeed) this.level = levelFromLines(this.lines);
      if (this.progressive) this.speed = progressiveSpeed(this.lines);
    }
    const due = specialsInOrder(bombsDue(beforeLines, this.lines), planesDue(beforeLines, this.lines));
    this.spawn();
    if (this.status === 'running') {
      for (let i = due.length - 1; i >= 0; i -= 1) {
        const id = due[i];
        if (id) this.bag.insert(id);
      }
    }
    return { cleared: cleared.cleared, locked: true };
  }
}
