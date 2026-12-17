import { describe, expect, it } from 'vitest';
import { mulberry32 } from './bag';
import { collides, emptyGrid } from './board';
import {
  CHALLENGE_COUNT,
  CHALLENGE_LEVELS,
  COUNTDOWN_BEAT_MS,
  advanceClock,
  challengeByLevel,
  challengeGrid,
  challengeVerdict,
  countdownAt,
  countdownDuration,
  describeDuration,
  elapsedAfterCountdown,
  emptyProgress,
  formatClock,
  garbageRows,
  holeCount,
  isUnlocked,
  nextChallenge,
  parseProgress,
  progressAfter,
  recordVictory,
  remainingMs,
  serializeProgress,
} from './challenge';
import { Game } from './engine';
import { dropInterval } from './scoring';
import { COLS, PIECE_IDS, ROWS, SPAWN_X, SPAWN_Y } from './types';

describe('niveaux du défi', () => {
  it('aligne la vitesse sur le numéro et fait durer le niveau 1 une minute', () => {
    expect(CHALLENGE_LEVELS).toHaveLength(10);
    expect(CHALLENGE_COUNT).toBe(10);
    expect(challengeByLevel(1)).toMatchObject({ speed: 1, seconds: 60, rows: 2 });
    expect(challengeByLevel(10).seconds).toBe(180);
    expect(challengeByLevel(10).speed).toBe(10);

    for (const spec of CHALLENGE_LEVELS) {
      expect(spec.speed).toBe(spec.level);
      expect(spec.seconds).toBeGreaterThanOrEqual(60);
      expect(spec.seconds).toBeLessThanOrEqual(180);
      expect(spec.rows).toBeGreaterThanOrEqual(2);
      expect(spec.rows).toBeLessThan(ROWS - 4);
      expect(spec.holes).toBeGreaterThanOrEqual(1);
      expect(spec.holes).toBeLessThan(COLS);
    }

    const seconds = CHALLENGE_LEVELS.map((spec) => spec.seconds);
    const rows = CHALLENGE_LEVELS.map((spec) => spec.rows);
    expect(seconds).toEqual([...seconds].sort((a, b) => a - b));
    expect(rows[0]).toBeLessThan(rows[rows.length - 1]!);
    expect(nextChallenge(1)).toBe(2);
    expect(nextChallenge(10)).toBeNull();
  });

  it('formate le compte à rebours', () => {
    expect(formatClock(60_000)).toBe('1:00');
    expect(formatClock(75_000)).toBe('1:15');
    expect(formatClock(180_000)).toBe('3:00');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(1)).toBe('0:01');
    expect(formatClock(59_000)).toBe('0:59');
    expect(describeDuration(60)).toBe('1 minute');
    expect(describeDuration(75)).toBe('1 minute 15 secondes');
    expect(describeDuration(180)).toBe('3 minutes');
  });

  it('arrête le minuteur à la fin et le fige quand la partie est en pause', () => {
    expect(advanceClock(0, 60_000, 1_000, false)).toBe(1_000);
    expect(advanceClock(0, 60_000, 1_000, true)).toBe(0);
    expect(advanceClock(59_500, 60_000, 1_000, false)).toBe(60_000);
    expect(advanceClock(10, 60_000, -5, false)).toBe(10);
    expect(remainingMs(15_000, 60_000)).toBe(45_000);
    expect(remainingMs(70_000, 60_000)).toBe(0);
  });

  it('laisse le chrono à zéro pendant le décompte, puis le lance après GO!', () => {
    const duration = 60_000;
    expect(countdownAt(0)).toMatchObject({ label: '3', progress: 0, clockRunning: false });
    expect(countdownAt(COUNTDOWN_BEAT_MS - 1).label).toBe('3');
    expect(countdownAt(COUNTDOWN_BEAT_MS).label).toBe('2');
    expect(countdownAt(COUNTDOWN_BEAT_MS * 2).label).toBe('1');
    expect(countdownAt(COUNTDOWN_BEAT_MS * 3)).toMatchObject({ label: 'GO!', clockRunning: false });
    expect(countdownAt(countdownDuration() - 1)).toMatchObject({ label: 'GO!', clockRunning: false });
    expect(countdownAt(countdownDuration())).toEqual({ label: null, progress: 1, clockRunning: true });

    let elapsed = 0;
    for (let t = 0; t < countdownDuration(); t += 200) {
      elapsed = elapsedAfterCountdown(t, 200, duration, elapsed);
    }
    expect(elapsed).toBe(0);

    elapsed = elapsedAfterCountdown(countdownDuration(), 1000, duration, elapsed);
    expect(elapsed).toBe(1000);
    expect(elapsedAfterCountdown(COUNTDOWN_BEAT_MS * 2 + 400, 800, duration)).toBe(0);
  });

  it('donne la victoire quand le temps est écoulé, et la défaite si la pile déborde avant', () => {
    expect(challengeVerdict(0, 60_000, false)).toBe('playing');
    expect(challengeVerdict(59_999, 60_000, false)).toBe('playing');
    expect(challengeVerdict(60_000, 60_000, false)).toBe('won');
    expect(challengeVerdict(59_999, 60_000, true)).toBe('lost');
    expect(challengeVerdict(60_000, 60_000, true)).toBe('won');
  });

  it('débloque seulement le niveau suivant après une victoire', () => {
    const start = emptyProgress();
    expect(isUnlocked(start, 1)).toBe(true);
    expect(isUnlocked(start, 2)).toBe(false);

    const afterOne = recordVictory(start, 1);
    expect(afterOne.cleared).toEqual([1]);
    expect(afterOne.unlocked).toBe(2);
    expect(isUnlocked(afterOne, 2)).toBe(true);
    expect(recordVictory(afterOne, 1).cleared).toEqual([1]);

    expect(progressAfter(afterOne, 2, 'lost')).toBe(afterOne);
    const beaten = progressAfter(afterOne, 2, 'won');
    expect(beaten.cleared).toEqual([1, 2]);
    expect(beaten.unlocked).toBe(3);

    const finale = recordVictory(emptyProgress(), 10);
    expect(finale.unlocked).toBe(10);
    expect(finale.cleared).toEqual([10]);
    expect(nextChallenge(10)).toBeNull();
    expect(recordVictory(start, 0)).toBe(start);
  });

  it('relit la progression enregistrée et ignore une valeur cassée', () => {
    const saved = serializeProgress({ unlocked: 3, cleared: [1, 2] });
    expect(parseProgress(saved)).toEqual({ unlocked: 3, cleared: [1, 2] });
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('pas du json')).toEqual(emptyProgress());
    expect(parseProgress('{"unlocked":2,"cleared":[1,1,"x",8]}')).toEqual({
      unlocked: 9,
      cleared: [1, 8],
    });
    expect(parseProgress('{"unlocked":99,"cleared":[]}')).toEqual({ unlocked: 10, cleared: [] });
  });
});

describe('grilles de départ', () => {
  it('reste déterministe, trouée et jouable sur les dix niveaux', () => {
    for (const spec of CHALLENGE_LEVELS) {
      const first = challengeGrid(spec.level);
      const second = challengeGrid(spec.level);
      expect(second).toEqual(first);
      expect(first).toHaveLength(ROWS);

      const filled = garbageRows(first);
      expect(filled).toHaveLength(spec.rows);
      expect(filled[0]).toBe(ROWS - spec.rows);
      expect(filled[filled.length - 1]).toBe(ROWS - 1);

      for (let y = 0; y < ROWS - spec.rows; y += 1) {
        expect(first[y]?.every((cell) => cell === null)).toBe(true);
      }
      for (const y of filled) {
        const holes = holeCount(first[y]);
        expect(holes).toBe(spec.holes);
        expect(COLS - holes).toBeGreaterThan(0);
      }

      for (const id of PIECE_IDS) {
        expect(collides(first, { id, rotation: 0, x: SPAWN_X, y: SPAWN_Y })).toBe(false);
      }

      const game = new Game(mulberry32(spec.level));
      game.start({ level: spec.speed, grid: first, fixedSpeed: true });
      expect(game.status).toBe('running');
      expect(game.current).not.toBeNull();
      expect(game.level).toBe(spec.speed);
      expect(game.dropMs).toBe(dropInterval(spec.speed));
    }

    expect(challengeGrid(1)).not.toEqual(challengeGrid(2));
  });

  it('ne change pas la vitesse quand des lignes disparaissent', () => {
    const game = new Game(mulberry32(4));
    game.start({ level: 5, grid: challengeGrid(3), fixedSpeed: true });
    game.grid = emptyGrid();
    for (let x = 0; x < COLS; x += 1) game.grid[19]![x] = x <= 3 ? null : 'J';
    game.current = { id: 'I', rotation: 0, x: 0, y: 18 };
    const step = game.hardDrop();
    expect(step.cleared).toBe(1);
    expect(game.lines).toBe(1);
    expect(game.level).toBe(5);
    expect(game.dropMs).toBe(dropInterval(5));

    game.start();
    expect(game.level).toBe(1);
    expect(game.fixedSpeed).toBe(false);
    expect(game.grid.every((row) => row.every((cell) => cell === null))).toBe(true);
  });
});
