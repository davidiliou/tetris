import { describe, expect, it } from 'vitest';
import { SevenBag, mulberry32 } from './bag';
import {
  BOMB_BLOCK_POINTS,
  BOMB_EVERY,
  BOMB_SPAWN_X,
  bombsDue,
  explosionFlash,
  explosionShake,
  explosionSparks,
  resolveClear,
} from './bomb';
import { emptyGrid } from './board';
import { Game } from './engine';
import { lineClearDuration, lineClearPose } from './lineClear';
import { cellsOf } from './pieces';
import { BOMB, COLS } from './types';

function fresh(): Game {
  const game = new Game(mulberry32(7));
  game.start();
  return game;
}

function clearOne(game: Game): void {
  game.grid = emptyGrid();
  for (let x = 4; x < COLS; x += 1) game.grid[19]![x] = 'J';
  game.current = { id: 'I', rotation: 0, x: 0, y: 18 };
  expect(game.hardDrop().cleared).toBe(1);
}

function keys(cells: readonly { x: number; y: number }[]): string[] {
  return cells.map((cell) => `${cell.x},${cell.y}`).sort();
}

describe('arrivée de la bombe', () => {
  it('occupe une seule case et n’est pas dans le sac', () => {
    expect(cellsOf({ id: BOMB, rotation: 0, x: 4, y: 3 })).toEqual([{ x: 4, y: 3 }]);
    expect(cellsOf({ id: BOMB, rotation: 2, x: 1, y: 1 })).toEqual([{ x: 1, y: 1 }]);
    const bag = new SevenBag(mulberry32(3));
    const pulled = Array.from({ length: 28 }, () => bag.pull());
    expect(pulled).not.toContain(BOMB);
  });

  it('s’insère dans l’aperçu toutes les 25 lignes, pas avant', () => {
    expect(bombsDue(0, 24)).toBe(0);
    expect(bombsDue(24, 25)).toBe(1);
    expect(bombsDue(23, 27)).toBe(1);
    expect(bombsDue(25, 49)).toBe(0);
    expect(bombsDue(49, 50)).toBe(1);
    expect(bombsDue(48, 52)).toBe(1);
    expect(bombsDue(0, 50)).toBe(2);

    const game = fresh();
    for (let line = 1; line <= 24; line += 1) {
      clearOne(game);
      expect(game.lines).toBe(line);
      expect(game.upcoming).not.toContain(BOMB);
      expect(game.current?.id).not.toBe(BOMB);
    }

    clearOne(game);
    expect(game.lines).toBe(25);
    expect(game.current?.id).not.toBe(BOMB);
    expect(game.upcoming[0]).toBe(BOMB);
    expect(game.upcoming.filter((id) => id === BOMB)).toHaveLength(1);

    clearOne(game);
    expect(game.lines).toBe(26);
    expect(game.current).toMatchObject({ id: BOMB, x: BOMB_SPAWN_X, y: 0 });
    expect(game.upcoming).not.toContain(BOMB);

    for (let line = 27; line <= 49; line += 1) {
      clearOne(game);
      expect(game.lines).toBe(line);
      expect(game.upcoming[0]).not.toBe(BOMB);
    }

    clearOne(game);
    expect(game.lines).toBe(50);
    expect(game.current?.id).not.toBe(BOMB);
    expect(game.upcoming[0]).toBe(BOMB);
    expect(game.upcoming.filter((id) => id === BOMB)).toHaveLength(1);
  });

  it('compte le cumul de la partie de défi, et repart à zéro au défi suivant', () => {
    const game = fresh();
    game.start({ level: 3, fixedSpeed: true });
    game.lines = 24;
    clearOne(game);
    expect(game.lines).toBe(25);
    expect(game.fixedSpeed).toBe(true);
    expect(game.level).toBe(3);
    expect(game.upcoming[0]).toBe(BOMB);

    game.start({ level: 3, fixedSpeed: true });
    expect(game.lines).toBe(0);
    expect(game.upcoming).not.toContain(BOMB);
    expect(game.hold).toBeNull();
  });

  it('se met en réserve, puis revient au centre', () => {
    const game = fresh();
    game.current = { id: BOMB, rotation: 0, x: 6, y: 4 };
    const next = game.upcoming[0]!;
    expect(game.holdPiece()).toBe(true);
    expect(game.hold).toBe(BOMB);
    expect(game.current?.id).toBe(next);
    expect(game.holdPiece()).toBe(false);

    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };
    game.hardDrop();
    expect(game.holdPiece()).toBe(true);
    expect(game.current).toMatchObject({ id: BOMB, x: BOMB_SPAWN_X, y: 0, rotation: 0 });
  });
});

describe('explosion', () => {
  it('ne fait rien tant que la ligne de la bombe n’est pas pleine', () => {
    const game = fresh();
    game.grid[18]![5] = BOMB;
    game.grid[18]![4] = 'J';
    game.grid[18]![6] = 'J';
    game.grid[17]![5] = 'S';
    game.grid[19]![5] = 'S';
    game.current = { id: 'O', rotation: 0, x: 0, y: 18 };
    expect(game.hardDrop()).toEqual({ cleared: 0, locked: true });
    expect(game.grid[18]![5]).toBe(BOMB);
    expect(game.grid[18]![4]).toBe('J');
    expect(game.grid[18]![6]).toBe('J');
    expect(game.grid[17]![5]).toBe('S');
    expect(game.grid[19]![5]).toBe('S');
    expect(game.clearSnapshot).toBeNull();
    expect(game.score).toBe(0);
    expect(game.lines).toBe(0);
  });

  it('explose en 5×5 au centre, puis tasse seulement les colonnes touchées', () => {
    const game = fresh();
    for (let x = 0; x < COLS; x += 1) game.grid[19]![x] = x === 5 ? BOMB : 'J';
    for (const y of [17, 18]) {
      for (let x = 3; x <= 7; x += 1) game.grid[y]![x] = 'S';
    }
    game.grid[16]![5] = 'O';
    game.grid[15]![0] = 'Z';
    game.grid[18]![8] = 'T';
    game.current = { id: 'O', rotation: 0, x: 0, y: 17 };

    expect(game.softDrop()).toEqual({ cleared: 1, locked: true });
    expect(game.lines).toBe(1);
    expect(game.score).toBe(100 + 10 * BOMB_BLOCK_POINTS);
    expect(game.clearSnapshot?.blasts).toEqual([{ x: 5, y: 19 }]);
    expect(game.clearSnapshot?.rows).toEqual([19]);
    expect(keys(game.clearSnapshot?.destroyed ?? [])).toEqual(
      keys([
        { x: 3, y: 17 },
        { x: 4, y: 17 },
        { x: 5, y: 17 },
        { x: 6, y: 17 },
        { x: 7, y: 17 },
        { x: 3, y: 18 },
        { x: 4, y: 18 },
        { x: 5, y: 18 },
        { x: 6, y: 18 },
        { x: 7, y: 18 },
      ]),
    );

    expect(game.grid.some((row) => row.includes('S'))).toBe(false);
    expect(game.grid[19]![5]).toBe('O');
    expect(game.grid[16]![5]).toBeNull();
    expect(game.grid[16]![0]).toBe('Z');
    expect(game.grid[19]![0]).toBeNull();
    expect(game.grid[15]![0]).toBeNull();
    expect(game.grid[19]![8]).toBe('T');
    expect(game.grid[18]![1]).toBe('O');
    expect(game.grid[19]![1]).toBe('O');
    expect(game.clearSnapshot?.shifts).toEqual(
      expect.arrayContaining([
        { x: 5, from: 16, to: 19 },
        { x: 0, from: 15, to: 16 },
        { x: 8, from: 18, to: 19 },
      ]),
    );
  });

  it('coupe le carré 5×5 au bord gauche et en haut', () => {
    const bottom = emptyGrid();
    for (let x = 0; x < COLS; x += 1) bottom[19]![x] = x === 0 ? BOMB : 'J';
    for (const y of [17, 18]) {
      for (let x = 0; x <= 2; x += 1) bottom[y]![x] = 'S';
    }
    bottom[16]![0] = 'T';
    bottom[18]![3] = 'L';

    const resolved = resolveClear(bottom);
    expect(resolved.blasts).toEqual([{ x: 0, y: 19 }]);
    expect(resolved.destroyed.every((cell) => cell.x >= 0 && cell.y >= 0)).toBe(true);
    expect(keys(resolved.destroyed)).toEqual(
      keys([
        { x: 0, y: 17 },
        { x: 1, y: 17 },
        { x: 2, y: 17 },
        { x: 0, y: 18 },
        { x: 1, y: 18 },
        { x: 2, y: 18 },
      ]),
    );
    expect(resolved.grid[19]![0]).toBe('T');
    expect(resolved.grid[16]![0]).toBeNull();
    expect(resolved.grid[19]![3]).toBe('L');
    expect(resolved.grid[17]![2]).toBeNull();
    expect(resolved.grid[18]![1]).toBeNull();

    const top = emptyGrid();
    for (let x = 0; x < COLS; x += 1) top[0]![x] = x === 9 ? BOMB : 'J';
    for (const y of [1, 2]) {
      for (let x = 7; x <= 9; x += 1) top[y]![x] = 'S';
    }
    top[3]![9] = 'O';
    top[1]![6] = 'T';

    const high = resolveClear(top);
    expect(high.blasts).toEqual([{ x: 9, y: 0 }]);
    expect(high.destroyed.every((cell) => cell.x < COLS && cell.y >= 0)).toBe(true);
    expect(high.destroyed).toHaveLength(6);
    expect(high.grid[19]![9]).toBe('O');
    expect(high.grid[1]![6]).toBe('T');
    expect(high.grid[1]![9]).toBeNull();
    expect(high.grid[2]![8]).toBeNull();
  });

  it('explose aussi quand la bombe elle-même complète la ligne', () => {
    const game = fresh();
    for (let x = 0; x < COLS; x += 1) game.grid[19]![x] = x === 4 ? null : 'J';
    game.grid[18]![4] = 'S';
    game.grid[18]![2] = 'T';
    game.grid[18]![7] = 'L';
    game.grid[16]![4] = 'O';
    game.current = { id: BOMB, rotation: 0, x: 4, y: 19 };

    expect(game.softDrop()).toEqual({ cleared: 1, locked: true });
    expect(game.clearSnapshot?.blasts).toEqual([{ x: 4, y: 19 }]);
    expect(keys(game.clearSnapshot?.destroyed ?? [])).toEqual(
      keys([
        { x: 4, y: 18 },
        { x: 2, y: 18 },
      ]),
    );
    expect(game.score).toBe(100 + 2 * BOMB_BLOCK_POINTS);
    expect(game.grid[19]![4]).toBe('O');
    expect(game.grid[19]![7]).toBe('L');
    expect(game.grid[18]![4]).toBeNull();
    expect(game.grid[18]![2]).toBeNull();
    expect(game.lines).toBe(1);
    expect(BOMB_EVERY).toBe(25);
  });

  it('laisse une ligne complétée par la chute pour le verrouillage suivant', () => {
    const grid = emptyGrid();
    for (let x = 0; x < COLS; x += 1) grid[16]![x] = x === 5 ? BOMB : 'J';
    for (let x = 0; x < COLS; x += 1) grid[19]![x] = x === 5 ? null : 'S';
    grid[17]![5] = 'J';
    grid[13]![5] = 'O';

    const resolved = resolveClear(grid);
    expect(resolved.cleared).toBe(1);
    expect(resolved.blasts).toEqual([{ x: 5, y: 16 }]);
    expect(resolved.grid[19]!.every((cell) => cell !== null)).toBe(true);
    expect(resolved.grid[19]![5]).toBe('O');
  });
});

describe('animation de l’explosion', () => {
  it('garde le flash des lignes et prolonge la chute', () => {
    const plain = lineClearDuration();
    const blast = lineClearDuration(false, true);
    expect(plain.effect).toBeGreaterThanOrEqual(300);
    expect(plain.effect).toBeLessThanOrEqual(400);
    expect(blast.effect).toBe(plain.effect);
    expect(blast.total).toBeGreaterThan(plain.total);
    expect(lineClearPose(20, 1, false, true).phase).toBe('flash');
    expect(lineClearPose(plain.total, 1).phase).toBe('done');
    expect(lineClearPose(plain.total, 1, false, true).phase).toBe('fall');
    expect(lineClearPose(blast.total, 1, false, true).phase).toBe('done');
    expect(lineClearDuration(true, true)).toEqual({ effect: 120, total: 120 });
  });

  it('secoue la grille et lance des étincelles, sauf en mouvement réduit', () => {
    expect(explosionShake(0)).toEqual({ x: 0, y: 0 });
    const shake = explosionShake(250);
    expect(Math.abs(shake.x) + Math.abs(shake.y)).toBeGreaterThan(0);
    expect(explosionShake(250, true)).toEqual({ x: 0, y: 0 });

    expect(explosionSparks(0)).toEqual([]);
    const sparks = explosionSparks(280);
    expect(sparks.length).toBeGreaterThan(8);
    expect(sparks.some((spark) => spark.alpha > 0.4 && Math.hypot(spark.dx, spark.dy) > 0.4)).toBe(true);
    expect(explosionSparks(280, true)).toEqual([]);
    expect(explosionFlash(200)).toBeGreaterThan(0);
    expect(explosionFlash(0)).toBe(0);
  });
});
