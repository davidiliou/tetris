import { COLORS, SHAPES } from '../game/pieces';
import type { PieceId } from '../game/types';

/** Couleurs classiques des sept pièces. Le titre ne suit pas le thème choisi. */
export const TITLE_COLORS = [
  COLORS.I,
  COLORS.O,
  COLORS.T,
  COLORS.S,
  COLORS.Z,
  COLORS.J,
  COLORS.L,
] as const;

export type Place = 'title' | 'menu' | 'game';
export type NavAction = 'play' | 'back' | 'start' | 'home';

/**
 * Titre → choix du mode → partie.
 * Accueil ramène au choix du mode. Le retour au titre ne part que de ce choix.
 */
export function navigate(place: Place, action: NavAction): Place {
  if (place === 'title' && action === 'play') return 'menu';
  if (place === 'menu' && action === 'back') return 'title';
  if (place === 'menu' && action === 'start') return 'game';
  if (place === 'game' && action === 'home') return 'menu';
  return place;
}

interface Letter {
  char: string;
  rows: readonly string[];
  paint: (x: number, y: number) => string;
}

const solid =
  (color: string) =>
  (_x: number, _y: number): string =>
    color;

const LETTERS: readonly Letter[] = [
  {
    char: 'T',
    rows: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    paint: (_x, y) => (y === 0 ? COLORS.L : COLORS.I),
  },
  {
    char: 'E',
    rows: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    paint: solid(COLORS.O),
  },
  {
    char: 'T',
    rows: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    paint: solid(COLORS.T),
  },
  {
    char: 'R',
    rows: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    paint: solid(COLORS.S),
  },
  {
    char: 'I',
    rows: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
    paint: solid(COLORS.Z),
  },
  {
    char: 'S',
    rows: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    paint: solid(COLORS.J),
  },
];

export interface TitleBlock {
  char: string;
  x: number;
  y: number;
  color: string;
}

export function titleBlocks(): TitleBlock[] {
  const blocks: TitleBlock[] = [];
  for (const letter of LETTERS) {
    letter.rows.forEach((row, y) => {
      [...row].forEach((cell, x) => {
        if (cell === '#') blocks.push({ char: letter.char, x, y, color: letter.paint(x, y) });
      });
    });
  }
  return blocks;
}

const FALLS: readonly { id: PieceId; x: string; delay: string; duration: string }[] = [
  { id: 'I', x: '3%', delay: '-2s', duration: '15s' },
  { id: 'O', x: '10%', delay: '-9s', duration: '18s' },
  { id: 'L', x: '84%', delay: '-5s', duration: '16s' },
  { id: 'S', x: '92%', delay: '-12s', duration: '14s' },
];

export function renderTitleLogo(root: HTMLElement): void {
  root.replaceChildren();
  LETTERS.forEach((letter, letterIndex) => {
    const group = document.createElement('span');
    group.className = 'title-letter';
    group.setAttribute('aria-hidden', 'true');
    letter.rows.forEach((row, y) => {
      [...row].forEach((cell, x) => {
        if (cell !== '#') return;
        const block = document.createElement('i');
        block.className = 'title-block';
        block.style.gridColumn = String(x + 1);
        block.style.gridRow = String(y + 1);
        block.style.setProperty('--fill', letter.paint(x, y));
        block.style.setProperty('--d', `${letterIndex * 80 + x * 36 + y * 16}ms`);
        group.append(block);
      });
    });
    root.append(group);
  });
}

export function renderTitleFall(root: HTMLElement): void {
  root.replaceChildren();
  for (const spec of FALLS) {
    const piece = document.createElement('span');
    piece.className = 'fall-piece';
    piece.style.left = spec.x;
    piece.style.animationDelay = spec.delay;
    piece.style.animationDuration = spec.duration;
    const cells = SHAPES[spec.id][0];
    const minX = Math.min(...cells.map(([x]) => x));
    const minY = Math.min(...cells.map(([, y]) => y));
    const width = Math.max(...cells.map(([x]) => x)) - minX + 1;
    const height = Math.max(...cells.map(([, y]) => y)) - minY + 1;
    piece.style.gridTemplateColumns = `repeat(${width}, var(--fall))`;
    piece.style.gridTemplateRows = `repeat(${height}, var(--fall))`;
    for (const [x, y] of cells) {
      const block = document.createElement('i');
      block.style.gridColumn = String(x - minX + 1);
      block.style.gridRow = String(y - minY + 1);
      block.style.background = COLORS[spec.id];
      piece.append(block);
    }
    root.append(piece);
  }
}
