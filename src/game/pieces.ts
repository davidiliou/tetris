import { BOMB, HOURGLASS, MAGNET, PLANE, type Piece, type PieceId, type Rotation } from './types';

type Block = readonly [number, number];
type Shape = readonly [Block, Block, Block, Block];
type RotationSet = readonly [Shape, Shape, Shape, Shape];

/**
 * Matrices SRS : x vers la droite, y vers le bas, origine en haut à gauche
 * de la boîte 3×3 (J, L, S, T, Z) ou 4×4 (I, O).
 */
export const SHAPES: Record<PieceId, RotationSet> = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

export const COLORS: Record<PieceId, string> = {
  I: '#45e0ff',
  O: '#ffe14a',
  T: '#d07bff',
  S: '#4ade80',
  Z: '#ff5b7a',
  J: '#5b8cff',
  L: '#ff9f43',
};

export function cellsOf(piece: Piece): Array<{ x: number; y: number }> {
  if (piece.id === BOMB || piece.id === HOURGLASS || piece.id === MAGNET) {
    return [{ x: piece.x, y: piece.y }];
  }
  if (piece.id === PLANE) {
    return [
      { x: piece.x, y: piece.y },
      { x: piece.x + 1, y: piece.y },
      { x: piece.x + 2, y: piece.y },
    ];
  }
  return SHAPES[piece.id][piece.rotation].map(([x, y]) => ({
    x: piece.x + x,
    y: piece.y + y,
  }));
}

export function shapeMask(id: PieceId, rotation: Rotation): string {
  const filled = new Set(SHAPES[id][rotation].map(([x, y]) => `${x},${y}`));
  const lines: string[] = [];
  for (let y = 0; y < 4; y += 1) {
    let row = '';
    for (let x = 0; x < 4; x += 1) row += filled.has(`${x},${y}`) ? '#' : '.';
    lines.push(row);
  }
  return lines.join('\n');
}
