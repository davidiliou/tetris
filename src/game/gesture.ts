/** Un déplacement plus court est un tap : rotation. */
export const TAP_DISTANCE = 16;
/** Seuil d’un balayage, en pixels. */
export const SWIPE_DISTANCE = 28;
/** Au-delà, un balayage vers le bas est une chute directe. */
export const HARD_SPEED = 0.85;

export type Gesture = 'rotate' | 'left' | 'right' | 'soft' | 'hard';

export function classifyGesture(dx: number, dy: number, dt: number): Gesture | null {
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const dist = Math.hypot(dx, dy);
  if (dist < TAP_DISTANCE) return 'rotate';
  if (adx > ady && adx >= SWIPE_DISTANCE) return dx < 0 ? 'left' : 'right';
  if (dy >= SWIPE_DISTANCE && ady > adx) {
    const speed = dy / Math.max(16, dt);
    return speed >= HARD_SPEED ? 'hard' : 'soft';
  }
  return null;
}
