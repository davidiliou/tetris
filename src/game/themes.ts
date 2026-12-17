import { COLORS } from './pieces';
import { PIECE_IDS, type PieceId } from './types';

export const THEME_IDS = [
  'classique',
  'neon',
  'pastel',
  'retro',
  'bonbons',
  'noel',
  'espace',
  'ocean',
  'lave',
  'bois',
  'glace',
  'matrix',
] as const;

export type ThemeId = (typeof THEME_IDS)[number];
export type CellStyle =
  | 'gloss'
  | 'neon'
  | 'soft'
  | 'pixel'
  | 'candy'
  | 'festive'
  | 'crystal'
  | 'water'
  | 'magma'
  | 'grain'
  | 'frost'
  | 'code';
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
      T: '#8fb83a',
      S: '#6ea338',
      Z: '#c5e06a',
      J: '#3fbf6a',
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
      J: '#48b67a',
      L: '#ff8f8f',
    },
    style: 'festive',
    ghost: 'outline',
    clear: '#fff1c4',
    background: ['#14281c', '#1a0c12'],
    grid: ['rgba(255,241,196,0.035)', 'rgba(31,170,98,0.07)'],
  },
  {
    id: 'espace',
    name: 'Espace',
    blurb: 'Étoiles et cristaux',
    colors: {
      I: '#8ee7ff',
      O: '#ffcc66',
      T: '#d08bff',
      S: '#5dffe1',
      Z: '#ff6d8a',
      J: '#8aa2ff',
      L: '#f5b0ff',
    },
    style: 'crystal',
    ghost: 'glow',
    clear: '#f4f7ff',
    background: ['#10182e', '#050814'],
    grid: ['rgba(140,170,255,0.035)', 'rgba(140,170,255,0.06)'],
  },
  {
    id: 'ocean',
    name: 'Océan',
    blurb: 'Bulles et reflets',
    colors: {
      I: '#49d4ff',
      O: '#ffe9a0',
      T: '#9eb6ff',
      S: '#1ad6a0',
      Z: '#ff5d8f',
      J: '#6f8cff',
      L: '#c8fff4',
    },
    style: 'water',
    ghost: 'outline',
    clear: '#e9fbff',
    background: ['#0a4c66', '#06263a'],
    grid: ['rgba(120,210,255,0.05)', 'rgba(120,210,255,0.09)'],
  },
  {
    id: 'lave',
    name: 'Lave',
    blurb: 'Cœur incandescent',
    colors: {
      I: '#ffb000',
      O: '#ffe566',
      T: '#ff4b1f',
      S: '#ff2d2d',
      Z: '#ff8a1e',
      J: '#ff7a62',
      L: '#ffd0a6',
    },
    style: 'magma',
    ghost: 'glow',
    clear: '#fff1d6',
    background: ['#3a0d06', '#140403'],
    grid: ['rgba(255,90,20,0.05)', 'rgba(255,90,20,0.1)'],
  },
  {
    id: 'bois',
    name: 'Bois',
    blurb: 'Essences contrastées',
    colors: {
      I: '#f6e6c8',
      O: '#e6b04a',
      T: '#c24b3a',
      S: '#9a6840',
      Z: '#e08a78',
      J: '#3e7396',
      L: '#efe07a',
    },
    style: 'grain',
    ghost: 'outline',
    clear: '#fff4e0',
    background: ['#1a120c', '#0c0906'],
    grid: ['rgba(232,196,140,0.05)', 'rgba(232,196,140,0.09)'],
  },
  {
    id: 'glace',
    name: 'Glace',
    blurb: 'Givre translucide',
    colors: {
      I: '#f7fcff',
      O: '#d5f1ff',
      T: '#7ec8ea',
      S: '#c8fff6',
      Z: '#a9d4ff',
      J: '#e7f3ff',
      L: '#b7e4ff',
    },
    style: 'frost',
    ghost: 'outline',
    clear: '#ffffff',
    background: ['#24506c', '#163044'],
    grid: ['rgba(220,245,255,0.05)', 'rgba(220,245,255,0.1)'],
  },
  {
    id: 'matrix',
    name: 'Matrix',
    blurb: 'Pluie de caractères',
    colors: {
      I: '#c8ffc4',
      O: '#39ff14',
      T: '#00e05a',
      S: '#7dff6b',
      Z: '#14964a',
      J: '#b6ff4a',
      L: '#e8ffe4',
    },
    style: 'code',
    ghost: 'outline',
    clear: '#d8ffd8',
    background: ['#031208', '#020805'],
    grid: ['rgba(0,255,70,0.05)', 'rgba(0,255,70,0.1)'],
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
