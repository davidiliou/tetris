import { describe, expect, it } from 'vitest';
import { SevenBag, mulberry32 } from './bag';
import { BOMB_BLOCK_POINTS } from './bomb';
import { emptyGrid } from './board';
import { Game } from './engine';
import { cellsOf } from './pieces';
import {
  PLANE_CELL_POINTS,
  PLANE_EVERY,
  PLANE_SHOT_EVERY,
  PLANE_SPAWN_X,
  planeCells,
  planeNoseColumn,
  planesDue,
  resolvePlaneShot,
  specialsInOrder,
} from './plane';
import { SOFT_DROP_POINTS } from './scoring';
import { BOMB, COLS, PLANE, ROWS } from './types';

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

function containsPlane(game: Game): boolean {
  return game.grid.some((row) => row.includes(PLANE));
}

describe('arrivée de l’avion', () => {
  it('occupe trois cases, ignore la rotation et n’est pas dans le sac', () => {
    const flat = [
      { x: 3, y: 4 },
      { x: 4, y: 4 },
      { x: 5, y: 4 },
    ];
    expect(planeCells({ x: 3, y: 4 })).toEqual(flat);
    expect(cellsOf({ id: PLANE, rotation: 0, x: 3, y: 4 })).toEqual(flat);
    expect(cellsOf({ id: PLANE, rotation: 2, x: 3, y: 4 })).toEqual(flat);
    expect(planeNoseColumn({ x: 3 })).toBe(4);
    expect(PLANE_EVERY).toBe(15);
    expect(PLANE_SHOT_EVERY).toBe(1);

    const bag = new SevenBag(mulberry32(3));
    const pulled = Array.from({ length: 28 }, () => bag.pull());
    expect(pulled).not.toContain(PLANE);
    expect(pulled).not.toContain(BOMB);
  });

  it('s’insère dans l’aperçu toutes les 15 lignes, après la bombe si les deux tombent ensemble', () => {
    expect(planesDue(0, 14)).toBe(0);
    expect(planesDue(14, 15)).toBe(1);
    expect(planesDue(15, 29)).toBe(0);
    expect(planesDue(29, 30)).toBe(1);
    expect(planesDue(0, 30)).toBe(2);
    expect(planesDue(0, 45)).toBe(3);
    expect(specialsInOrder(1, 1)).toEqual([BOMB, PLANE]);
    expect(specialsInOrder(2, 1)).toEqual([BOMB, PLANE, BOMB]);
    expect(specialsInOrder(0, 1)).toEqual([PLANE]);

    const game = fresh();
    for (let line = 1; line <= 14; line += 1) {
      clearOne(game);
      expect(game.lines).toBe(line);
      expect(game.upcoming).not.toContain(PLANE);
      expect(game.current?.id).not.toBe(PLANE);
    }

    clearOne(game);
    expect(game.lines).toBe(15);
    expect(game.current?.id).not.toBe(PLANE);
    expect(game.upcoming[0]).toBe(PLANE);
    expect(game.upcoming.filter((id) => id === PLANE)).toHaveLength(1);

    clearOne(game);
    expect(game.lines).toBe(16);
    expect(game.current).toMatchObject({ id: PLANE, x: PLANE_SPAWN_X, y: 0, rotation: 0 });
    expect(containsPlane(game)).toBe(false);

    const both = fresh();
    both.lines = 29;
    clearOne(both);
    expect(both.lines).toBe(30);
    expect(both.upcoming[0]).toBe(BOMB);
    expect(both.upcoming[1]).toBe(PLANE);
  });
});

describe('tir de l’avion', () => {
  it('tire à chaque case et ne retire que la première case de la colonne', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 0 };
    game.grid[8]![4] = 'Z';
    game.grid[9]![4] = 'S';
    game.grid[8]![3] = 'J';
    game.grid[8]![5] = 'L';

    expect(game.tick().locked).toBe(false);
    expect(game.current?.y).toBe(1);
    expect(game.firedShots).toEqual([
      { x: 4, fromY: 1, toY: 8, hitId: 'Z', bomb: false, points: PLANE_CELL_POINTS },
    ]);
    expect(game.grid[8]![4]).toBeNull();
    expect(game.grid[9]![4]).toBe('S');
    expect(game.grid[8]![3]).toBe('J');
    expect(game.grid[8]![5]).toBe('L');
    expect(game.score).toBe(PLANE_CELL_POINTS);

    game.tick();
    expect(game.current?.y).toBe(2);
    expect(game.firedShots[0]).toMatchObject({ x: 4, fromY: 2, toY: 9, hitId: 'S', bomb: false });
    expect(game.grid[9]![4]).toBeNull();
    expect(game.grid[8]![3]).toBe('J');
    expect(game.grid[8]![5]).toBe('L');
    expect(game.score).toBe(PLANE_CELL_POINTS * 2);
  });

  it('compte la descente rapide dans la cadence, et laisse sortir un tir dans le vide', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 0 };
    game.grid[10]![4] = 'T';
    game.tick();
    game.softDrop();
    expect(game.current?.y).toBe(2);
    expect(game.firedShots).toHaveLength(1);
    expect(game.grid[10]![4]).toBeNull();
    expect(game.score).toBe(SOFT_DROP_POINTS + PLANE_CELL_POINTS);

    const miss = fresh();
    miss.current = { id: PLANE, rotation: 0, x: 3, y: 0 };
    miss.tick();
    miss.tick();
    expect(miss.firedShots[0]).toMatchObject({ x: 4, toY: ROWS, hitId: null, points: 0 });
    expect(miss.score).toBe(0);
    expect(miss.grid.every((row) => row.every((cell) => cell === null))).toBe(true);
  });

  it('fait exploser une bombe touchée en 5×5, sans gravité ni réaction en chaîne', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 0 };
    game.grid[10]![4] = BOMB;
    game.grid[10]![3] = 'J';
    game.grid[10]![5] = 'L';
    game.grid[11]![4] = 'T';
    game.grid[9]![2] = 'S';
    game.grid[12]![6] = 'O';
    game.grid[12]![4] = BOMB;
    game.grid[14]![4] = 'Z';
    game.grid[10]![8] = BOMB;
    game.grid[15]![0] = 'I';

    game.tick();

    expect(game.firedShots[0]).toMatchObject({ x: 4, toY: 10, hitId: BOMB, bomb: true });
    expect(game.grid[10]![4]).toBeNull();
    expect(game.grid[10]![3]).toBeNull();
    expect(game.grid[10]![5]).toBeNull();
    expect(game.grid[11]![4]).toBeNull();
    expect(game.grid[9]![2]).toBeNull();
    expect(game.grid[12]![6]).toBeNull();
    expect(game.grid[12]![4]).toBeNull();
    expect(game.grid[14]![4]).toBe('Z');
    expect(game.grid[10]![8]).toBe(BOMB);
    expect(game.grid[15]![0]).toBe('I');
    expect(game.score).toBe(7 * BOMB_BLOCK_POINTS);

    const edge = emptyGrid();
    edge[19]![0] = BOMB;
    edge[19]![1] = 'J';
    edge[18]![1] = 'T';
    edge[19]![3] = 'S';
    const shot = resolvePlaneShot(edge, 0, 16);
    expect(shot.bomb).toBe(true);
    expect(shot.grid[19]![0]).toBeNull();
    expect(shot.grid[19]![1]).toBeNull();
    expect(shot.grid[18]![1]).toBeNull();
    expect(shot.grid[19]![3]).toBe('S');
    expect(shot.destroyed).toHaveLength(3);
  });

  it('ne tourne pas et ne chute pas d’un bloc, mais se déplace sur les côtés', () => {
    const game = fresh();
    for (let y = 4; y < ROWS; y += 2) game.grid[y]![4] = 'J';
    game.current = { id: PLANE, rotation: 0, x: 3, y: 0 };
    expect(game.rotate()).toBe(false);
    expect(game.current).toMatchObject({ rotation: 0, x: 3, y: 0 });
    expect(game.hardDrop()).toEqual({ cleared: 0, locked: false });
    expect(game.current).toMatchObject({ x: 3, y: 0 });
    expect(game.score).toBe(0);
    expect(game.firedShots).toEqual([]);
    expect(game.grid[4]![4]).toBe('J');
    expect(game.move(1)).toBe(true);
    expect(game.current?.x).toBe(4);
    expect(game.move(-1)).toBe(true);
  });
});

describe('fin de vol', () => {
  it('explose en 1×1 sous le nez, sans toucher les ailes', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 16 };
    for (let x = 0; x < COLS; x += 1) game.grid[17]![x] = 'J';
    for (let x = 3; x <= 5; x += 1) {
      game.grid[15]![x] = 'S';
      game.grid[18]![x] = 'T';
    }
    game.grid[16]![0] = 'O';
    game.grid[16]![9] = 'L';

    const step = game.tick();
    expect(step).toEqual({ cleared: 0, locked: true, departed: true, exploded: true });
    expect(game.current).toBeNull();
    expect(game.departure).toEqual({ x: 3, y: 16 });
    expect(containsPlane(game)).toBe(false);
    expect(game.crash?.cells).toEqual([{ x: 4, y: 17 }]);
    expect(game.grid[17]![4]).toBeNull();
    expect(game.grid[17]![3]).toBe('J');
    expect(game.grid[17]![5]).toBe('J');
    for (const x of [0, 1, 2, 6, 7, 8, 9]) expect(game.grid[17]![x]).toBe('J');
    for (let x = 3; x <= 5; x += 1) {
      expect(game.grid[15]![x]).toBe('S');
      expect(game.grid[18]![x]).toBe('T');
    }
    expect(game.grid[16]![0]).toBe('O');
    expect(game.grid[16]![9]).toBe('L');
    expect(game.score).toBe(PLANE_CELL_POINTS);
    expect(game.combo).toBe(0);

    game.resumeAfterPlane();
    expect(game.departure).toBeNull();
    expect(game.current?.id).not.toBe(PLANE);
    expect(game.grid[17]![4]).toBeNull();
    expect(game.grid[17]![3]).toBe('J');
    expect(game.grid[18]![4]).toBe('T');
  });

  it('prend l’aile gauche si le nez est vide, sinon l’aile droite', () => {
    const left = fresh();
    left.current = { id: PLANE, rotation: 0, x: 3, y: 16 };
    left.grid[17]![3] = 'J';
    left.grid[17]![5] = 'L';
    expect(left.tick().exploded).toBe(true);
    expect(left.crash?.cells).toEqual([{ x: 3, y: 17 }]);
    expect(left.grid[17]![3]).toBeNull();
    expect(left.grid[17]![4]).toBeNull();
    expect(left.grid[17]![5]).toBe('L');
    expect(left.score).toBe(PLANE_CELL_POINTS);

    const right = fresh();
    right.current = { id: PLANE, rotation: 0, x: 3, y: 16 };
    right.grid[17]![5] = 'T';
    expect(right.tick().exploded).toBe(true);
    expect(right.crash?.cells).toEqual([{ x: 5, y: 17 }]);
    expect(right.grid[17]![5]).toBeNull();
    expect(right.grid[17]![3]).toBeNull();
    expect(right.grid[17]![4]).toBeNull();
    expect(right.score).toBe(PLANE_CELL_POINTS);
  });

  it('traverse une grille vide et n’y dépose rien', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: PLANE_SPAWN_X, y: 0 };
    for (let step = 0; step < 30 && game.current?.id === PLANE; step += 1) game.tick();
    expect(game.current).toBeNull();
    expect(game.departure?.y).toBe(ROWS - 1);
    expect(game.grid.every((row) => row.every((cell) => cell === null))).toBe(true);
  });

  it('se met en réserve et recompte ses descentes au retour', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 1, y: 0 };
    const next = game.upcoming[0]!;
    game.tick();
    expect(game.firedShots).toHaveLength(1);
    expect(game.holdPiece()).toBe(true);
    expect(game.hold).toBe(PLANE);
    expect(game.current?.id).toBe(next);

    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };
    game.hardDrop();
    expect(game.holdPiece()).toBe(true);
    expect(game.current).toMatchObject({ id: PLANE, x: PLANE_SPAWN_X, y: 0, rotation: 0 });
    game.tick();
    expect(game.current?.y).toBe(1);
    expect(game.firedShots).toHaveLength(1);
    expect(containsPlane(game)).toBe(false);
  });
});
