import { PIECE_IDS, type Mino, type PieceId } from './types';

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleBag(rng: () => number): PieceId[] {
  const bag = [...PIECE_IDS];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const swap = bag[i]!;
    bag[i] = bag[j]!;
    bag[j] = swap;
  }
  return bag;
}

/** Générateur 7-bag : chaque sac de 7 contient exactement une fois chaque pièce. */
export class SevenBag {
  private queue: Mino[] = [];

  constructor(
    private readonly rng: () => number,
    private readonly preview = 5,
  ) {}

  private fill(min: number): void {
    while (this.queue.length < min) this.queue.push(...shuffleBag(this.rng));
  }

  pull(): Mino {
    if (this.queue.length < this.preview) this.fill(7);
    const next = this.queue.shift();
    if (!next) throw new Error('Générateur de pièces vide');
    if (this.queue.length < this.preview) this.fill(7);
    return next;
  }

  peek(count: number): Mino[] {
    if (this.queue.length < count) this.fill(Math.max(7, count));
    return this.queue.slice(0, count);
  }

  /** Glisse une pièce en tête de file, visible tout de suite dans l’aperçu. */
  insert(id: Mino): void {
    if (this.queue.length < this.preview) this.fill(Math.max(7, this.preview));
    this.queue.unshift(id);
  }
}
