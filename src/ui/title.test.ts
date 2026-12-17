import { describe, expect, it } from 'vitest';
import { COLORS } from '../game/pieces';
import { TITLE_COLORS, navigate, titleBlocks, type Place } from './title';

describe('navigation du titre', () => {
  it('passe du titre au choix du mode, puis à la partie, et Accueil revient au choix', () => {
    let place: Place = 'title';
    place = navigate(place, 'play');
    expect(place).toBe('menu');

    place = navigate(place, 'start');
    expect(place).toBe('game');

    place = navigate(place, 'home');
    expect(place).toBe('menu');

    place = navigate(place, 'back');
    expect(place).toBe('title');

    expect(navigate('game', 'home')).toBe('menu');
    expect(navigate('game', 'back')).toBe('game');
    expect(navigate('title', 'start')).toBe('title');
    expect(navigate('title', 'home')).toBe('title');
    expect(navigate('menu', 'play')).toBe('menu');
  });

  it('dessine TETRIS avec les sept couleurs classiques', () => {
    const blocks = titleBlocks();
    expect(new Set(blocks.map((block) => block.char))).toEqual(new Set(['T', 'E', 'R', 'I', 'S']));
    expect(blocks.filter((block) => block.char === 'T').length).toBeGreaterThan(10);
    expect(new Set(blocks.map((block) => block.color))).toEqual(new Set(TITLE_COLORS));
    expect(new Set(TITLE_COLORS)).toEqual(new Set(Object.values(COLORS)));
    expect(TITLE_COLORS).toHaveLength(7);
  });
});