import { mulberry32 } from './bag';
import { emptyGrid } from './board';
import { PIECE_IDS, COLS, ROWS, type Grid, type PieceId } from './types';

export interface ChallengeLevel {
  level: number;
  /** Vitesse fixe : même échelle que le niveau du mode classique. */
  speed: number;
  seconds: number;
  /** Lignes déjà remplies, collées en bas de la grille. */
  rows: number;
  /** Trous par ligne pré-remplie. */
  holes: number;
}

export const CHALLENGE_LEVELS: readonly ChallengeLevel[] = [
  { level: 1, speed: 1, seconds: 60, rows: 2, holes: 2 },
  { level: 2, speed: 2, seconds: 75, rows: 3, holes: 2 },
  { level: 3, speed: 3, seconds: 90, rows: 4, holes: 2 },
  { level: 4, speed: 4, seconds: 105, rows: 4, holes: 2 },
  { level: 5, speed: 5, seconds: 120, rows: 5, holes: 2 },
  { level: 6, speed: 6, seconds: 135, rows: 6, holes: 1 },
  { level: 7, speed: 7, seconds: 150, rows: 6, holes: 1 },
  { level: 8, speed: 8, seconds: 165, rows: 7, holes: 1 },
  { level: 9, speed: 9, seconds: 180, rows: 8, holes: 1 },
  { level: 10, speed: 10, seconds: 180, rows: 9, holes: 1 },
];

export const CHALLENGE_COUNT = CHALLENGE_LEVELS.length;

export type ChallengeVerdict = 'playing' | 'won' | 'lost';

export interface ChallengeProgress {
  unlocked: number;
  cleared: readonly number[];
}

export function challengeByLevel(level: number): ChallengeLevel {
  const found = CHALLENGE_LEVELS.find((item) => item.level === level);
  if (!found) throw new Error(`Niveau inconnu : ${level}`);
  return found;
}

export function nextChallenge(level: number): number | null {
  if (level < 1 || level >= CHALLENGE_COUNT) return null;
  return level + 1;
}

/** Affiche un compte à rebours en minutes:secondes, arrondi à la seconde supérieure. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function describeDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  const minuteLabel = minutes > 1 ? `${minutes} minutes` : minutes === 1 ? '1 minute' : '';
  if (rest === 0) return minuteLabel || '0 seconde';
  const secondLabel = `${rest} ${rest > 1 ? 'secondes' : 'seconde'}`;
  return minuteLabel ? `${minuteLabel} ${secondLabel}` : secondLabel;
}

export function advanceClock(elapsedMs: number, durationMs: number, dtMs: number, frozen: boolean): number {
  if (frozen) return elapsedMs;
  return Math.min(durationMs, Math.max(0, elapsedMs) + Math.max(0, dtMs));
}

/** Un chiffre par seconde, puis un GO! plus court. */
export const COUNTDOWN_BEAT_MS = 1000;
export const COUNTDOWN_GO_MS = 600;

export const COUNTDOWN_CUES = [
  { label: '3', ms: COUNTDOWN_BEAT_MS },
  { label: '2', ms: COUNTDOWN_BEAT_MS },
  { label: '1', ms: COUNTDOWN_BEAT_MS },
  { label: 'GO!', ms: COUNTDOWN_GO_MS },
] as const;

export type CountdownLabel = (typeof COUNTDOWN_CUES)[number]['label'];

export interface CountdownState {
  label: CountdownLabel | null;
  /** 0 à l’apparition du mot, 1 à la fin de son animation. */
  progress: number;
  /** Le chrono du défi ne court qu’une fois le GO! terminé. */
  clockRunning: boolean;
}

export function countdownDuration(): number {
  return COUNTDOWN_CUES.reduce((total, cue) => total + cue.ms, 0);
}

export function countdownAt(elapsedMs: number): CountdownState {
  const elapsed = Math.max(0, elapsedMs);
  let cursor = 0;
  for (const cue of COUNTDOWN_CUES) {
    if (elapsed < cursor + cue.ms) {
      return {
        label: cue.label,
        progress: (elapsed - cursor) / cue.ms,
        clockRunning: false,
      };
    }
    cursor += cue.ms;
  }
  return { label: null, progress: 1, clockRunning: true };
}

/** Avance le chrono du défi seulement après le GO!. */
export function elapsedAfterCountdown(
  countdownMs: number,
  frameMs: number,
  durationMs: number,
  alreadyElapsed = 0,
): number {
  return advanceClock(alreadyElapsed, durationMs, frameMs, !countdownAt(countdownMs).clockRunning);
}

export function remainingMs(elapsedMs: number, durationMs: number): number {
  return Math.max(0, durationMs - elapsedMs);
}

/** Le temps écoulé l’emporte : si le chrono se termine dans la même frame qu’un débordement, le défi est réussi. */
export function challengeVerdict(elapsedMs: number, durationMs: number, topped: boolean): ChallengeVerdict {
  if (elapsedMs >= durationMs) return 'won';
  if (topped) return 'lost';
  return 'playing';
}

export function emptyProgress(): ChallengeProgress {
  return { unlocked: 1, cleared: [] };
}

export function isUnlocked(progress: ChallengeProgress, level: number): boolean {
  return level >= 1 && level <= CHALLENGE_COUNT && level <= progress.unlocked;
}

export function recordVictory(progress: ChallengeProgress, level: number): ChallengeProgress {
  if (level < 1 || level > CHALLENGE_COUNT) return progress;
  const cleared = progress.cleared.includes(level)
    ? progress.cleared
    : [...progress.cleared, level].sort((a, b) => a - b);
  return {
    unlocked: Math.min(CHALLENGE_COUNT, Math.max(progress.unlocked, level + 1)),
    cleared,
  };
}

export function progressAfter(
  progress: ChallengeProgress,
  level: number,
  verdict: ChallengeVerdict,
): ChallengeProgress {
  if (verdict !== 'won') return progress;
  return recordVictory(progress, level);
}

export function serializeProgress(progress: ChallengeProgress): string {
  return JSON.stringify({ unlocked: progress.unlocked, cleared: progress.cleared });
}

export function parseProgress(raw: string | null | undefined): ChallengeProgress {
  if (!raw) return emptyProgress();
  try {
    const data = JSON.parse(raw) as { unlocked?: unknown; cleared?: unknown };
    const clearedRaw = Array.isArray(data.cleared) ? data.cleared : [];
    const cleared = [...new Set(
      clearedRaw
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 1 && value <= CHALLENGE_COUNT),
    )].sort((a, b) => a - b);
    const requested = Number(data.unlocked);
    const unlocked = Number.isInteger(requested) ? Math.min(CHALLENGE_COUNT, Math.max(1, requested)) : 1;
    const fromClears = cleared.reduce((max, level) => Math.max(max, Math.min(CHALLENGE_COUNT, level + 1)), 1);
    return { unlocked: Math.max(unlocked, fromClears), cleared };
  } catch {
    return emptyProgress();
  }
}

function pickHoles(rng: () => number, count: number, avoid: number): number[] {
  const holes: number[] = [];
  let spins = 0;
  while (holes.length < count && spins < 30) {
    spins += 1;
    const column = Math.floor(rng() * COLS);
    if (holes.includes(column)) continue;
    if (holes.length === 0 && count === 1 && column === avoid) continue;
    holes.push(column);
  }
  for (let column = 0; column < COLS && holes.length < count; column += 1) {
    if (!holes.includes(column)) holes.push(column);
  }
  return holes;
}

/** Grille de départ fixe pour un niveau : des lignes trouées en bas, le haut reste libre. */
export function challengeGrid(level: number): Grid {
  const spec = challengeByLevel(level);
  const rng = mulberry32(level * 997 + 0x5e1f);
  const grid = emptyGrid();
  const first = ROWS - spec.rows;
  let avoid = -1;
  for (let y = first; y < ROWS; y += 1) {
    const holes = pickHoles(rng, spec.holes, avoid);
    avoid = holes[0] ?? avoid;
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < COLS; x += 1) {
      if (holes.includes(x)) continue;
      row[x] = PIECE_IDS[Math.floor(rng() * PIECE_IDS.length)] ?? 'I';
    }
  }
  return grid;
}

export function garbageRows(grid: Grid): number[] {
  const rows: number[] = [];
  for (let y = 0; y < grid.length; y += 1) {
    if (grid[y]?.some((cell) => cell !== null)) rows.push(y);
  }
  return rows;
}

export function holeCount(row: readonly (PieceId | null)[] | undefined): number {
  if (!row) return 0;
  return row.filter((cell) => cell === null).length;
}
