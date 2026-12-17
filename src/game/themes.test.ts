import { describe, expect, it } from 'vitest';

function luminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

function contrastRatio(hex: string, other: string): number {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const rel = (color: string) => {
    const value = Number.parseInt(color.slice(1), 16);
    return (
      0.2126 * linear((value >> 16) & 255) +
      0.7152 * linear((value >> 8) & 255) +
      0.0722 * linear(value & 255)
    );
  };
  const left = rel(hex);
  const right = rel(other);
  return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
}
import { PIECE_IDS } from './types';
import {
  THEME_FADE_MS,
  THEME_IDS,
  THEMES,
  blendHex,
  blendTheme,
  parseRandomThemes,
  parseThemeId,
  pickDifferentTheme,
  themeAfterClear,
  themeById,
  type ThemeId,
} from './themes';

describe('thèmes de blocs', () => {
  it('propose douze thèmes distincts, avec une couleur par pièce', () => {
    expect(THEMES.map((theme) => theme.id)).toEqual([...THEME_IDS]);
    expect(THEMES.map((theme) => theme.name)).toEqual([
      'Classique',
      'Néon',
      'Pastel',
      'Rétro',
      'Bonbons',
      'Noël',
      'Espace',
      'Océan',
      'Lave',
      'Bois',
      'Glace',
      'Matrix',
    ]);
    expect(new Set(THEMES.map((theme) => theme.name)).size).toBe(THEMES.length);

    for (const theme of THEMES) {
      expect(themeById(theme.id)).toBe(theme);
      for (const id of PIECE_IDS) {
        expect(theme.colors[id]).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(theme.clear).toMatch(/^#[0-9a-f]{6}$/);
    }

    expect(themeById('classique').colors.I).toBe('#45e0ff');
    expect(themeById('retro').style).toBe('pixel');
    expect(themeById('retro').clear).not.toBe('#ffffff');
    expect(themeById('neon').ghost).toBe('glow');
    expect(themeById('pastel').ghost).toBe('soft');
    expect(themeById('classique').ghost).toBe('outline');
    expect(new Set(THEMES.map((theme) => theme.style)).size).toBe(THEMES.length);
    expect(themeById('espace').style).toBe('crystal');
    expect(themeById('ocean').style).toBe('water');
    expect(themeById('lave').style).toBe('magma');
    expect(themeById('bois').style).toBe('grain');
    expect(themeById('bois').background[1]).toBe('#0c0906');
    expect(themeById('glace').style).toBe('frost');
    expect(themeById('matrix').style).toBe('code');
    for (const theme of THEMES) {
      expect(luminance(theme.clear)).toBeGreaterThan(0.72);
    }
  });

  it('sépare chaque pièce du fond par un contraste minimal', () => {
    for (const theme of THEMES) {
      for (const id of PIECE_IDS) {
        for (const background of theme.background) {
          const ratio = contrastRatio(theme.colors[id], background);
          expect(ratio, `${theme.id} ${id} sur ${background}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('éloigne les palettes les unes des autres', () => {
    for (let i = 0; i < THEMES.length; i += 1) {
      for (let j = i + 1; j < THEMES.length; j += 1) {
        const left = THEMES[i]!;
        const right = THEMES[j]!;
        const diffs = PIECE_IDS.filter((id) => left.colors[id] !== right.colors[id]);
        expect(diffs.length).toBeGreaterThanOrEqual(4);
        expect(left.background[1]).not.toBe(right.background[1]);
      }
    }
  });

  it('retombe sur Classique si la valeur enregistrée est inconnue', () => {
    expect(parseThemeId(null)).toBe('classique');
    expect(parseThemeId('')).toBe('classique');
    expect(parseThemeId('arc-en-ciel')).toBe('classique');
    expect(parseThemeId('noel')).toBe('noel');
    expect(parseRandomThemes(null)).toBe(false);
    expect(parseRandomThemes('0')).toBe(false);
    expect(parseRandomThemes('1')).toBe(true);
    expect(parseRandomThemes('true')).toBe(true);
  });

  it('tire un autre thème que celui en cours', () => {
    for (const current of THEME_IDS) {
      const seen = new Set<ThemeId>();
      for (let step = 0; step < 40; step += 1) {
        const next = pickDifferentTheme(current, () => step / 40);
        expect(next).not.toBe(current);
        expect(THEME_IDS).toContain(next);
        seen.add(next);
      }
      expect(seen.size).toBe(THEME_IDS.length - 1);
      expect(pickDifferentTheme(current, () => 1)).not.toBe(current);
    }
  });

  it('ne change de thème qu’à un Tetris, et seulement si l’option est active', () => {
    const rng = () => 0;
    expect(themeAfterClear('pastel', 4, false, rng)).toBe('pastel');
    expect(themeAfterClear('pastel', 1, true, rng)).toBe('pastel');
    expect(themeAfterClear('pastel', 3, true, rng)).toBe('pastel');
    expect(themeAfterClear('pastel', 0, true, () => {
      throw new Error('le tirage ne doit pas avoir lieu');
    })).toBe('pastel');

    let current: ThemeId = 'classique';
    const first = themeAfterClear(current, 4, true, rng);
    const second = themeAfterClear(first, 4, true, rng);
    expect(first).not.toBe(current);
    expect(second).not.toBe(first);
    expect(THEME_IDS).toContain(first);
    expect(THEME_IDS).toContain(second);
  });

  it('fond deux thèmes pendant une transition courte', () => {
    expect(THEME_FADE_MS).toBeGreaterThanOrEqual(200);
    expect(THEME_FADE_MS).toBeLessThanOrEqual(450);
    expect(blendHex('#000000', '#ffffff', 0)).toBe('#000000');
    expect(blendHex('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(blendHex('#000000', '#ffffff', 0.5)).toBe('#808080');

    const mid = blendTheme(themeById('classique'), themeById('retro'), 0.5);
    expect(mid.style).toBe('pixel');
    expect(mid.colors.I).not.toBe(themeById('classique').colors.I);
    expect(mid.colors.I).not.toBe(themeById('retro').colors.I);
    expect(blendTheme(themeById('neon'), themeById('noel'), 0).colors.O).toBe(themeById('neon').colors.O);
  });
});
