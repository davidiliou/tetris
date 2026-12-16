import { COLORS } from './pieces';
import { PIECE_IDS, type PieceId } from './types';

export const THEME_IDS = ['classique', 'neon', 'pastel', 'retro', 'bonbons', 'noel'] as const;

export type ThemeId = (typeof THEME_IDS)[number];
export type CellStyle = 'gloss' | 'neon' | 'soft' | 'pixel' | 'candy' | 'festive';
export type GhostStyle = 'outline' | 'soft' | 'glow';

export interface Theme {
  id: ThemeId;
  name: string;
  blurb: string;
  colors: Record<PieceId, string>;
  style: CellStyle;
  ghost: GhostStyle;
  /** Couleur du flash quand des lignes disparaissent. */
  clear: string;
  background: readonly [string, string];
  grid: readonly [string, string];
}

export const THEME_FADE_MS = 320;

export const THEMES: readonly Theme[] = [
  {
    id: 'classique',
    name: 'Classique',
    blurb: 'Couleurs d’origine',
    colors: { ...COLORS },
    style: 'gloss',
    ghost: 'outline',
    clear: '#ffffff',
    background: ['#12182e', '#080b16'],
    grid: ['rgba(255,255,255,0.028)', 'rgba(255,255,255,0.045)'],
  },
  {
    id: 'neon',
    name: 'Néon',
    blurb: 'Lumière vive',
    colors: {
      I: '#14f1ff',
      O: '#f6ff38',
      T: '#ff2bd6',
      S: '#3dff8a',
      Z: '#ff2450',
      J: '#5a6bff',
      L: '#ff6a00',
    },
    style: 'neon',
    ghost: 'glow',
    clear: '#e8fbff',
    background: ['#140818', '#07010f'],
    grid: ['rgba(20,241,255,0.035)', 'rgba(255,43,214,0.05)'],
  },
  {
    id: 'pastel',
    name: 'Pastel',
    blurb: 'Tons doux',
    colors: {
      I: '#b7eef5',
      O: '#ffe8a8',
      T: '#ebc8f8',
      S: '#c8f0d4',
      Z: '#f8c6d2',
      J: '#c9d8fb',
      L: '#f8d4b4',
    },
    style: 'soft',
    ghost: 'soft',
    clear: '#fff4fa',
    background: ['#24283d', '#171a2a'],
    grid: ['rgba(255,255,255,0.04)', 'rgba(255,255,255,0.07)'],
  },
  {
    id: 'retro',
    name: 'Rétro',
    blurb: 'Pixels verts',
    colors: {
      I: '#d2f25a',
      O: '#9bbc0f',
      T: '#6d9428',
      S: '#4e7a1f',
      Z: '#c5e06a',
      J: '#2f5a22',
      L: '#e4ff9a',
    },
    style: 'pixel',
    ghost: 'outline',
    clear: '#e7ff9a',
    background: ['#1c4a14', '#0c240c'],
    grid: ['rgba(215,242,90,0.05)', 'rgba(215,242,90,0.09)'],
  },
  {
    id: 'bonbons',
    name: 'Bonbons',
    blurb: 'Ronds sucrés',
    colors: {
      I: '#ff8ec8',
      O: '#ffe56a',
      T: '#d4a6ff',
      S: '#8dffc8',
      Z: '#ff6d8a',
      J: '#7ecbff',
      L: '#ffb15a',
    },
    style: 'candy',
    ghost: 'outline',
    clear: '#fff8fb',
    background: ['#2a1024', '#140810'],
    grid: ['rgba(255,180,210,0.04)', 'rgba(255,180,210,0.07)'],
  },
  {
    id: 'noel',
    name: 'Noël',
    blurb: 'Rouge, vert et or',
    colors: {
      I: '#f4f7ff',
      O: '#ffd15c',
      T: '#1faa62',
      S: '#e23d3d',
      Z: '#b6f3d0',
      J: '#146b3a',
      L: '#ff8f8f',
    },
    style: 'festive',
    ghost: 'outline',
    clear: '#fff1c4',
    background: ['#14281c', '#1a0c12'],
    grid: ['rgba(255,241,196,0.035)', 'rgba(31,170,98,0.07)'],
  },
];

const BY_ID = Object.fromEntries(THEMES.map((theme) => [theme.id, theme])) as Record<ThemeId, Theme>;

export function themeById(id: ThemeId): Theme {
  return BY_ID[id];
}

export function parseThemeId(value: string | null | undefined): ThemeId {
  if (value && (THEME_IDS as readonly string[]).includes(value)) return value as ThemeId;
  return 'classique';
}

export function parseRandomThemes(value: string | null | undefined): boolean {
  return value === '1' || value === 'true';
}

export function pickDifferentTheme(current: ThemeId, rng: () => number = Math.random): ThemeId {
  const others = THEME_IDS.filter((id) => id !== current);
  const roll = rng();
  const index = Math.min(others.length - 1, Math.max(0, Math.floor(roll * others.length)));
  return others[index] ?? 'classique';
}

/** Un Tetris (4 lignes) peut changer de thème. Les autres effacements restent en place. */
export function themeAfterClear(
  current: ThemeId,
  cleared: number,
  randomize: boolean,
  rng: () => number = Math.random,
): ThemeId {
  if (!randomize || cleared < 4) return current;
  return pickDifferentTheme(current, rng);
}

function channel(hex: string, shift: number): number {
  return (Number.parseInt(hex.slice(1), 16) >> shift) & 255;
}

export function blendHex(from: string, to: string, t: number): string {
  const amount = Math.min(1, Math.max(0, t));
  const mix = (shift: number) => Math.round(channel(from, shift) + (channel(to, shift) - channel(from, shift)) * amount);
  const hex = (value: number) => value.toString(16).padStart(2, '0');
  return `#${hex(mix(16))}${hex(mix(8))}${hex(mix(0))}`;
}

export function blendTheme(from: Theme, to: Theme, t: number): Theme {
  const amount = Math.min(1, Math.max(0, t));
  const colors = {} as Record<PieceId, string>;
  for (const id of PIECE_IDS) colors[id] = blendHex(from.colors[id], to.colors[id], amount);
  const toward = amount >= 0.5 ? to : from;
  return {
    ...toward,
    colors,
    clear: blendHex(from.clear, to.clear, amount),
    background: [
      blendHex(from.background[0], to.background[0], amount),
      blendHex(from.background[1], to.background[1], amount),
    ],
    grid: amount >= 0.5 ? to.grid : from.grid,
  };
}
