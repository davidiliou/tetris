/** Millisecondes entre deux descentes automatiques, du niveau 1 au niveau 14. */
export const DROP_INTERVALS_MS = [
  800, 720, 630, 550, 470, 380, 300, 220, 160, 100, 80, 70, 60, 50,
] as const;

export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;

const LINE_POINTS = [0, 100, 300, 500, 800] as const;

export function pointsForLines(count: number, level: number): number {
  if (count < 1 || level < 1) return 0;
  return (LINE_POINTS[count] ?? 0) * level;
}

export function levelFromLines(lines: number): number {
  return Math.floor(Math.max(0, lines) / 10) + 1;
}

export function dropInterval(level: number): number {
  const index = Math.min(DROP_INTERVALS_MS.length, Math.max(1, level)) - 1;
  return DROP_INTERVALS_MS[index] ?? 50;
}
