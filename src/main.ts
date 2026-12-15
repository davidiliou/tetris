import './style.css';
import { Game } from './game/engine';
import type { StepResult } from './game/types';
import { attachInput } from './input';
import { drawBoard, drawHold, drawNext } from './ui/draw';

const STORAGE_KEY = 'tetris.meilleur-score';
const LINE_NAMES = ['', 'Simple', 'Double', 'Triple', 'Tetris'];

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Élément manquant : #${id}`);
  return element as T;
}

function loadBest(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.floor(value);
  } catch {
    return 0;
  }
}

function saveBest(value: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    /* Mode privé : le record reste en mémoire le temps de la partie. */
  }
}

const format = (value: number) => new Intl.NumberFormat('fr-FR').format(value);

function quantity(count: number, one: string, many: string): string {
  return `${format(count)} ${count === 1 ? one : many}`;
}

const game = new Game();
let best = loadBest();
let bestAtStart = best;
let gravityAcc = 0;
let flash = 0;
let bannerTimer = 0;
let lastFrame = performance.now();

const scoreEl = must<HTMLElement>('score');
const linesEl = must<HTMLElement>('lines');
const levelEl = must<HTMLElement>('level');
const bestEl = must<HTMLElement>('best');
const levelBar = must<HTMLElement>('level-bar');
const pauseButton = must<HTMLButtonElement>('pause-button');
const board = must<HTMLCanvasElement>('board');
const holdCanvas = must<HTMLCanvasElement>('hold');
const nextCanvas = must<HTMLCanvasElement>('next');
const stage = must<HTMLElement>('stage');
const well = must<HTMLElement>('well');
const banner = must<HTMLElement>('banner');
const overlay = must<HTMLElement>('overlay');
const kicker = must<HTMLElement>('overlay-kicker');
const title = must<HTMLElement>('overlay-title');
const text = must<HTMLElement>('overlay-text');
const action = must<HTMLButtonElement>('overlay-action');
const keys = must<HTMLElement>('overlay-keys');
const touch = must<HTMLElement>('touch');
const live = must<HTMLElement>('live');
const bestPill = must<HTMLElement>('best-pill');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function layoutBoard(): void {
  const rect = stage.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 80) return;
  const cell = Math.max(8, Math.floor(Math.min(rect.width / 10, rect.height / 20)));
  const width = cell * 10;
  const height = cell * 20;
  if (well.style.width !== `${width}px`) well.style.width = `${width}px`;
  if (well.style.height !== `${height}px`) well.style.height = `${height}px`;
}

function refresh(): void {
  if (game.score > best) {
    best = game.score;
    saveBest(best);
  }
  scoreEl.textContent = format(game.score);
  linesEl.textContent = format(game.lines);
  levelEl.textContent = String(game.level);
  bestEl.textContent = format(best);
  levelBar.style.width = `${(game.lines % 10) * 10}%`;
  const playing = game.status === 'running' || game.status === 'paused';
  pauseButton.disabled = !playing;
  pauseButton.textContent = game.status === 'paused' ? 'Reprendre' : 'Pause';
  bestPill.classList.toggle('is-record', best > 0 && game.score === best && game.score > bestAtStart);
}

function showBanner(message: string): void {
  banner.textContent = message;
  banner.classList.add('show');
  if (reducedMotion) banner.classList.add('instant');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => banner.classList.remove('show'), 720);
}

function showOverlay(mode: 'ready' | 'paused' | 'over', isRecord = false): void {
  overlay.classList.add('open');
  overlay.dataset.screen = mode;
  keys.classList.toggle('is-hidden', mode !== 'ready');
  if (mode === 'ready') {
    kicker.textContent = 'Prêt';
    title.textContent = 'Tetris';
    text.textContent = 'Complète des lignes, monte en niveau et bats ton record.';
    action.textContent = 'Jouer';
    return;
  }
  if (mode === 'paused') {
    kicker.textContent = 'En pause';
    title.textContent = 'Pause';
    text.textContent = 'La grille est figée. Reprends quand tu veux.';
    action.textContent = 'Reprendre';
    return;
  }
  kicker.textContent = isRecord ? 'Nouveau record' : 'Terminé';
  title.textContent = 'Partie terminée';
  const summary = `${quantity(game.score, 'point', 'points')} · ${quantity(game.lines, 'ligne', 'lignes')}`;
  text.textContent = isRecord ? summary : `${summary} · record ${format(best)}`;
  action.textContent = 'Rejouer';
  live.textContent = `Partie terminée. Score ${format(game.score)}.`;
}

function hideOverlay(): void {
  overlay.classList.remove('open');
  delete overlay.dataset.screen;
}

function paint(): void {
  layoutBoard();
  drawBoard(board, game, flash);
  drawHold(holdCanvas, game.hold, game.holdLocked);
  drawNext(nextCanvas, game.upcoming);
}

function apply(step: StepResult, before: number): void {
  if (step.locked) {
    gravityAcc = 0;
    flash = step.cleared > 0 ? 1 : 0.4;
  }
  if (step.cleared > 0) {
    const gained = game.score - before;
    const name = LINE_NAMES[step.cleared] ?? 'Lignes';
    showBanner(`${name}  +${format(gained)}`);
    const noun = step.cleared > 1 ? 'lignes' : 'ligne';
    live.textContent = `${name}, ${step.cleared} ${noun}. Score ${format(game.score)}.`;
  }
  refresh();
  if (game.status === 'over') {
    const isRecord = game.score > bestAtStart && game.score > 0;
    input.reset();
    showOverlay('over', isRecord);
  }
}

function run(actionFn: () => StepResult): void {
  const before = game.score;
  apply(actionFn(), before);
}

function startGame(): void {
  bestAtStart = best;
  game.start();
  gravityAcc = 0;
  flash = 0;
  input.reset();
  hideOverlay();
  action.blur();
  refresh();
  live.textContent = 'Partie lancée.';
}

function togglePause(): void {
  if (game.status !== 'running' && game.status !== 'paused') return;
  game.togglePause();
  input.reset();
  gravityAcc = 0;
  if (game.status === 'paused') {
    showOverlay('paused');
    live.textContent = 'Partie en pause.';
  } else {
    hideOverlay();
    live.textContent = 'Partie reprise.';
  }
  refresh();
}

function confirm(): void {
  if (game.status === 'paused') togglePause();
  else if (game.status === 'ready' || game.status === 'over') startGame();
}

const input = attachInput(
  {
    left: () => {
      game.move(-1);
      refresh();
    },
    right: () => {
      game.move(1);
      refresh();
    },
    rotate: () => {
      game.rotate();
      refresh();
    },
    soft: () => run(() => game.softDrop()),
    hard: () => run(() => game.hardDrop()),
    hold: () => {
      game.holdPiece();
      refresh();
    },
    pause: () => togglePause(),
    confirm,
  },
  () => game.status,
  touch,
);

pauseButton.addEventListener('click', () => togglePause());
action.addEventListener('click', () => confirm());

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.status === 'running') togglePause();
});

function frame(now: number): void {
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (game.status === 'running') {
    if (input.softHeld()) gravityAcc = 0;
    else {
      gravityAcc += dt;
      const interval = Math.max(40, game.dropMs);
      while (gravityAcc >= interval && game.status === 'running') {
        gravityAcc -= interval;
        run(() => game.tick());
      }
    }
    input.sample(dt);
  }
  if (flash > 0) flash = Math.max(0, flash - dt / 240);
  paint();
  requestAnimationFrame(frame);
}

refresh();
showOverlay('ready');
requestAnimationFrame(frame);
