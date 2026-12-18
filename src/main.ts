import './style.css';
import { Sfx, lineClearCue, parseMuted } from './audio/sfx';
import {
  CHALLENGE_LEVELS,
  advanceClock,
  challengeByLevel,
  challengeGrid,
  challengeVerdict,
  countdownAt,
  countdownDuration,
  describeDuration,
  emptyProgress,
  formatClock,
  isUnlocked,
  nextChallenge,
  parseProgress,
  recordVictory,
  remainingMs,
  serializeProgress,
  type ChallengeProgress,
} from './game/challenge';
import {
  DIFFICULTIES,
  describeSpeed,
  difficultyById,
  difficultyDetail,
  emptyBests,
  parseBests,
  parseDifficulty,
  recordBest,
  serializeBests,
  type BestTable,
  type DifficultyId,
} from './game/difficulty';
import { collides } from './game/board';
import { Game } from './game/engine';
import type { Blast, Shift } from './game/bomb';
import { lineClearDuration } from './game/lineClear';
import { magnetPose } from './game/magnet';
import { planeCrashPose, planeExitPose, planeFallProgress, planeShotPose } from './game/plane';
import {
  emptyRiseRecord,
  formatSurvival,
  mergeRiseRecord,
  parseRiseRecord,
  riseInterval,
  serializeRiseRecord,
  type RiseRecord,
} from './game/rise';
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
import { PIECE_IDS, PLANE, type Grid, type PlaneShot, type StepResult } from './game/types';
import { drawBoard, drawHold, drawNext, drawThemePreview, type LineClearView, type MagnetFallView, type PlaneFlightView } from './ui/draw';
import { attachInput } from './input';
import { navigate, renderTitleFall, renderTitleLogo, type Place } from './ui/title';

const LEGACY_BEST_KEY = 'tetris.meilleur-score';
const BESTS_KEY = 'tetris.meilleurs';
const DIFFICULTY_KEY = 'tetris.difficulte';
const THEME_KEY = 'tetris.theme';
const RANDOM_KEY = 'tetris.theme-aleatoire';
const PROGRESS_KEY = 'tetris.defi';
const RISE_KEY = 'tetris.montee';
const MUTE_KEY = 'tetris.muet';
const LINE_NAMES = ['', 'Simple', 'Double', 'Triple', 'Tetris'];

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Élément manquant : #${id}`);
  return element as T;
}

function loadBests(): BestTable {
  try {
    const table = parseBests(localStorage.getItem(BESTS_KEY), localStorage.getItem(LEGACY_BEST_KEY));
    if (!localStorage.getItem(BESTS_KEY)) {
      localStorage.setItem(BESTS_KEY, serializeBests(table));
      localStorage.removeItem(LEGACY_BEST_KEY);
    }
    return table;
  } catch {
    return emptyBests();
  }
}

function saveBests(table: BestTable): void {
  try {
    localStorage.setItem(BESTS_KEY, serializeBests(table));
  } catch {
    /* Mode privé : le record reste en mémoire le temps de la partie. */
  }
}

function loadRise(): RiseRecord {
  try {
    return parseRiseRecord(localStorage.getItem(RISE_KEY));
  } catch {
    return emptyRiseRecord();
  }
}

function saveRise(record: RiseRecord): void {
  try {
    localStorage.setItem(RISE_KEY, serializeRiseRecord(record));
  } catch {
    /* Mode privé : le record reste en mémoire le temps de la partie. */
  }
}

function loadMuted(): boolean {
  try {
    return parseMuted(localStorage.getItem(MUTE_KEY));
  } catch {
    return false;
  }
}

function loadDifficulty(): DifficultyId {
  try {
    return parseDifficulty(localStorage.getItem(DIFFICULTY_KEY));
  } catch {
    return 'facile';
  }
}

function saveDifficulty(id: DifficultyId): void {
  try {
    localStorage.setItem(DIFFICULTY_KEY, id);
  } catch {
    /* La difficulté reste choisie pour cette visite. */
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

function loadProgress(): ChallengeProgress {
  try {
    return parseProgress(localStorage.getItem(PROGRESS_KEY));
  } catch {
    return emptyProgress();
  }
}

function saveProgress(value: ChallengeProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, serializeProgress(value));
  } catch {
    /* La progression reste en mémoire le temps de la visite. */
  }
}

function suggestedLevel(value: ChallengeProgress): number {
  for (let level = 1; level <= value.unlocked; level += 1) {
    if (!value.cleared.includes(level)) return level;
  }
  return value.unlocked;
}

const game = new Game();
let place: Place = 'title';
let selectedThemeId = loadStoredTheme();
let activeThemeId = selectedThemeId;
let randomThemes = loadStoredRandom();
let progress = loadProgress();
let homeMode: 'classic' | 'challenge' | 'rise' = 'classic';
let mode: 'classic' | 'challenge' | 'rise' = 'classic';
let selectedChallenge = suggestedLevel(progress);
let challengeLevel = 1;
let challengeElapsed = 0;
let countdownStarted: number | null = null;
let shownCue = '';
let challengeDuration = 60_000;
let challengeResult: 'won' | 'lost' | null = null;
let selectedDifficulty = loadDifficulty();
let activeDifficulty = selectedDifficulty;
let bests = loadBests();
let bestAtStart = bests[activeDifficulty];
let gravityAcc = 0;
let flash = 0;
let bannerTimer = 0;
let levelBannerTimer = 0;
let shownLevel = 1;
let lastFrame = performance.now();

interface ClearAnim {
  rows: number[];
  grid: Grid;
  count: number;
  started: number;
  blasts: Blast[];
  destroyed: Blast[];
  shifts: Shift[];
}

let clearAnim: ClearAnim | null = null;

interface PlaneExitAnim {
  x: number;
  y: number;
  started: number;
}

let planeExit: PlaneExitAnim | null = null;
let shotAnims: Array<PlaneShot & { started: number }> = [];

interface CrashAnim {
  cells: Array<{ x: number; y: number }>;
  blasts: Array<{ x: number; y: number }>;
  started: number;
}

let crashAnim: CrashAnim | null = null;

interface MagnetAnim {
  before: Grid;
  shifts: Shift[];
  started: number;
}

let magnetAnim: MagnetAnim | null = null;
let pendingClear: ClearAnim | null = null;
let survivalMs = 0;
let riseAcc = 0;
let riseEnded = false;
let riseBest = loadRise();
let riseBestAtStart = riseBest;
let overSounded = false;
const sfx = new Sfx(loadMuted());

interface ThemeFade {
  from: Theme;
  to: Theme;
  started: number;
}

let themeFade: ThemeFade | null = null;

const scoreEl = must<HTMLElement>('score');
const linesEl = must<HTMLElement>('lines');
const levelEl = must<HTMLElement>('level');
const levelLabel = must<HTMLElement>('level-label');
const bestEl = must<HTMLElement>('best');
const bestLabel = must<HTMLElement>('best-label');
const brandTag = must<HTMLElement>('brand-tag');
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
const nextButton = must<HTMLButtonElement>('overlay-next');
const homeButton = must<HTMLButtonElement>('overlay-home');
const home = must<HTMLElement>('home');
const titleScreen = must<HTMLElement>('title');
const titleLogo = must<HTMLElement>('title-heading');
const titleFall = must<HTMLElement>('title-fall');
const titlePlay = must<HTMLButtonElement>('title-play');
const backTitle = must<HTMLButtonElement>('back-title');
const homeLead = must<HTMLElement>('home-lead');
const tabClassic = must<HTMLButtonElement>('tab-classic');
const tabChallenge = must<HTMLButtonElement>('tab-challenge');
const tabRise = must<HTMLButtonElement>('tab-rise');
const levelGrid = must<HTMLElement>('level-grid');
const difficultyBlock = must<HTMLElement>('difficulty-block');
const difficultyPicker = must<HTMLElement>('difficulty-picker');
const playDifficultyName = must<HTMLElement>('play-difficulty-name');
const playDifficultyDetail = must<HTMLElement>('play-difficulty-detail');
const challengeHelp = must<HTMLElement>('challenge-help');
const riseHelp = must<HTMLElement>('rise-help');
const comboEl = must<HTMLElement>('combo-readout');
const slowEl = must<HTMLElement>('slow-readout');
const riseMeter = must<HTMLElement>('rise-meter');
const riseBar = must<HTMLElement>('rise-meter-bar');
const muteHome = must<HTMLButtonElement>('mute-home');
const mutePlay = must<HTMLButtonElement>('mute-play');
const themeGrid = must<HTMLElement>('theme-grid');
const randomInput = must<HTMLInputElement>('random-theme');
const homePlay = must<HTMLButtonElement>('home-play');
const homeBest = must<HTMLElement>('home-best');
const app = must<HTMLElement>('app');
const touch = must<HTMLElement>('touch');
const live = must<HTMLElement>('live');
const bestPill = must<HTMLElement>('best-pill');
const countdown = must<HTMLElement>('countdown');
const countdownLabel = must<HTMLElement>('countdown-label');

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

function writeHomeBest(): void {
  const showingRise = (!home.hidden && homeMode === 'rise') || (home.hidden && mode === 'rise');
  if (showingRise) {
    homeBest.textContent =
      riseBest.timeMs > 0 || riseBest.score > 0
        ? `Meilleur temps ${formatSurvival(riseBest.timeMs)} · meilleur score ${format(riseBest.score)}`
        : '';
    return;
  }
  if (!home.hidden && homeMode === 'challenge') {
    homeBest.textContent = '';
    return;
  }
  const id = home.hidden ? activeDifficulty : selectedDifficulty;
  const value = bests[id];
  const name = difficultyById(id).name;
  homeBest.textContent = value > 0 ? `Meilleur score ${name} ${format(value)}` : '';
}

function renderFx(): void {
  if (game.combo >= 1) {
    const label = `Combo ×${game.combo}`;
    comboEl.hidden = false;
    if (comboEl.textContent !== label) {
      comboEl.textContent = label;
      comboEl.classList.remove('is-pop');
      void comboEl.offsetWidth;
      comboEl.classList.add('is-pop');
    }
  } else {
    comboEl.hidden = true;
    comboEl.textContent = '';
  }
  if (game.slowMs > 0) {
    slowEl.hidden = false;
    slowEl.textContent = `⏳ Ralenti ${(game.slowMs / 1000).toFixed(1)}s`;
  } else {
    slowEl.hidden = true;
  }
}

function renderMute(): void {
  const icon = sfx.muted ? '🔇' : '🔊';
  const label = sfx.muted ? 'Activer le son' : 'Couper le son';
  for (const button of [muteHome, mutePlay]) {
    button.textContent = icon;
    button.setAttribute('aria-pressed', String(sfx.muted));
    button.setAttribute('aria-label', label);
  }
}

function toggleMute(): void {
  sfx.unlock();
  sfx.setMuted(!sfx.muted);
  try {
    localStorage.setItem(MUTE_KEY, sfx.muted ? '1' : '0');
  } catch {
    /* Le choix reste en mémoire. */
  }
  renderMute();
}

function playOver(): void {
  if (overSounded) return;
  overSounded = true;
  sfx.play('over');
}

function refresh(): void {
  renderFx();
  if (mode === 'rise' && (game.status === 'running' || game.status === 'paused' || game.status === 'over')) {
    const next = mergeRiseRecord(riseBest, survivalMs, game.score);
    if (next.timeMs !== riseBest.timeMs || next.score !== riseBest.score) {
      riseBest = next;
      saveRise(riseBest);
    }
  }
  if (mode === 'classic' && game.score > bests[activeDifficulty]) {
    bests = recordBest(bests, activeDifficulty, game.score);
    saveBests(bests);
  }
  const record = bests[activeDifficulty];
  scoreEl.textContent = format(game.score);
  linesEl.textContent = format(game.lines);
  writeHomeBest();
  const playing = game.status === 'running' || game.status === 'paused';
  pauseButton.disabled = !playing || countingDown();
  app.classList.toggle('is-counting', countingDown());
  pauseButton.textContent = game.status === 'paused' ? 'Reprendre' : 'Pause';
  const flying = game.current?.id === PLANE;
  touch.querySelectorAll<HTMLButtonElement>('[data-action="hard"], [data-action="rotate"]').forEach((button) => {
    button.disabled = flying;
  });
  const challenge = mode === 'challenge';
  const rise = mode === 'rise';
  const spec = difficultyById(activeDifficulty);
  playDifficultyName.textContent = rise ? 'Montée' : spec.name;
  playDifficultyDetail.textContent =
    !challenge && spec.progressive && game.status !== 'ready'
      ? `Niveau ${game.level} · ${describeSpeed(game.speed)}`
      : difficultyDetail(spec);
  bestPill.classList.toggle('is-timer', challenge || rise);
  levelEl.parentElement?.classList.toggle('is-clock', challenge || rise);
  levelEl.closest('.stats-panel')?.classList.toggle('is-challenge', challenge || rise);
  riseMeter.hidden = !rise || game.status === 'ready';
  if (rise) {
    const interval = riseInterval(survivalMs);
    const ratio = interval === 0 ? 0 : Math.min(1, riseAcc / interval);
    bestLabel.textContent = 'Meilleur temps';
    bestEl.textContent = formatSurvival(riseBest.timeMs);
    levelLabel.textContent = 'Temps';
    levelEl.textContent = formatSurvival(survivalMs);
    brandTag.textContent = 'Montée';
    playDifficultyDetail.textContent = 'La pile monte';
    levelBar.style.width = `${ratio * 100}%`;
    riseBar.style.width = `${ratio * 100}%`;
    const urgent = !riseEnded && ratio >= 0.82;
    bestPill.classList.toggle('is-urgent', urgent);
    levelEl.parentElement?.classList.toggle('is-urgent', urgent);
    riseMeter.classList.toggle('is-soon', urgent);
    bestPill.classList.toggle('is-record', riseBest.score > 0 && game.score === riseBest.score && game.score > riseBestAtStart.score);
    return;
  }
  riseMeter.classList.remove('is-soon');
  if (challenge) {
    const leftMs = remainingMs(challengeElapsed, challengeDuration);
    const left = formatClock(leftMs);
    bestLabel.textContent = `Vitesse ${challengeLevel}`;
    bestEl.textContent = left;
    levelLabel.textContent = 'Temps';
    levelEl.textContent = left;
    brandTag.textContent = `Défi ${challengeLevel}`;
    levelBar.style.width = `${challengeDuration === 0 ? 0 : (leftMs / challengeDuration) * 100}%`;
    const urgent = challengeResult === null && leftMs <= 10_000;
    bestPill.classList.toggle('is-urgent', urgent);
    levelEl.parentElement?.classList.toggle('is-urgent', urgent);
    bestPill.classList.remove('is-record');
    return;
  }
  bestLabel.textContent = 'Meilleur score';
  bestEl.textContent = format(record);
  levelLabel.textContent = 'Niveau';
  levelEl.textContent = String(game.level);
  brandTag.textContent = spec.name;
  levelBar.style.width = `${(game.lines % 10) * 10}%`;
  bestPill.classList.remove('is-urgent');
  levelEl.parentElement?.classList.remove('is-urgent');
  bestPill.classList.toggle('is-record', record > 0 && game.score === record && game.score > bestAtStart);
}

function applyChrome(theme: Theme): void {
  const root = document.documentElement;
  for (const id of PIECE_IDS) root.style.setProperty(`--c-${id.toLowerCase()}`, theme.colors[id]);
  root.style.setProperty('--well', theme.background[1]);
  countdown.dataset.style = theme.style;
  countdown.style.setProperty('--countdown', theme.clear);
  countdown.style.setProperty('--countdown-glow', theme.colors.I);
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

function clearLevelBanner(): void {
  window.clearTimeout(levelBannerTimer);
}

function pulseLevel(): void {
  const stat = levelEl.parentElement;
  if (!stat) return;
  stat.classList.remove('is-levelup');
  void stat.offsetWidth;
  stat.classList.add('is-levelup');
}

function scheduleLevelBanner(level: number): void {
  clearLevelBanner();
  pulseLevel();
  levelBannerTimer = window.setTimeout(() => {
    if (mode !== 'classic' || !game.progressive || game.status === 'over') return;
    showBanner(`Niveau ${level}`);
    live.textContent = `Niveau ${level}.`;
  }, reducedMotion ? 480 : 780);
}

function showOverlay(mode: 'paused' | 'over', isRecord = false): void {
  clearLevelBanner();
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
  text.textContent = isRecord ? summary : `${summary} · record ${format(bests[activeDifficulty])}`;
  action.textContent = 'Rejouer';
  live.textContent = `Partie terminée. Score ${format(game.score)}.`;
}

function hideOverlay(): void {
  overlay.classList.remove('open');
  delete overlay.dataset.screen;
}

function renderLevels(): void {
  levelGrid.replaceChildren();
  for (const spec of CHALLENGE_LEVELS) {
    const unlocked = isUnlocked(progress, spec.level);
    const cleared = progress.cleared.includes(spec.level);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-card';
    if (cleared) button.classList.add('is-cleared');
    if (unlocked && spec.level === selectedChallenge) button.classList.add('is-selected');
    button.disabled = !unlocked;
    button.setAttribute('aria-pressed', String(unlocked && spec.level === selectedChallenge));
    const status = !unlocked ? 'verrouillé' : cleared ? 'réussi' : 'à jouer';
    button.setAttribute(
      'aria-label',
      `Niveau ${spec.level}, vitesse ${spec.speed}, ${describeDuration(spec.seconds)}, ${status}`,
    );
    const top = document.createElement('span');
    top.className = 'level-top';
    const index = document.createElement('strong');
    index.textContent = String(spec.level);
    const mark = document.createElement('span');
    mark.className = 'level-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = cleared ? '✓' : unlocked ? '' : '🔒';
    top.append(index, mark);
    const speed = document.createElement('span');
    speed.textContent = `Vitesse ${spec.speed}`;
    const time = document.createElement('small');
    time.textContent = formatClock(spec.seconds * 1000);
    button.append(top, speed, time);
    button.addEventListener('click', () => {
      selectedChallenge = spec.level;
      renderLevels();
      updateHomeMode();
    });
    levelGrid.append(button);
  }
}

function buildDifficultyCards(): void {
  for (const spec of DIFFICULTIES) {
    const label = document.createElement('label');
    label.className = 'difficulty-card';
    if (!spec.ghost) label.classList.add('is-blind');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'difficulty';
    input.value = spec.id;
    input.checked = spec.id === selectedDifficulty;
    const name = document.createElement('span');
    name.className = 'difficulty-name';
    name.textContent = spec.name;
    const speed = document.createElement('span');
    speed.className = 'difficulty-speed';
    speed.textContent = spec.progressive ? '1 → max' : describeSpeed(spec.speed);
    label.append(input, name, speed);
    if (spec.progressive) {
      const note = document.createElement('small');
      note.className = 'difficulty-note is-rise';
      note.textContent = 'tous les 10 lignes';
      label.append(note);
    } else if (!spec.ghost) {
      const note = document.createElement('small');
      note.className = 'difficulty-note';
      note.textContent = 'sans pièce fantôme';
      label.append(note);
    }
    input.addEventListener('change', () => {
      if (!input.checked) return;
      selectedDifficulty = spec.id;
      saveDifficulty(spec.id);
      writeHomeBest();
    });
    difficultyPicker.append(label);
  }
}

function updateHomeMode(): void {
  const challenge = homeMode === 'challenge';
  const rise = homeMode === 'rise';
  tabClassic.setAttribute('aria-selected', String(homeMode === 'classic'));
  tabChallenge.setAttribute('aria-selected', String(challenge));
  tabRise.setAttribute('aria-selected', String(rise));
  difficultyBlock.hidden = homeMode !== 'classic';
  levelGrid.hidden = !challenge;
  challengeHelp.hidden = !challenge;
  riseHelp.hidden = !rise;
  homeLead.textContent = challenge
    ? 'Tiens jusqu’au bout du chrono. Des blocs t’attendent déjà en bas.'
    : rise
      ? 'La pile monte. Tiens le plus longtemps possible.'
      : 'Choisis une difficulté et un thème, puis joue.';
  homePlay.textContent = challenge ? `Jouer le niveau ${selectedChallenge}` : 'Jouer';
  writeHomeBest();
}

function setHomeMode(next: 'classic' | 'challenge' | 'rise'): void {
  homeMode = next;
  updateHomeMode();
}

function showTitle(): void {
  const next = navigate(place, 'back');
  if (next === place) return;
  place = next;
  titleScreen.hidden = false;
  home.hidden = true;
  app.setAttribute('aria-hidden', 'true');
  live.textContent = 'Écran titre.';
  titlePlay.focus();
}

function openMenu(): void {
  const next = navigate(place, 'play');
  if (next === place) return;
  place = next;
  titleScreen.hidden = true;
  showHome(false);
  live.textContent = 'Choix du mode.';
}

function showHome(focusPlay = false): void {
  home.hidden = false;
  titleScreen.hidden = true;
  app.setAttribute('aria-hidden', 'true');
  applyChrome(themeById(selectedThemeId));
  selectedChallenge = suggestedLevel(progress);
  renderLevels();
  updateHomeMode();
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

function departing(): boolean {
  return planeExit !== null;
}

function magnetizing(): boolean {
  return magnetAnim !== null;
}

function acting(): boolean {
  return clearing() || departing() || magnetizing();
}

function clearView(now: number): LineClearView | null {
  if (!clearAnim) return null;
  return {
    grid: clearAnim.grid,
    rows: clearAnim.rows,
    elapsed: now - clearAnim.started,
    count: clearAnim.count,
    reduced: reducedMotion,
    blasts: clearAnim.blasts,
    destroyed: clearAnim.destroyed,
    shifts: clearAnim.shifts,
  };
}

function settleMagnet(now: number): void {
  if (!magnetAnim) return;
  if (!magnetPose(now - magnetAnim.started, reducedMotion).done) return;
  magnetAnim = null;
  if (pendingClear) {
    clearAnim = { ...pendingClear, started: now };
    pendingClear = null;
  } else {
    endIfOver();
  }
}

function settlePlane(now: number): boolean {
  if (!planeExit) return false;
  if (!planeExitPose(now - planeExit.started, reducedMotion).done) return false;
  planeExit = null;
  game.resumeAfterPlane();
  endIfOver();
  return true;
}

function flightView(now: number): PlaneFlightView | null {
  const crash =
    crashAnim && !planeCrashPose(now - crashAnim.started, reducedMotion).done
      ? { cells: crashAnim.cells, blasts: crashAnim.blasts, elapsed: now - crashAnim.started }
      : null;
  if (!planeExit && shotAnims.length === 0 && !crash) return null;
  return {
    exit: planeExit ? { x: planeExit.x, y: planeExit.y, elapsed: now - planeExit.started } : null,
    shots: shotAnims.map((shot) => ({ ...shot, elapsed: now - shot.started })),
    crash,
    reduced: reducedMotion,
  };
}

function magnetView(now: number): MagnetFallView | null {
  if (!magnetAnim) return null;
  return {
    before: magnetAnim.before,
    shifts: magnetAnim.shifts,
    elapsed: now - magnetAnim.started,
    reduced: reducedMotion,
  };
}

function settleClear(now: number): void {
  if (!clearAnim) return;
  const explosion = clearAnim.blasts.length > 0;
  if (now - clearAnim.started < lineClearDuration(reducedMotion, explosion).total) return;
  const cleared = clearAnim.count;
  clearAnim = null;
  const nextTheme = themeAfterClear(activeThemeId, cleared, randomThemes);
  if (nextTheme !== activeThemeId) {
    beginThemeFade(nextTheme, now);
    live.textContent = `Nouveau thème : ${themeById(nextTheme).name}.`;
  }
  endIfOver();
}

function paint(now: number): void {
  const theme = visualTheme(now);
  applyChrome(theme);
  layoutBoard();
  drawBoard(board, game, flash, clearView(now), theme, now, reducedMotion, flightView(now), magnetView(now));
  drawHold(holdCanvas, game.hold, game.holdLocked, theme, now, reducedMotion);
  drawNext(nextCanvas, game.upcoming, theme, now, reducedMotion);
}

function playStepSounds(step: StepResult): void {
  if (step.exploded) sfx.play('crash');
  const bombHit = game.firedShots.some((shot) => shot.bomb) || (game.clearSnapshot?.blasts.length ?? 0) > 0;
  if (bombHit) sfx.play('bomb');
  else if (game.firedShots.length > 0) sfx.play('shot');
  if (step.hourglass) sfx.play('hourglass');
  if (step.magnet) sfx.play('magnet');
  if (step.cleared > 0) sfx.play(lineClearCue(step.cleared));
  else if (step.locked && !step.departed && !step.hourglass && !step.magnet) sfx.play('lock');
}

function apply(step: StepResult, before: number): void {
  playStepSounds(step);
  if (step.locked) {
    gravityAcc = 0;
    if (!step.departed) flash = step.cleared > 0 ? 0 : 0.4;
  }
  if (step.departed && game.departure) {
    planeExit = { x: game.departure.x, y: game.departure.y, started: performance.now() };
    game.planeGlide = 0;
    live.textContent = step.exploded ? 'L’avion explose au contact.' : 'L’avion se retire.';
  }
  if (step.exploded && game.crash) {
    crashAnim = {
      cells: game.crash.cells.map((cell) => ({ ...cell })),
      blasts: game.crash.blasts.map((cell) => ({ ...cell })),
      started: performance.now(),
    };
    if (game.crash.points > 0) showBanner(`Impact  +${format(game.crash.points)}`);
  }
  if (game.firedShots.length > 0) {
    const started = performance.now();
    let gained = 0;
    let bombHit = false;
    for (const shot of game.firedShots) {
      shotAnims.push({ ...shot, started });
      gained += shot.points;
      bombHit = bombHit || shot.bomb;
    }
    if (gained > 0) {
      showBanner(`${bombHit ? 'Explosion' : 'Tir'}  +${format(gained)}`);
      live.textContent = bombHit
        ? `L’avion fait exploser une bombe. Score ${format(game.score)}.`
        : `L’avion détruit une case. Score ${format(game.score)}.`;
    }
  }
  const clearData: ClearAnim | null =
    step.cleared > 0 && game.clearSnapshot
      ? {
          rows: game.clearSnapshot.rows.slice(),
          grid: game.clearSnapshot.grid.map((row) => row.slice()),
          count: step.cleared,
          started: performance.now(),
          blasts: game.clearSnapshot.blasts.slice(),
          destroyed: game.clearSnapshot.destroyed.slice(),
          shifts: game.clearSnapshot.shifts.slice(),
        }
      : null;
  if (step.magnet && game.magnetPull && game.magnetPull.shifts.length > 0) {
    magnetAnim = {
      before: game.magnetPull.before.map((row) => row.slice()),
      shifts: game.magnetPull.shifts.slice(),
      started: performance.now(),
    };
    pendingClear = clearData;
  } else if (clearData) {
    clearAnim = clearData;
  }
  if (step.hourglass && step.cleared === 0) showBanner('Sablier · chute ralentie');
  if (step.magnet && step.cleared === 0) showBanner('Aimant · tout tombe');
  if (step.cleared > 0) {
    const gained = game.score - before;
    const name = LINE_NAMES[step.cleared] ?? 'Lignes';
    const exploded = (game.clearSnapshot?.blasts.length ?? 0) > 0;
    const comboNote = game.combo > 1 ? ` · Combo ×${game.combo}` : '';
    showBanner(`${exploded ? `${name} · explosion` : name}  +${format(gained)}${comboNote}`);
    const noun = step.cleared > 1 ? 'lignes' : 'ligne';
    live.textContent = exploded
      ? `${name}, explosion. Score ${format(game.score)}.`
      : `${name}, ${step.cleared} ${noun}. Score ${format(game.score)}.`;
    if (mode === 'classic' && game.progressive && game.level > shownLevel) scheduleLevelBanner(game.level);
  }
  shownLevel = game.level;
  refresh();
  endIfOver();
}

function endIfOver(): void {
  if (game.status !== 'over' || clearAnim || magnetAnim || pendingClear) return;
  if (mode === 'challenge') {
    finishChallenge('lost');
    return;
  }
  if (mode === 'rise') {
    finishRise();
    return;
  }
  const isRecord = game.score > bestAtStart && game.score > 0;
  input.reset();
  showOverlay('over', isRecord);
  playOver();
}

function finishChallenge(verdict: 'won' | 'lost'): void {
  if (mode !== 'challenge' || challengeResult) return;
  challengeResult = verdict;
  if (verdict === 'won') {
    progress = recordVictory(progress, challengeLevel);
    saveProgress(progress);
    sfx.play('go');
  } else {
    playOver();
  }
  game.status = 'over';
  input.reset();
  gravityAcc = 0;
  refresh();
  showChallengeEnd(verdict);
}

function finishRise(): void {
  if (mode !== 'rise' || riseEnded) return;
  riseEnded = true;
  const record = survivalMs > riseBestAtStart.timeMs || game.score > riseBestAtStart.score;
  input.reset();
  gravityAcc = 0;
  game.planeGlide = 0;
  refresh();
  overlay.classList.add('open');
  overlay.dataset.screen = 'over';
  kicker.textContent = record ? 'Nouveau record' : 'Montée terminée';
  title.textContent = 'La pile a débordé';
  text.textContent = `Tu as tenu ${formatSurvival(survivalMs)}. Score ${format(game.score)}.`;
  action.textContent = 'Rejouer';
  live.textContent = `Montée terminée. ${formatSurvival(survivalMs)}.`;
  playOver();
}

function showChallengeEnd(verdict: 'won' | 'lost'): void {
  overlay.classList.add('open');
  overlay.dataset.screen = verdict;
  const spec = challengeByLevel(challengeLevel);
  const next = nextChallenge(challengeLevel);
  nextButton.disabled = next === null || !isUnlocked(progress, next);
  action.textContent = 'Rejouer';
  if (verdict === 'won') {
    kicker.textContent = 'Défi réussi';
    title.textContent = `Niveau ${challengeLevel} terminé`;
    text.textContent = `Tu as tenu ${describeDuration(spec.seconds)} à la vitesse ${spec.speed}. Score ${format(game.score)}.`;
    live.textContent = `Défi ${challengeLevel} réussi.`;
    return;
  }
  const left = formatClock(remainingMs(challengeElapsed, challengeDuration));
  kicker.textContent = 'Défi échoué';
  title.textContent = 'La pile a débordé';
  text.textContent = `Il restait ${left}.`;
  live.textContent = `Défi ${challengeLevel} perdu. Il restait ${left}.`;
}

function run(actionFn: () => StepResult): void {
  const before = game.score;
  apply(actionFn(), before);
}

function countingDown(now = performance.now()): boolean {
  if (countdownStarted === null) return false;
  return !countdownAt(now - countdownStarted).clockRunning;
}

function hideCountdown(): void {
  countdown.hidden = true;
  countdown.setAttribute('aria-hidden', 'true');
  countdown.classList.remove('is-go');
  shownCue = '';
  app.classList.remove('is-counting');
}

function presentCountdown(label: string): void {
  countdown.hidden = false;
  countdown.setAttribute('aria-hidden', 'true');
  countdown.classList.toggle('is-go', label === 'GO!');
  if (shownCue === label) return;
  shownCue = label;
  countdownLabel.textContent = label;
  sfx.play(label === 'GO!' ? 'go' : 'tick');
  countdownLabel.classList.remove('pop');
  void countdownLabel.offsetWidth;
  countdownLabel.classList.add('pop');
  live.textContent = label === 'GO!' ? 'Go !' : label;
}

function beginSession(): void {
  const next = navigate(place, 'start');
  if (next !== place) place = next;
  clearLevelBanner();
  bestAtStart = bests[activeDifficulty];
  activeThemeId = selectedThemeId;
  themeFade = null;
  clearAnim = null;
  planeExit = null;
  shotAnims = [];
  crashAnim = null;
  magnetAnim = null;
  pendingClear = null;
  survivalMs = 0;
  riseAcc = 0;
  riseEnded = false;
  overSounded = false;
  game.planeGlide = 0;
  gravityAcc = 0;
  flash = 0;
  challengeResult = null;
  countdownStarted = null;
  hideCountdown();
  input.reset();
  hideOverlay();
  hideHome();
  action.blur();
  homePlay.blur();
}

function startClassic(): void {
  mode = 'classic';
  activeDifficulty = selectedDifficulty;
  beginSession();
  const spec = difficultyById(activeDifficulty);
  game.start({ speed: spec.speed, showGhost: spec.ghost, progressive: spec.progressive });
  shownLevel = game.level;
  refresh();
  live.textContent = `Partie lancée. ${spec.name}, ${difficultyDetail(spec)}.`;
}

function startChallenge(level: number): void {
  if (!isUnlocked(progress, level)) return;
  const spec = challengeByLevel(level);
  mode = 'challenge';
  challengeLevel = level;
  challengeElapsed = 0;
  challengeDuration = spec.seconds * 1000;
  beginSession();
  game.start({ level: spec.speed, grid: challengeGrid(level), fixedSpeed: true });
  if (game.status === 'over') {
    refresh();
    finishChallenge('lost');
    return;
  }
  countdownStarted = performance.now();
  presentCountdown('3');
  refresh();
}

function startRise(): void {
  mode = 'rise';
  riseBestAtStart = { ...riseBest };
  beginSession();
  survivalMs = 0;
  riseAcc = 0;
  riseEnded = false;
  game.start({ speed: 1, fixedSpeed: true, showGhost: true });
  shownLevel = game.level;
  refresh();
  live.textContent = 'Montée lancée. La pile va monter.';
}

function playFromHome(): void {
  if (homeMode === 'challenge') startChallenge(selectedChallenge);
  else if (homeMode === 'rise') startRise();
  else startClassic();
}

function goHome(): void {
  if (acting()) return;
  if (game.status === 'running' || game.status === 'paused') return;
  const next = navigate(place, 'home');
  if (next !== 'menu') return;
  place = next;
  input.reset();
  hideOverlay();
  activeThemeId = selectedThemeId;
  themeFade = null;
  showHome(true);
  live.textContent = 'Choix du mode.';
}

function togglePause(): void {
  if (acting() || countingDown()) return;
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

function playNext(): void {
  if (acting() || mode !== 'challenge') return;
  const next = nextChallenge(challengeLevel);
  if (next === null || !isUnlocked(progress, next)) return;
  startChallenge(next);
}

function confirm(): void {
  if (acting() || countingDown()) return;
  if (place === 'title') {
    openMenu();
    return;
  }
  if (game.status === 'paused') {
    togglePause();
    return;
  }
  if (game.status !== 'ready' && game.status !== 'over') return;
  if (!home.hidden) {
    playFromHome();
    return;
  }
  if (mode === 'challenge') startChallenge(challengeLevel);
  else if (mode === 'rise') startRise();
  else startClassic();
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
      if (game.rotate()) sfx.play('rotate');
      refresh();
    },
    soft: () => {
      if (!reducedMotion && game.current?.id === PLANE) return;
      run(() => game.softDrop());
    },
    hard: () => run(() => game.hardDrop()),
    hold: () => {
      game.holdPiece();
      refresh();
    },
    pause: () => togglePause(),
    confirm,
  },
  () => (acting() || countingDown() ? 'paused' : game.status),
  touch,
  well,
);

pauseButton.addEventListener('click', () => togglePause());
action.addEventListener('click', () => confirm());
homeButton.addEventListener('click', () => goHome());
homePlay.addEventListener('click', () => playFromHome());
nextButton.addEventListener('click', () => playNext());
tabClassic.addEventListener('click', () => setHomeMode('classic'));
tabChallenge.addEventListener('click', () => setHomeMode('challenge'));
tabRise.addEventListener('click', () => setHomeMode('rise'));
muteHome.addEventListener('click', () => toggleMute());
mutePlay.addEventListener('click', () => toggleMute());
window.addEventListener('pointerdown', () => sfx.unlock());
window.addEventListener('keydown', () => sfx.unlock());
randomInput.checked = randomThemes;
randomInput.addEventListener('change', () => {
  randomThemes = randomInput.checked;
  saveStoredRandom(randomThemes);
});
buildDifficultyCards();
buildThemeCards();
window.addEventListener('resize', () => {
  if (!home.hidden) paintPreviews();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.status === 'running' && !acting() && !countingDown()) togglePause();
});

function planeTouches(): boolean {
  const piece = game.current;
  if (!piece || piece.id !== PLANE) return false;
  return collides(game.grid, { ...piece, y: piece.y + 1 });
}

function advancePlane(dt: number): void {
  const soft = input.softHeld();
  const stepDown = () => {
    if (soft) run(() => game.softDrop());
    else run(() => game.tick());
  };
  if (planeTouches()) {
    stepDown();
    game.planeGlide = 0;
    return;
  }
  const fall = planeFallProgress(game.planeGlide, dt, Math.max(40, game.dropMs), soft);
  if (fall.rows === 0) {
    game.planeGlide = fall.offset;
    return;
  }
  for (let step = 0; step < fall.rows; step += 1) {
    if (game.current?.id !== PLANE || game.status !== 'running' || departing()) {
      game.planeGlide = 0;
      return;
    }
    stepDown();
    if (game.current?.id !== PLANE || game.departure || planeTouches()) {
      if (game.current?.id === PLANE && !game.departure && planeTouches()) stepDown();
      game.planeGlide = 0;
      return;
    }
    if (step === fall.rows - 1) game.planeGlide = fall.offset;
  }
}

function frame(now: number): void {
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  settleMagnet(now);
  settleClear(now);
  const planeLanded = settlePlane(now);
  let intro = false;
  let clockDt = dt;
  if (mode === 'challenge' && countdownStarted !== null) {
    const into = now - countdownStarted;
    const cue = countdownAt(into);
    if (cue.label) {
      presentCountdown(cue.label);
      intro = true;
    } else {
      clockDt = Math.min(dt, Math.max(0, into - countdownDuration()));
      countdownStarted = null;
      hideCountdown();
    }
  }
  if (mode === 'challenge' && challengeResult === null && game.status === 'running' && !acting() && !intro) {
    challengeElapsed = advanceClock(challengeElapsed, challengeDuration, clockDt, false);
    if (challengeVerdict(challengeElapsed, challengeDuration, false) === 'won') finishChallenge('won');
  }
  if (game.status === 'running') game.tickSlow(dt);
  if (mode === 'rise' && game.status === 'running' && !acting() && !intro) {
    survivalMs += dt;
    riseAcc += dt;
    let guard = 0;
    while (guard < 3 && game.status === 'running' && !acting()) {
      const interval = riseInterval(survivalMs);
      if (riseAcc < interval) break;
      riseAcc -= interval;
      guard += 1;
      if (game.pushRise()) {
        endIfOver();
        break;
      }
    }
  }
  if (mode === 'challenge' && (game.status === 'running' || game.status === 'paused' || challengeResult)) refresh();
  if (mode === 'rise' && (game.status === 'running' || game.status === 'paused')) refresh();
  const smoothPlane = !reducedMotion && game.current?.id === PLANE;
  if (game.status === 'running' && !acting() && !intro && !planeLanded && smoothPlane) {
    advancePlane(dt);
    input.sample(dt);
  } else if (game.status === 'running' && !acting() && !intro && !planeLanded) {
    if (game.current?.id !== PLANE) game.planeGlide = 0;
    if (input.softHeld()) gravityAcc = 0;
    else {
      gravityAcc += dt;
      const interval = Math.max(40, game.dropMs);
      while (gravityAcc >= interval && game.status === 'running' && !acting()) {
        gravityAcc -= interval;
        run(() => game.tick());
      }
    }
    input.sample(dt);
  } else if (game.current?.id !== PLANE) {
    game.planeGlide = 0;
  }
  if (flash > 0) flash = Math.max(0, flash - dt / 240);
  if (!home.hidden) paintPreviews();
  paint(now);
  shotAnims = shotAnims.filter(
    (shot) => !planeShotPose(now - shot.started, shot.fromY, shot.toY, reducedMotion).done,
  );
  if (crashAnim && planeCrashPose(now - crashAnim.started, reducedMotion).done) crashAnim = null;
  requestAnimationFrame(frame);
}

titlePlay.addEventListener('click', () => openMenu());
backTitle.addEventListener('click', () => showTitle());
renderTitleLogo(titleLogo);
renderTitleFall(titleFall);
renderMute();
refresh();
titlePlay.focus();
requestAnimationFrame(frame);
