import type { Status } from './game/types';

type HoldDir = 'left' | 'right' | 'down';
type Source = 'keyboard' | 'pointer';

export interface InputHandlers {
  left: () => void;
  right: () => void;
  rotate: () => void;
  soft: () => void;
  hard: () => void;
  hold: () => void;
  pause: () => void;
  confirm: () => void;
}

interface DirState {
  keyboard: boolean;
  pointer: boolean;
  time: number;
  phase: 'idle' | 'delay' | 'repeat';
}

const INITIAL_DELAY: Record<HoldDir, number> = { left: 150, right: 150, down: 45 };
const REPEAT_MS: Record<HoldDir, number> = { left: 40, right: 40, down: 45 };

function freshDir(): DirState {
  return { keyboard: false, pointer: false, time: 0, phase: 'idle' };
}

export interface InputController {
  sample(dt: number): void;
  reset(): void;
  softHeld(): boolean;
  destroy(): void;
}

export function attachInput(
  handlers: InputHandlers,
  getStatus: () => Status,
  touchRoot: HTMLElement,
): InputController {
  const dirs: Record<HoldDir, DirState> = {
    left: freshDir(),
    right: freshDir(),
    down: freshDir(),
  };
  const pointers = new Map<number, HoldDir>();

  const fire = (dir: HoldDir) => {
    if (getStatus() !== 'running') return;
    if (dir === 'left') handlers.left();
    else if (dir === 'right') handlers.right();
    else handlers.soft();
  };

  const setSource = (dir: HoldDir, source: Source, down: boolean) => {
    const state = dirs[dir];
    const was = state.keyboard || state.pointer;
    state[source] = down;
    const now = state.keyboard || state.pointer;
    if (now && !was) {
      state.time = 0;
      state.phase = 'delay';
      fire(dir);
    } else if (!now) {
      state.time = 0;
      state.phase = 'idle';
    }
  };

  const reset = () => {
    (Object.keys(dirs) as HoldDir[]).forEach((dir) => {
      dirs[dir] = freshDir();
    });
    pointers.clear();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('#home, #title, #overlay-home, #overlay-next')) {
      const input = target instanceof HTMLInputElement ? target : null;
      const nativeField = input?.type === 'checkbox' || input?.type === 'radio';
      if (nativeField && (event.code === 'Space' || event.code.startsWith('Arrow'))) return;
      if (target.closest('button')) return;
      if ((event.code === 'Enter' || event.code === 'Space') && getStatus() !== 'running') {
        event.preventDefault();
        handlers.confirm();
      }
      return;
    }
    const swallow = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(event.code);
    if (swallow) event.preventDefault();
    if (event.repeat) return;

    if (event.code === 'KeyP') {
      handlers.pause();
      return;
    }
    if (event.code === 'Enter') {
      if (getStatus() !== 'running') {
        event.preventDefault();
        handlers.confirm();
      }
      return;
    }
    if (event.code === 'Space' && getStatus() !== 'running') {
      handlers.confirm();
      return;
    }
    if (getStatus() !== 'running') return;

    if (event.code === 'ArrowLeft') setSource('left', 'keyboard', true);
    else if (event.code === 'ArrowRight') setSource('right', 'keyboard', true);
    else if (event.code === 'ArrowDown') setSource('down', 'keyboard', true);
    else if (event.code === 'ArrowUp') handlers.rotate();
    else if (event.code === 'Space') handlers.hard();
    else if (event.code === 'KeyC') handlers.hold();
  };

  const onKeyUp = (event: KeyboardEvent) => {
    if (event.code === 'ArrowLeft') setSource('left', 'keyboard', false);
    else if (event.code === 'ArrowRight') setSource('right', 'keyboard', false);
    else if (event.code === 'ArrowDown') setSource('down', 'keyboard', false);
  };

  const buttonOf = (event: Event): HTMLButtonElement | null => {
    if (!(event.target instanceof Element)) return null;
    const button = event.target.closest('button');
    if (!(button instanceof HTMLButtonElement) || !touchRoot.contains(button)) return null;
    return button;
  };

  const releasePointer = (pointerId: number) => {
    const dir = pointers.get(pointerId);
    pointers.delete(pointerId);
    if (!dir) return;
    const stillHeld = [...pointers.values()].includes(dir);
    if (!stillHeld) setSource(dir, 'pointer', false);
  };

  const onPointerDown = (event: PointerEvent) => {
    const button = buttonOf(event);
    if (!button) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    const action = button.dataset.action;
    if (action === 'left' || action === 'right' || action === 'down') {
      pointers.set(event.pointerId, action);
      if (getStatus() === 'running') setSource(action, 'pointer', true);
      return;
    }
    if (getStatus() !== 'running' && action !== 'pause') return;
    if (action === 'rotate') handlers.rotate();
    else if (action === 'hard') handlers.hard();
    else if (action === 'hold') handlers.hold();
    else if (action === 'pause') handlers.pause();
  };

  const onPointerUp = (event: PointerEvent) => releasePointer(event.pointerId);

  const onBlur = () => reset();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  touchRoot.addEventListener('pointerdown', onPointerDown);
  touchRoot.addEventListener('pointerup', onPointerUp);
  touchRoot.addEventListener('pointercancel', onPointerUp);
  touchRoot.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    softHeld() {
      return dirs.down.keyboard || dirs.down.pointer;
    },
    sample(dt: number) {
      if (getStatus() !== 'running') return;
      const advance = (dir: HoldDir) => {
        const state = dirs[dir];
        if (!state.keyboard && !state.pointer) return;
        state.time += dt;
        const limit = state.phase === 'repeat' ? REPEAT_MS[dir] : INITIAL_DELAY[dir];
        if (state.time >= limit) {
          state.time = 0;
          state.phase = 'repeat';
          fire(dir);
        }
      };
      if (dirs.left.keyboard || dirs.left.pointer) {
        if (!(dirs.right.keyboard || dirs.right.pointer)) advance('left');
      } else if (dirs.right.keyboard || dirs.right.pointer) {
        advance('right');
      }
      advance('down');
    },
    reset,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      touchRoot.removeEventListener('pointerdown', onPointerDown);
      touchRoot.removeEventListener('pointerup', onPointerUp);
      touchRoot.removeEventListener('pointercancel', onPointerUp);
    },
  };
}
