import { DROP_INTERVALS_MS, dropInterval } from './scoring';

/** Dernier palier de chute : au-delà, l’intervalle ne diminue plus. */
export const MAX_SPEED_LEVEL = DROP_INTERVALS_MS.length;

export const DIFFICULTIES = [
  { id: 'facile', name: 'Facile', speed: 1, ghost: true },
  { id: 'moyen', name: 'Moyen', speed: 3, ghost: true },
  { id: 'difficile', name: 'Difficile', speed: 6, ghost: true },
  { id: 'expert', name: 'Expert', speed: 9, ghost: false },
  { id: 'impossible', name: 'Impossible', speed: MAX_SPEED_LEVEL, ghost: false },
] as const;

export type DifficultyId = (typeof DIFFICULTIES)[number]['id'];

export interface Difficulty {
  id: DifficultyId;
  name: string;
  /** Vitesse de chute, fixe pendant toute la partie. */
  speed: number;
  /** Expert et Impossible n’annoncent pas où la pièce va se poser. */
  ghost: boolean;
}

export type BestTable = Record<DifficultyId, number>;

const IDS = new Set<string>(DIFFICULTIES.map((item) => item.id));

export function difficultyById(id: DifficultyId): Difficulty {
  const found = DIFFICULTIES.find((item) => item.id === id);
  if (!found) throw new Error(`Difficulté inconnue : ${id}`);
  return found;
}

export function parseDifficulty(raw: string | null): DifficultyId {
  if (raw && IDS.has(raw)) return raw as DifficultyId;
  return 'facile';
}

export function describeSpeed(speed: number): string {
  if (speed >= MAX_SPEED_LEVEL) return 'Vitesse max';
  return `Vitesse ${speed}`;
}

export function difficultyDetail(spec: Difficulty): string {
  const speed = describeSpeed(spec.speed);
  return spec.ghost ? speed : `${speed} · sans pièce fantôme`;
}

export function emptyBests(): BestTable {
  return { facile: 0, moyen: 0, difficile: 0, expert: 0, impossible: 0 };
}

function readScore(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/** Chaque difficulté a son record. L’ancien score unique, s’il existe, revient à Facile. */
export function parseBests(raw: string | null, legacy: string | null = null): BestTable {
  const table = emptyBests();
  if (raw) {
    try {
      const data = JSON.parse(raw) as unknown;
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        const source = data as Record<string, unknown>;
        for (const spec of DIFFICULTIES) table[spec.id] = readScore(source[spec.id]);
        return table;
      }
    } catch {
      /* Un JSON cassé retombe sur l’ancien score, puis sur zéro. */
    }
  }
  table.facile = readScore(Number(legacy));
  return table;
}

export function serializeBests(table: BestTable): string {
  return JSON.stringify(table);
}

export function recordBest(table: BestTable, id: DifficultyId, score: number): BestTable {
  const next = readScore(score);
  if (next <= table[id]) return table;
  return { ...table, [id]: next };
}

export function dropMsFor(id: DifficultyId): number {
  return dropInterval(difficultyById(id).speed);
}
