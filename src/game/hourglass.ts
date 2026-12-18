/** Un sablier entre dans la file toutes les 12 lignes. */
export const HOURGLASS_EVERY = 12;
/** La chute est deux fois plus lente pendant dix secondes. */
export const HOURGLASS_MS = 10_000;
/** Colonne d’apparition, au centre, comme la bombe. */
export const HOURGLASS_SPAWN_X = 4;

export function hourglassesDue(before: number, after: number): number {
  const crossed =
    Math.floor(Math.max(0, after) / HOURGLASS_EVERY) - Math.floor(Math.max(0, before) / HOURGLASS_EVERY);
  return Math.max(0, crossed);
}
