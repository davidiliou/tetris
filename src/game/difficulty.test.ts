import { describe, expect, it } from 'vitest';
import { mulberry32 } from './bag';
import { emptyGrid } from './board';
import {
  DIFFICULTIES,
  MAX_SPEED_LEVEL,
  difficultyById,
  difficultyDetail,
  dropMsFor,
  parseBests,
  parseDifficulty,
  recordBest,
} from './difficulty';
import { Game } from './engine';
import { DROP_INTERVALS_MS, dropInterval } from './scoring';
import { COLS } from './types';

function clearOneLine(game: Game): void {
  game.grid = emptyGrid();
  for (let x = 0; x < COLS; x += 1) game.grid[19]![x] = x <= 3 ? null : 'J';
  game.current = { id: 'I', rotation: 0, x: 0, y: 18 };
  expect(game.hardDrop().cleared).toBe(1);
}

describe('difficultés du mode classique', () => {
  it('fixe la vitesse de départ, du niveau 1 jusqu’au maximum', () => {
    expect(DIFFICULTIES.map((item) => [item.id, item.speed])).toEqual([
      ['facile', 1],
      ['moyen', 3],
      ['difficile', 6],
      ['expert', 9],
      ['impossible', MAX_SPEED_LEVEL],
    ]);
    expect(dropMsFor('facile')).toBe(800);
    expect(dropMsFor('moyen')).toBe(dropInterval(3));
    expect(dropMsFor('difficile')).toBe(dropInterval(6));
    expect(dropMsFor('expert')).toBe(dropInterval(9));
    expect(dropMsFor('impossible')).toBe(Math.min(...DROP_INTERVALS_MS));
    expect(dropInterval(MAX_SPEED_LEVEL)).toBe(dropInterval(MAX_SPEED_LEVEL + 20));
  });

  it('garde la même vitesse après plusieurs lignes', () => {
    for (const spec of DIFFICULTIES) {
      const game = new Game(mulberry32(spec.speed));
      game.start({ speed: spec.speed, showGhost: spec.ghost });
      expect(game.speed).toBe(spec.speed);
      expect(game.dropMs).toBe(dropInterval(spec.speed));
      expect(game.level).toBe(1);

      for (let n = 0; n < 11; n += 1) clearOneLine(game);

      expect(game.lines).toBe(11);
      expect(game.level).toBe(2);
      expect(game.speed).toBe(spec.speed);
      expect(game.dropMs).toBe(dropInterval(spec.speed));
      expect(game.fixedSpeed).toBe(false);
    }
  });

  it('masque la pièce fantôme en Expert et en Impossible', () => {
    expect(difficultyById('facile').ghost).toBe(true);
    expect(difficultyById('moyen').ghost).toBe(true);
    expect(difficultyById('difficile').ghost).toBe(true);
    expect(difficultyById('expert').ghost).toBe(false);
    expect(difficultyById('impossible').ghost).toBe(false);
    expect(difficultyDetail(difficultyById('expert'))).toContain('sans pièce fantôme');
    expect(difficultyDetail(difficultyById('impossible'))).toContain('sans pièce fantôme');
    expect(difficultyDetail(difficultyById('facile'))).toBe('Vitesse 1');

    for (const spec of DIFFICULTIES) {
      const game = new Game(mulberry32(8));
      game.start({ speed: spec.speed, showGhost: spec.ghost });
      expect(game.ghost).not.toBeNull();
      expect(game.ghost!.y).toBeGreaterThan(game.current!.y);
      if (spec.ghost) expect(game.visibleGhost()).toEqual(game.ghost);
      else expect(game.visibleGhost()).toBeNull();
    }
  });

  it('retient un meilleur score distinct pour chaque difficulté', () => {
    expect(parseDifficulty(null)).toBe('facile');
    expect(parseDifficulty('expert')).toBe('expert');
    expect(parseDifficulty('rapide')).toBe('facile');

    const migrated = parseBests(null, '1500');
    expect(migrated.facile).toBe(1500);
    expect(migrated.expert).toBe(0);

    const saved = parseBests('{"facile":10,"expert":80,"impossible":"non"}', '1500');
    expect(saved).toEqual({ facile: 10, moyen: 0, difficile: 0, expert: 80, impossible: 0 });
    expect(recordBest(saved, 'moyen', 40).moyen).toBe(40);
    expect(recordBest(saved, 'expert', 20).expert).toBe(80);
    expect(saved.moyen).toBe(0);
  });
});
