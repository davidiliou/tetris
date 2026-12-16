import { describe, expect, it } from 'vitest';
import { SevenBag, mulberry32 } from './bag';
import { clearLines, collides, emptyGrid, ghostOf, tryRotate } from './board';
import { Game } from './engine';
import { clearCellVisibility, lineClearDuration, lineClearPose } from './lineClear';
import { shapeMask } from './pieces';
import { DROP_INTERVALS_MS, dropInterval, levelFromLines, pointsForLines } from './scoring';
import { COLS, ROWS, PIECE_IDS, type Piece, type PieceId, type Rotation } from './types';

const MASKS: Record<PieceId, readonly string[]> = {
  I: ['....\n####\n....\n....', '..#.\n..#.\n..#.\n..#.', '....\n....\n####\n....', '.#..\n.#..\n.#..\n.#..'],
  O: ['.##.\n.##.\n....\n....', '.##.\n.##.\n....\n....', '.##.\n.##.\n....\n....', '.##.\n.##.\n....\n....'],
  T: ['.#..\n###.\n....\n....', '.#..\n.##.\n.#..\n....', '....\n###.\n.#..\n....', '.#..\n##..\n.#..\n....'],
  S: ['.##.\n##..\n....\n....', '.#..\n.##.\n..#.\n....', '....\n.##.\n##..\n....', '#...\n##..\n.#..\n....'],
  Z: ['##..\n.##.\n....\n....', '..#.\n.##.\n.#..\n....', '....\n##..\n.##.\n....', '.#..\n##..\n#...\n....'],
  J: ['#...\n###.\n....\n....', '.##.\n.#..\n.#..\n....', '....\n###.\n..#.\n....', '.#..\n.#..\n##..\n....'],
  L: ['..#.\n###.\n....\n....', '.#..\n.#..\n.##.\n....', '....\n###.\n#...\n....', '##..\n.#..\n.#..\n....'],
};

function started(seed = 1): Game {
  const game = new Game(mulberry32(seed));
  game.start();
  return game;
}

function fillRow(game: Game, y: number, holes: number[]): void {
  for (let x = 0; x < COLS; x += 1) {
    game.grid[y]![x] = holes.includes(x) ? null : 'J';
  }
}

describe('pièces', () => {
  it('dessine les sept pièces et leurs quatre rotations', () => {
    for (const id of PIECE_IDS) {
      for (let rotation = 0; rotation < 4; rotation += 1) {
        const mask = shapeMask(id, rotation as Rotation);
        expect(mask).toBe(MASKS[id][rotation]);
        expect(mask.split('').filter((char) => char === '#')).toHaveLength(4);
      }
    }
  });

  it('revient à la position de départ après quatre rotations au centre', () => {
    const grid = emptyGrid();
    for (const id of PIECE_IDS) {
      let piece: Piece = { id, rotation: 0, x: 3, y: 5 };
      const start = { ...piece };
      for (let step = 0; step < 4; step += 1) {
        const next = tryRotate(grid, piece);
        expect(next).not.toBeNull();
        piece = next!;
      }
      expect(piece).toEqual(start);
    }
  });
});

describe('générateur 7-bag', () => {
  it('donne chaque pièce une fois par sac, sur plusieurs sacs', () => {
    const bag = new SevenBag(mulberry32(42));
    const orders = new Set<string>();
    for (let sack = 0; sack < 8; sack += 1) {
      const group = Array.from({ length: 7 }, () => bag.pull());
      expect([...group].sort()).toEqual([...PIECE_IDS].sort());
      orders.add(group.join(''));
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('aligne la file de la partie sur le générateur', () => {
    const seed = 99;
    const reference = new SevenBag(mulberry32(seed));
    const game = new Game(mulberry32(seed));
    const preview = game.upcoming.slice();
    game.start();
    expect(game.current?.id).toBe(reference.pull());
    expect(game.current?.id).toBe(preview[0]);
    expect(game.upcoming.slice(0, 4)).toEqual(preview.slice(1));
    expect(game.upcoming).toEqual(reference.peek(5));
  });
});

describe('collisions', () => {
  it('refuse les bords gauche, droit et le fond', () => {
    const grid = emptyGrid();
    expect(collides(grid, { id: 'I', rotation: 0, x: -1, y: 0 })).toBe(true);
    expect(collides(grid, { id: 'O', rotation: 0, x: 8, y: 0 })).toBe(true);
    expect(collides(grid, { id: 'I', rotation: 1, x: 3, y: 18 })).toBe(true);
    expect(collides(grid, { id: 'O', rotation: 0, x: 3, y: 0 })).toBe(false);
    expect(collides(grid, { id: 'I', rotation: 1, x: 3, y: -2 })).toBe(false);
  });

  it('refuse une case déjà occupée', () => {
    const grid = emptyGrid();
    grid[5]![5] = 'T';
    expect(collides(grid, { id: 'O', rotation: 0, x: 3, y: 5 })).toBe(true);
    expect(collides(grid, { id: 'O', rotation: 0, x: 2, y: 5 })).toBe(false);
  });

  it('bloque le déplacement contre un mur ou une pile', () => {
    const game = started();
    game.current = { id: 'I', rotation: 0, x: 0, y: 5 };
    expect(game.move(-1)).toBe(false);
    expect(game.current?.x).toBe(0);
    expect(game.move(1)).toBe(true);
    expect(game.current?.x).toBe(1);

    game.grid[6]![4] = 'J';
    game.current = { id: 'O', rotation: 0, x: 1, y: 5 };
    expect(game.move(1)).toBe(false);
    expect(game.current?.x).toBe(1);
  });
});

describe('rotation et wall kicks', () => {
  it('tourne le T au centre sans le décaler', () => {
    const rotated = tryRotate(emptyGrid(), { id: 'T', rotation: 0, x: 3, y: 5 });
    expect(rotated).toEqual({ id: 'T', rotation: 1, x: 3, y: 5 });
  });

  it('décale le I vertical collé au mur gauche', () => {
    const piece: Piece = { id: 'I', rotation: 1, x: -2, y: 4 };
    expect(collides(emptyGrid(), piece)).toBe(false);
    expect(tryRotate(emptyGrid(), piece)).toEqual({ id: 'I', rotation: 2, x: 0, y: 4 });
  });

  it('décale le I vertical collé au mur droit', () => {
    const piece: Piece = { id: 'I', rotation: 1, x: 7, y: 4 };
    expect(collides(emptyGrid(), piece)).toBe(false);
    expect(tryRotate(emptyGrid(), piece)).toEqual({ id: 'I', rotation: 2, x: 6, y: 4 });
  });

  it('ne tourne pas quand chaque kick est bloqué', () => {
    const grid = emptyGrid();
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) grid[y]![x] = 'J';
    }
    const piece: Piece = { id: 'T', rotation: 0, x: 3, y: 0 };
    expect(tryRotate(grid, piece)).toBeNull();

    const game = started();
    game.grid = grid;
    game.current = piece;
    expect(game.rotate()).toBe(false);
    expect(game.current).toEqual(piece);
  });

  it('applique le wall kick via la partie', () => {
    const game = started();
    game.current = { id: 'I', rotation: 1, x: -2, y: 4 };
    expect(game.rotate()).toBe(true);
    expect(game.current).toMatchObject({ rotation: 2, x: 0, y: 4 });
  });
});

describe('effacement des lignes', () => {
  it('fait tomber les blocs du nombre de lignes pleines en dessous', () => {
    const grid = emptyGrid();
    grid[16]![1] = 'T';
    for (let x = 0; x < COLS; x += 1) grid[17]![x] = 'J';
    grid[18]![0] = 'S';
    for (let x = 0; x < COLS; x += 1) grid[19]![x] = 'L';

    const result = clearLines(grid);
    expect(result.cleared).toBe(2);
    expect(result.rows).toEqual([17, 19]);
    expect(result.grid).toHaveLength(ROWS);
    expect(result.grid[18]![1]).toBe('T');
    expect(result.grid[19]![0]).toBe('S');
    expect(result.grid[19]![1]).toBeNull();
    expect(result.grid[0]!.every((cell) => cell === null)).toBe(true);
  });

  it('ignore une ligne incomplète', () => {
    const grid = emptyGrid();
    for (let x = 0; x < COLS - 1; x += 1) grid[19]![x] = 'O';
    const result = clearLines(grid);
    expect(result.cleared).toBe(0);
    expect(result.rows).toEqual([]);
  });
});

describe('animation des lignes', () => {
  it('fait clignoter puis balayer pendant 300 à 400 ms avant la chute', () => {
    const duration = lineClearDuration();
    expect(duration.effect).toBeGreaterThanOrEqual(300);
    expect(duration.effect).toBeLessThanOrEqual(400);
    expect(duration.total).toBeGreaterThan(duration.effect);

    const start = lineClearPose(0, 1);
    expect(start).toMatchObject({ phase: 'flash', sweep: 0, fall: 0, tetris: false });
    expect(start.flash).toBeGreaterThan(0.9);

    const sweep = lineClearPose(250, 1);
    expect(sweep.phase).toBe('sweep');
    expect(sweep.sweep).toBeGreaterThan(0.2);
    expect(sweep.sweep).toBeLessThan(0.9);
    expect(sweep.fall).toBe(0);
    expect(clearCellVisibility(0, COLS, sweep)).toBeLessThan(clearCellVisibility(9, COLS, sweep));

    const fall = lineClearPose(duration.effect, 3);
    expect(fall.phase).toBe('fall');
    expect(fall.fall).toBe(0);
    expect(clearCellVisibility(4, COLS, fall)).toBe(0);
    expect(lineClearPose(duration.total - 1, 1).phase).toBe('fall');
    expect(lineClearPose(duration.total, 1)).toMatchObject({ phase: 'done', fall: 1 });
  });

  it('garde un Tetris plus blanc et l’efface depuis le centre', () => {
    const single = lineClearPose(35, 1);
    const tetris = lineClearPose(35, 4);
    expect(single.tetris).toBe(false);
    expect(tetris.tetris).toBe(true);
    expect(tetris.phase).toBe('flash');
    expect(tetris.flash).toBeGreaterThan(single.flash);

    const sweep = lineClearPose(250, 4);
    expect(sweep.phase).toBe('sweep');
    expect(clearCellVisibility(0, COLS, sweep)).toBeGreaterThan(clearCellVisibility(4, COLS, sweep));
    expect(clearCellVisibility(5, COLS, sweep)).toBeLessThan(clearCellVisibility(9, COLS, sweep));
  });

  it('réduit l’animation à un flash bref', () => {
    expect(lineClearDuration(true)).toEqual({ effect: 120, total: 120 });
    expect(lineClearPose(0, 4, true)).toMatchObject({ phase: 'flash', flash: 1, tetris: true });
    expect(lineClearPose(120, 2, true).phase).toBe('done');
  });

  it('conserve la grille pleine le temps que les lignes disparaissent', () => {
    const game = started();
    game.grid = emptyGrid();
    for (const y of [16, 17, 18, 19]) fillRow(game, y, [5]);
    game.grid[15]![2] = 'S';
    game.current = { id: 'I', rotation: 1, x: 3, y: 0 };

    const step = game.hardDrop();
    expect(step).toEqual({ cleared: 4, locked: true });
    expect(game.score).toBe(16 * 2 + 800);
    expect(game.clearSnapshot?.rows).toEqual([16, 17, 18, 19]);
    expect(game.clearSnapshot?.grid[19]?.every((cell) => cell !== null)).toBe(true);
    expect(game.clearSnapshot?.grid[15]?.[2]).toBe('S');
    expect(game.grid[19]![2]).toBe('S');
    expect(game.grid[18]!.every((cell) => cell === null)).toBe(true);
    expect(game.current?.y).toBe(0);
  });
});

describe('score, niveau et vitesse', () => {
  it('attribue 100, 300, 500 et 800 points multipliés par le niveau', () => {
    expect(pointsForLines(1, 1)).toBe(100);
    expect(pointsForLines(2, 1)).toBe(300);
    expect(pointsForLines(3, 1)).toBe(500);
    expect(pointsForLines(4, 1)).toBe(800);
    expect(pointsForLines(4, 3)).toBe(2400);
    expect(pointsForLines(0, 5)).toBe(0);
    expect(pointsForLines(5, 2)).toBe(0);
  });

  it('monte d’un niveau toutes les dix lignes', () => {
    expect(levelFromLines(0)).toBe(1);
    expect(levelFromLines(9)).toBe(1);
    expect(levelFromLines(10)).toBe(2);
    expect(levelFromLines(19)).toBe(2);
    expect(levelFromLines(20)).toBe(3);
  });

  it('accélère la chute à chaque niveau, puis plafonne', () => {
    for (let level = 1; level < DROP_INTERVALS_MS.length; level += 1) {
      expect(dropInterval(level + 1)).toBeLessThan(dropInterval(level));
    }
    expect(dropInterval(1)).toBe(800);
    expect(dropInterval(10)).toBe(100);
    expect(dropInterval(14)).toBe(50);
    expect(dropInterval(30)).toBe(50);
    expect(dropInterval(0)).toBe(800);
  });

  it('compte la descente rapide et la gravité séparément', () => {
    const game = started();
    game.current = { id: 'T', rotation: 0, x: 3, y: 0 };
    expect(game.tick()).toEqual({ cleared: 0, locked: false });
    expect(game.current?.y).toBe(1);
    expect(game.score).toBe(0);

    expect(game.softDrop()).toEqual({ cleared: 0, locked: false });
    expect(game.softDrop()).toEqual({ cleared: 0, locked: false });
    expect(game.current?.y).toBe(3);
    expect(game.score).toBe(2);
  });

  it('donne 2 points par case de chute instantanée', () => {
    const game = started();
    game.current = { id: 'O', rotation: 0, x: 3, y: 0 };
    const step = game.hardDrop();
    expect(step).toEqual({ cleared: 0, locked: true });
    expect(game.score).toBe(36);
    expect(game.grid[18]![4]).toBe('O');
    expect(game.grid[19]![4]).toBe('O');
    expect(game.grid[19]![5]).toBe('O');
    expect(game.current?.y).toBe(0);
  });

  it('verrouille sans point si la pièce est déjà en bas', () => {
    const game = started();
    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };
    expect(game.softDrop()).toEqual({ cleared: 0, locked: true });
    expect(game.score).toBe(0);
    expect(game.grid[19]![4]).toBe('O');
  });

  it('score une ligne avec le niveau en cours, puis met le niveau à jour', () => {
    const game = started();
    game.lines = 9;
    game.level = levelFromLines(game.lines);
    game.grid = emptyGrid();
    fillRow(game, 19, [0, 1, 2, 3]);
    game.grid[17]![0] = 'T';
    game.current = { id: 'I', rotation: 0, x: 0, y: 18 };

    const step = game.hardDrop();
    expect(step).toEqual({ cleared: 1, locked: true });
    expect(game.score).toBe(100);
    expect(game.lines).toBe(10);
    expect(game.level).toBe(2);
    expect(game.grid[18]![0]).toBe('T');
    expect(game.grid[19]!.every((cell) => cell === null)).toBe(true);
  });

  it('ajoute les points de chute à ceux d’un Tetris', () => {
    const game = started();
    game.grid = emptyGrid();
    for (const y of [16, 17, 18, 19]) fillRow(game, y, [5]);
    game.current = { id: 'I', rotation: 1, x: 3, y: 0 };

    const step = game.hardDrop();
    expect(step.cleared).toBe(4);
    expect(game.score).toBe(16 * 2 + 800);
    expect(game.lines).toBe(4);
    expect(game.level).toBe(1);
    expect(game.grid.every((row) => row.every((cell) => cell === null))).toBe(true);
  });

  it('score un double au niveau 2 avant la montée de niveau', () => {
    const game = started();
    game.lines = 19;
    game.level = 2;
    game.grid = emptyGrid();
    fillRow(game, 18, [4, 5]);
    fillRow(game, 19, [4, 5]);
    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };

    expect(game.hardDrop().cleared).toBe(2);
    expect(game.score).toBe(600);
    expect(game.lines).toBe(21);
    expect(game.level).toBe(3);
  });
});

describe('réserve, pause, fantôme et partie terminée', () => {
  it('échange la réserve une seule fois par pièce', () => {
    const game = started();
    game.current = { id: 'T', rotation: 1, x: 4, y: 3 };
    const nextId = game.upcoming[0]!;

    expect(game.holdPiece()).toBe(true);
    expect(game.hold).toBe('T');
    expect(game.current).toMatchObject({ id: nextId, rotation: 0, x: 3, y: 0 });
    expect(game.holdLocked).toBe(true);
    expect(game.holdPiece()).toBe(false);
    expect(game.current?.id).toBe(nextId);

    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };
    game.hardDrop();
    expect(game.holdLocked).toBe(false);
    const afterLock = game.current?.id;
    expect(game.holdPiece()).toBe(true);
    expect(game.hold).toBe(afterLock);
    expect(game.current).toMatchObject({ id: 'T', rotation: 0, x: 3, y: 0 });
  });

  it('fige la pièce pendant la pause', () => {
    const game = started();
    const y = game.current!.y;
    game.togglePause();
    expect(game.status).toBe('paused');
    expect(game.hardDrop()).toEqual({ cleared: 0, locked: false });
    expect(game.move(1)).toBe(false);
    expect(game.rotate()).toBe(false);
    expect(game.current!.y).toBe(y);
    game.togglePause();
    expect(game.status).toBe('running');
    expect(game.move(1)).toBe(true);
  });

  it('place le fantôme sur la dernière case libre', () => {
    const grid = emptyGrid();
    grid[10]![4] = 'J';
    const ghost = ghostOf(grid, { id: 'O', rotation: 0, x: 3, y: 0 });
    expect(ghost.y).toBe(8);
    expect(collides(grid, ghost)).toBe(false);
    expect(collides(grid, { ...ghost, y: ghost.y + 1 })).toBe(true);
  });

  it('termine la partie quand la pièce suivante ne peut pas apparaître', () => {
    const game = started();
    for (let y = 0; y < 3; y += 1) {
      for (let x = 3; x <= 6; x += 1) game.grid[y]![x] = 'O';
    }
    game.current = { id: 'O', rotation: 0, x: 3, y: 18 };
    game.hardDrop();
    expect(game.status).toBe('over');
    expect(game.tick().locked).toBe(false);
    expect(game.grid[19]![4]).toBe('O');
  });
});
