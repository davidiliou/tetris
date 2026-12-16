import './style.css';
import { Game } from './game/engine';
import { lineClearDuration } from './game/lineClear';
import {
  THEME_FADE_MS,
  THEMES,
  blendTheme,
  parseRandomThemes,
  parseThemeId,
  themeAfterClear,
  themeById,
  type Theme,
  type ThemeId,
} from './game/themes';
import { PIECE_IDS, type Grid, type StepResult } from './game/types';
import { attachInput } from './input';
import { drawBoard, drawHold, drawNext, drawThemePreview, type LineClearView } from './ui/draw';

const STORAGE_KEY = 'tetris.meilleur-score';
const THEME_KEY = 'tetris.theme';
const RANDOM_KEY = 'tetris.theme-aleatoire';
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

function loadStoredTheme(): ThemeId {
  try {
    return parseThemeId(localStorage.getItem(THEME_KEY));
  } catch {
    return 'classique';
  }
}

function loadStoredRandom(): boolean {
  try {
    return parseRandomThemes(localStorage.getItem(RANDOM_KEY));
  } catch {
    return false;
  }
}

function saveStoredTheme(id: ThemeId): void {
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    /* Le thème reste choisi pour cette visite. */
  }
}

function saveStoredRandom(enabled: boolean): void {
  try {
    localStorage.setItem(RANDOM_KEY, enabled ? '1' : '0');
  } catch {
    /* L’option reste active pour cette visite. */
  }
}

const game = new Game();
let selectedThemeId = loadStoredTheme();
let activeThemeId = selectedThemeId;
let randomThemes = loadStoredRandom();
let best = loadBest();
let bestAtStart = best;
let gravityAcc = 0;
let flash = 0;
let bannerTimer = 0;
let lastFrame = performance.now();

interface ClearAnim {
  rows: number[];
  grid: Grid;
  count: number;
  started: number;
}

let clearAnim: ClearAnim | null = null;

interface ThemeFade {
  from: Theme;
  to: Theme;
  started: number;
}

let themeFade: ThemeFade | null = null;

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
const homeButton = must<HTMLButtonElement>('overlay-home');
const home = must<HTMLElement>('home');
const themeGrid = must<HTMLElement>('theme-grid');
const randomInput = must<HTMLInputElement>('random-theme');
const homePlay = must<HTMLButtonElement>('home-play');
const homeBest = must<HTMLElement>('home-best');
const app = must<HTMLElement>('app');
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
  homeBest.textContent = best > 0 ? `Meilleur score ${format(best)}` : '';
  levelBar.style.width = `${(game.lines % 10) * 10}%`;
  const playing = game.status === 'running' || game.status === 'paused';
  pauseButton.disabled = !playing;
  pauseButton.textContent = game.status === 'paused' ? 'Reprendre' : 'Pause';
  bestPill.classList.toggle('is-record', best > 0 && game.score === best && game.score > bestAtStart);
}

function applyChrome(theme: Theme): void {
  const root = document.documentElement;
  for (const id of PIECE_IDS) root.style.setProperty(`--c-${id.toLowerCase()}`, theme.colors[id]);
  root.style.setProperty('--well', theme.background[1]);
}

function visualTheme(now: number): Theme {
  if (!themeFade) return themeById(activeThemeId);
  const amount = (now - themeFade.started) / THEME_FADE_MS;
  if (amount >= 1) {
    themeFade = null;
    return themeById(activeThemeId);
  }
  return blendTheme(themeFade.from, themeFade.to, amount);
}

function beginThemeFade(nextId: ThemeId, now: number): void {
  if (reducedMotion) {
    themeFade = null;
    activeThemeId = nextId;
    return;
  }
  const from = visualTheme(now);
  activeThemeId = nextId;
  themeFade = { from, to: themeById(nextId), started: now };
}

function paintPreviews(): void {
  themeGrid.querySelectorAll<HTMLCanvasElement>('.theme-preview').forEach((canvas) => {
    const width = Math.round(canvas.clientWidth);
    const height = Math.round(canvas.clientHeight);
    if (width < 2 || height < 2) return;
    const key = `${width}x${height}`;
    if (canvas.dataset.drawn === key) return;
    const input = canvas.parentElement?.querySelector('input');
    drawThemePreview(canvas, themeById(parseThemeId(input?.value)));
    canvas.dataset.drawn = key;
  });
}

function selectTheme(id: ThemeId): void {
  selectedThemeId = id;
  saveStoredTheme(id);
  if (game.status !== 'running' && game.status !== 'paused') {
    activeThemeId = id;
    themeFade = null;
    applyChrome(themeById(id));
  }
}

function buildThemeCards(): void {
  for (const theme of THEMES) {
    const label = document.createElement('label');
    label.className = 'theme-card';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'theme';
    input.value = theme.id;
    input.checked = theme.id === selectedThemeId;
    const canvas = document.createElement('canvas');
    canvas.className = 'theme-preview';
    canvas.width = 320;
    canvas.height = 96;
    const name = document.createElement('span');
    name.className = 'theme-name';
    name.textContent = theme.name;
    const blurb = document.createElement('small');
    blurb.textContent = theme.blurb;
    label.append(input, canvas, name, blurb);
    input.addEventListener('change', () => {
      if (input.checked) selectTheme(theme.id);
    });
    themeGrid.append(label);
  }
}

function showBanner(message: string): void {
  banner.textContent = message;
  banner.classList.add('show');
  if (reducedMotion) banner.classList.add('instant');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => banner.classList.remove('show'), 720);
}

function showOverlay(mode: 'paused' | 'over', isRecord = false): void {
  overlay.classList.add('open');
  overlay.dataset.screen = mode;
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

function showHome(focusPlay = false): void {
  home.hidden = false;
  app.setAttribute('aria-hidden', 'true');
  applyChrome(themeById(selectedThemeId));
  if (focusPlay) homePlay.focus();
  requestAnimationFrame(() => paintPreviews());
}

function hideHome(): void {
  home.hidden = true;
  app.removeAttribute('aria-hidden');
}

function clearing(): boolean {
  return clearAnim !== null;
}

function clearView(now: number): LineClearView | null {
  if (!clearAnim) return null;
  return {
    grid: clearAnim.grid,
    rows: clearAnim.rows,
    elapsed: now - clearAnim.started,
    count: clearAnim.count,
    reduced: reducedMotion,
  };
}

function settleClear(now: number): void {
  if (!clearAnim) return;
  if (now - clearAnim.started < lineClearDuration(reducedMotion).total) return;
  const cleared = clearAnim.count;
  clearAnim = null;
  const nextTheme = themeAfterClear(activeThemeId, cleared, randomThemes);
  if (nextTheme !== activeThemeId) {
    beginThemeFade(nextTheme, now);
    live.textContent = `Nouveau thème : ${themeById(nextTheme).name}.`;
  }
  if (game.status === 'over') {
    const isRecord = game.score > bestAtStart && game.score > 0;
    input.reset();
    showOverlay('over', isRecord);
  }
}

function paint(now: number): void {
  const theme = visualTheme(now);
  applyChrome(theme);
  layoutBoard();
  drawBoard(board, game, flash, clearView(now), theme);
  drawHold(holdCanvas, game.hold, game.holdLocked, theme);
  drawNext(nextCanvas, game.upcoming, theme);
}

function apply(step: StepResult, before: number): void {
  if (step.locked) {
    gravityAcc = 0;
    flash = step.cleared > 0 ? 0 : 0.4;
  }
  if (step.cleared > 0 && game.clearSnapshot) {
    clearAnim = {
      rows: game.clearSnapshot.rows.slice(),
      grid: game.clearSnapshot.grid.map((row) => row.slice()),
      count: step.cleared,
      started: performance.now(),
    };
  }
  if (step.cleared > 0) {
    const gained = game.score - before;
    const name = LINE_NAMES[step.cleared] ?? 'Lignes';
    showBanner(`${name}  +${format(gained)}`);
    const noun = step.cleared > 1 ? 'lignes' : 'ligne';
    live.textContent = `${name}, ${step.cleared} ${noun}. Score ${format(game.score)}.`;
  }
  refresh();
  if (game.status === 'over' && !clearAnim) {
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
  activeThemeId = selectedThemeId;
  themeFade = null;
  game.start();
  clearAnim = null;
  gravityAcc = 0;
  flash = 0;
  input.reset();
  hideOverlay();
  hideHome();
  action.blur();
  homePlay.blur();
  refresh();
  live.textContent = 'Partie lancée.';
}

function goHome(): void {
  if (clearing()) return;
  if (game.status === 'running' || game.status === 'paused') return;
  input.reset();
  hideOverlay();
  activeThemeId = selectedThemeId;
  themeFade = null;
  showHome(true);
  live.textContent = 'Écran d’accueil.';
}

function togglePause(): void {
  if (clearing()) return;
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
  if (clearing()) return;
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
  () => (clearing() ? 'paused' : game.status),
  touch,
);

pauseButton.addEventListener('click', () => togglePause());
action.addEventListener('click', () => confirm());
homeButton.addEventListener('click', () => goHome());
homePlay.addEventListener('click', () => startGame());
randomInput.checked = randomThemes;
randomInput.addEventListener('change', () => {
  randomThemes = randomInput.checked;
  saveStoredRandom(randomThemes);
});
buildThemeCards();
window.addEventListener('resize', () => {
  if (!home.hidden) paintPreviews();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.status === 'running' && !clearing()) togglePause();
});

function frame(now: number): void {
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  settleClear(now);
  if (game.status === 'running' && !clearing()) {
    if (input.softHeld()) gravityAcc = 0;
    else {
      gravityAcc += dt;
      const interval = Math.max(40, game.dropMs);
      while (gravityAcc >= interval && game.status === 'running' && !clearing()) {
        gravityAcc -= interval;
        run(() => game.tick());
      }
    }
    input.sample(dt);
  }
  if (flash > 0) flash = Math.max(0, flash - dt / 240);
  if (!home.hidden) paintPreviews();
  paint(now);
  requestAnimationFrame(frame);
}

refresh();
showHome(false);
requestAnimationFrame(frame);
