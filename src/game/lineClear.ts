export const CLEAR_FLASH_MS = 140;
export const CLEAR_SWEEP_MS = 220;
export const CLEAR_FALL_MS = 110;
/** Chute un peu plus longue quand une bombe a ouvert des trous. */
export const EXPLOSION_FALL_MS = 280;
export const LINE_CLEAR_EFFECT_MS = CLEAR_FLASH_MS + CLEAR_SWEEP_MS;
export const LINE_CLEAR_TOTAL_MS = LINE_CLEAR_EFFECT_MS + CLEAR_FALL_MS;

export type ClearPhase = 'flash' | 'sweep' | 'fall' | 'done';

export interface LineClearPose {
  phase: ClearPhase;
  /** Intensité du blanc, de 0 à 1. */
  flash: number;
  /** Portion déjà effacée de chaque ligne, de 0 à 1. */
  sweep: number;
  /** Descente des lignes restantes, de 0 à 1. */
  fall: number;
  tetris: boolean;
}

const REDUCED_MS = 120;

export function lineClearDuration(reduced = false, explosion = false): { effect: number; total: number } {
  if (reduced) return { effect: REDUCED_MS, total: REDUCED_MS };
  const fall = explosion ? EXPLOSION_FALL_MS : CLEAR_FALL_MS;
  return { effect: LINE_CLEAR_EFFECT_MS, total: LINE_CLEAR_EFFECT_MS + fall };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** Pose visuelle d'un effacement. L'effet dure 360 ms, puis la pile tombe. */
export function lineClearPose(
  elapsedMs: number,
  count: number,
  reduced = false,
  explosion = false,
): LineClearPose {
  const tetris = count >= 4;
  const done: LineClearPose = { phase: 'done', flash: 0, sweep: 1, fall: 1, tetris };
  if (count <= 0) return done;
  const timing = lineClearDuration(reduced, explosion);
  if (reduced) {
    if (elapsedMs >= timing.total) return done;
    return { phase: 'flash', flash: 1, sweep: 0, fall: 0, tetris };
  }

  const elapsed = Math.max(0, elapsedMs);
  if (elapsed >= timing.total) return done;

  if (elapsed < CLEAR_FLASH_MS) {
    const u = elapsed / CLEAR_FLASH_MS;
    const blinks = tetris ? 3 : 2;
    const wave = 0.5 + 0.5 * Math.cos(u * blinks * Math.PI * 2);
    return {
      phase: 'flash',
      flash: tetris ? 0.55 + 0.45 * wave : wave,
      sweep: 0,
      fall: 0,
      tetris,
    };
  }

  if (elapsed < timing.effect) {
    const u = (elapsed - CLEAR_FLASH_MS) / CLEAR_SWEEP_MS;
    return {
      phase: 'sweep',
      flash: (1 - u) * (tetris ? 0.9 : 0.55),
      sweep: easeInOut(u),
      fall: 0,
      tetris,
    };
  }

  const fallMs = timing.total - timing.effect;
  const u = (elapsed - timing.effect) / fallMs;
  return { phase: 'fall', flash: 0, sweep: 1, fall: 1 - (1 - u) ** 3, tetris };
}

/** 1 si la case est encore là, 0 si le balayage l'a déjà emportée. */
export function clearCellVisibility(x: number, cols: number, pose: LineClearPose): number {
  if (pose.phase === 'flash') return 1;
  if (pose.phase !== 'sweep') return 0;
  if (!pose.tetris) {
    const passed = pose.sweep * (cols + 0.4) - x;
    if (passed >= 1) return 0;
    if (passed <= 0) return 1;
    return 1 - passed;
  }
  const center = (cols - 1) / 2;
  const passed = pose.sweep * (center + 1.2) - Math.abs(x - center);
  if (passed >= 1.1) return 0;
  if (passed <= 0) return 1;
  return 1 - passed / 1.1;
}
