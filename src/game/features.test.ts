import { describe, expect, it } from 'vitest';
import { Sfx, cueNotes, parseMuted } from '../audio/sfx';
import { mulberry32 } from './bag';
import { BOMB_BLOCK_POINTS } from './bomb';
import { emptyGrid } from './board';
import { Game } from './engine';
import { classifyGesture } from './gesture';
import { HOURGLASS_MS, hourglassesDue } from './hourglass';
import { compactGrid, magnetsDue } from './magnet';
import { cellsOf } from './pieces';
import {
  PLANE_CELL_POINTS,
  PLANE_SOFT_INTERVAL_MS,
  explodePlaneFootprint,
  planeCrashPoints,
  planeFallProgress,
  specialsInOrder,
} from './plane';
import { formatSurvival, liftPiece, mergeRiseRecord, parseRiseRecord, pushRiseRow, riseInterval } from './rise';
import { dropInterval } from './scoring';
import { BOMB, COLS, HOURGLASS, MAGNET, PLANE } from './types';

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

describe('glissement de l’avion', () => {
  it('avance d’une fraction de case, puis d’une rangée entière', () => {
    expect(planeFallProgress(0, 0, 800, false)).toEqual({ offset: 0, rows: 0 });
    expect(planeFallProgress(0, 400, 800, false)).toEqual({ offset: 0.5, rows: 0 });
    expect(planeFallProgress(0.75, 400, 800, false)).toEqual({ offset: 0.25, rows: 1 });
    const soft = planeFallProgress(0, 90, 800, true);
    expect(soft.rows).toBe(2);
    expect(soft.offset).toBeCloseTo(90 / PLANE_SOFT_INTERVAL_MS - 2);
    expect(PLANE_SOFT_INTERVAL_MS).toBeLessThan(800);
  });

  it('refuse un déplacement latéral qui traverserait un bloc déjà sous l’aile', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 5 };
    game.planeGlide = 0.4;
    game.grid[6]![6] = 'J';
    expect(game.move(1)).toBe(false);
    expect(game.current?.x).toBe(3);
    game.grid[6]![6] = null;
    expect(game.move(1)).toBe(true);
    expect(game.current?.x).toBe(4);
  });

  it('disparaît sur le plancher vide, sans explosion', () => {
    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 19 };
    expect(game.tick()).toEqual({ cleared: 0, locked: true, departed: true });
    expect(game.crash).toBeNull();
    expect(game.grid.every((row) => row.every((cell) => cell === null))).toBe(true);
  });
});

describe('explosion 1×1 et bombe sous le nez', () => {
  it('fait exploser la bombe du nez en 5×5, sans amorcer celles des ailes', () => {
    const grid = emptyGrid();
    grid[17]![3] = BOMB;
    grid[17]![4] = BOMB;
    grid[17]![5] = 'J';
    grid[17]![2] = 'T';
    grid[17]![6] = BOMB;
    grid[17]![0] = 'I';
    grid[15]![1] = 'S';
    grid[15]![8] = 'Z';
    grid[17]![8] = 'L';
    grid[16]![3] = 'S';
    grid[18]![4] = 'O';

    const crash = explodePlaneFootprint(grid, 3, 17);
    expect(crash.cells).toEqual([{ x: 4, y: 17 }]);
    expect(crash.blasts).toEqual([{ x: 4, y: 17 }]);
    expect(crash.footprint).toEqual([]);
    expect(crash.grid[17]![4]).toBeNull();
    expect(crash.grid[17]![3]).toBeNull();
    expect(crash.grid[17]![5]).toBeNull();
    expect(crash.grid[17]![0]).toBe('I');
    expect(crash.grid[15]![1]).toBe('S');
    expect(crash.grid[15]![8]).toBe('Z');
    expect(crash.grid[17]![8]).toBe('L');
    expect(crash.grid[17]![6]).toBeNull();
    expect(crash.grid[16]![3]).toBeNull();
    expect(crash.grid[18]![4]).toBeNull();

    const game = fresh();
    game.current = { id: PLANE, rotation: 0, x: 3, y: 16 };
    game.grid = grid.map((row) => row.slice());
    const step = game.tick();
    expect(step.exploded).toBe(true);
    expect(game.grid).toEqual(crash.grid);
    expect(game.score).toBe(planeCrashPoints(crash.footprint.length, crash.blastCells, 1));
    expect(game.score).toBeGreaterThan(PLANE_CELL_POINTS);
    expect(crash.blastCells).toBeGreaterThan(0);
  });
});

describe('file des pièces spéciales', () => {
  it('aligne bombe, sablier, avion et aimant sans écraser l’ordre déjà testé', () => {
    expect(specialsInOrder(1, 1)).toEqual([BOMB, PLANE]);
    expect(specialsInOrder(2, 1)).toEqual([BOMB, PLANE, BOMB]);
    expect(specialsInOrder(0, 1)).toEqual([PLANE]);
    expect(specialsInOrder(1, 1, 1, 1)).toEqual([BOMB, HOURGLASS, PLANE, MAGNET]);
    expect(hourglassesDue(11, 12)).toBe(1);
    expect(magnetsDue(17, 18)).toBe(1);

    const game = fresh();
    game.lines = 179;
    clearOne(game);
    expect(game.lines).toBe(180);
    expect(game.upcoming.slice(0, 4)).toEqual([BOMB, HOURGLASS, PLANE, MAGNET]);
  });
});

describe('sablier', () => {
  it('double l’intervalle pendant 10 s et repart d’un plein délai', () => {
    const game = fresh();
    game.start({ speed: 6, fixedSpeed: true });
    const base = dropInterval(6);
    expect(game.dropMs).toBe(base);
    game.current = { id: HOURGLASS, rotation: 0, x: 4, y: 18 };
    const step = game.hardDrop();
    expect(step.hourglass).toBe(true);
    expect(step.cleared).toBe(0);
    expect(game.slowMs).toBe(HOURGLASS_MS);
    expect(game.dropMs).toBe(base * 2);
    expect(game.speed).toBe(6);
    game.tickSlow(2500);
    expect(game.slowMs).toBe(7500);
    game.status = 'paused';
    game.tickSlow(1000);
    expect(game.slowMs).toBe(7500);
    game.status = 'running';
    game.current = { id: HOURGLASS, rotation: 0, x: 4, y: 18 };
    game.hardDrop();
    expect(game.slowMs).toBe(HOURGLASS_MS);
    game.tickSlow(HOURGLASS_MS);
    expect(game.slowMs).toBe(0);
    expect(game.dropMs).toBe(base);
    expect(cellsOf({ id: HOURGLASS, rotation: 2, x: 4, y: 1 })).toEqual([{ x: 4, y: 1 }]);
  });
});

describe('aimant', () => {
  it('tasse les colonnes vers le bas puis efface la ligne formée', () => {
    const grid = emptyGrid();
    grid[19]![0] = 'J';
    grid[17]![0] = 'T';
    const packed = compactGrid(grid);
    expect(packed.grid[19]![0]).toBe('J');
    expect(packed.grid[18]![0]).toBe('T');
    expect(packed.grid[17]![0]).toBeNull();
    expect(packed.shifts).toEqual([{ x: 0, from: 17, to: 18 }]);

    const game = fresh();
    for (let x = 0; x < COLS; x += 1) {
      if (x !== 4) game.grid[10]![x] = 'J';
    }
    game.current = { id: MAGNET, rotation: 0, x: 4, y: 19 };
    const step = game.tick();
    expect(step.magnet).toBe(true);
    expect(step.cleared).toBe(1);
    expect(game.combo).toBe(1);
    expect(game.score).toBe(100);
    expect(game.grid.every((row) => row.every((cell) => cell === null))).toBe(true);
    expect(game.magnetPull?.shifts.length).toBeGreaterThan(0);
  });
});

describe('combo', () => {
  it('multiplie seulement les points de ligne, puis retombe à zéro', () => {
    const game = fresh();
    clearOne(game);
    expect(game.combo).toBe(1);
    expect(game.score).toBe(100);
    clearOne(game);
    expect(game.combo).toBe(2);
    expect(game.score).toBe(300);
    game.grid = emptyGrid();
    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };
    expect(game.hardDrop()).toEqual({ cleared: 0, locked: true });
    expect(game.combo).toBe(0);
    expect(game.score).toBe(300);
    clearOne(game);
    expect(game.combo).toBe(1);
    expect(game.score).toBe(400);
  });
});

describe('montée', () => {
  it('espace les rangées, pousse un trou et termine si le haut déborde', () => {
    expect(riseInterval(0)).toBe(7000);
    expect(riseInterval(14999)).toBe(7000);
    expect(riseInterval(15000)).toBe(6550);
    expect(riseInterval(1_000_000)).toBe(1600);
    expect(formatSurvival(0)).toBe('00:00');
    expect(formatSurvival(65_000)).toBe('01:05');
    expect(mergeRiseRecord({ timeMs: 1000, score: 50 }, 400, 80)).toEqual({ timeMs: 1000, score: 80 });
    expect(parseRiseRecord('{"timeMs":2500,"score":12}')).toEqual({ timeMs: 2500, score: 12 });
    expect(parseRiseRecord('non')).toEqual({ timeMs: 0, score: 0 });

    const game = new Game(() => 0.55);
    game.start();
    game.grid = emptyGrid();
    game.current = { id: 'O', rotation: 0, x: 4, y: 0 };
    expect(game.pushRise()).toBe(false);
    expect(game.grid[19]![5]).toBeNull();
    expect(game.grid[19]!.filter((cell) => cell !== null)).toHaveLength(9);
    expect(game.status).toBe('running');

    game.grid[0]![0] = 'J';
    expect(game.pushRise()).toBe(true);
    expect(game.status).toBe('over');
  });

  it('remonte la pièce qui serait ensevelie', () => {
    const game = fresh();
    game.grid = emptyGrid();
    for (let x = 0; x < COLS; x += 1) game.grid[19]![x] = 'J';
    const piece = { id: 'O' as const, rotation: 0 as const, x: 3, y: 18 };
    const pushed = pushRiseRow(game.grid, 2, () => 'S');
    const lifted = liftPiece(pushed.grid, piece);
    expect(lifted).not.toBeNull();
    expect(lifted!.y).toBeLessThan(18);
    expect(game.grid[19]!.every((cell) => cell === 'J')).toBe(true);
  });
});

describe('gestes et sons', () => {
  it('distingue un tap, un balayage et une chute rapide', () => {
    expect(classifyGesture(0, 0, 100)).toBe('rotate');
    expect(classifyGesture(8, -4, 80)).toBe('rotate');
    expect(classifyGesture(-40, 6, 120)).toBe('left');
    expect(classifyGesture(40, 6, 120)).toBe('right');
    expect(classifyGesture(4, 50, 220)).toBe('soft');
    expect(classifyGesture(4, 80, 40)).toBe('hard');
    expect(classifyGesture(4, -40, 80)).toBeNull();
  });

  it('monte la hauteur des lignes et reste silencieux sans AudioContext', () => {
    expect(parseMuted(null)).toBe(false);
    expect(parseMuted('0')).toBe(false);
    expect(parseMuted('1')).toBe(true);
    expect(cueNotes('clear2')[0]).toBeGreaterThan(cueNotes('clear1')[0]!);
    expect(cueNotes('clear3')[0]).toBeGreaterThan(cueNotes('clear2')[0]!);
    expect(cueNotes('tetris')[0]).not.toBe(cueNotes('clear3')[0]);
    const sfx = new Sfx(false);
    sfx.unlock();
    sfx.play('rotate');
    sfx.setMuted(true);
    expect(sfx.muted).toBe(true);
    sfx.play('bomb');
  });
});

describe('points de bombe hors combo', () => {
  it('laisse le bonus de bombe en dehors du multiplicateur', () => {
    const game = fresh();
    const arm = () => {
      game.grid = emptyGrid();
      for (let x = 0; x < COLS; x += 1) game.grid[19]![x] = x === 5 ? BOMB : 'J';
      game.grid[18]![5] = 'S';
      game.grid[17]![5] = 'T';
      game.current = { id: 'I' as const, rotation: 0 as const, x: 0, y: 18 };
    };
    arm();
    game.hardDrop();
    const bombPoints = 2 * BOMB_BLOCK_POINTS;
    expect(game.combo).toBe(1);
    expect(game.score).toBe(100 + bombPoints);
    arm();
    game.hardDrop();
    expect(game.combo).toBe(2);
    expect(game.score).toBe(100 + bombPoints + 200 + bombPoints);
  });
});
