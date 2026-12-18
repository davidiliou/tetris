export type Cue =
  | 'rotate'
  | 'lock'
  | 'clear1'
  | 'clear2'
  | 'clear3'
  | 'tetris'
  | 'shot'
  | 'bomb'
  | 'crash'
  | 'hourglass'
  | 'magnet'
  | 'tick'
  | 'go'
  | 'over';

/** Hauteurs distinctes, pour vérifier la montée 1 < 2 < 3 et le Tetris à part. */
export function cueNotes(cue: Cue): number[] {
  switch (cue) {
    case 'rotate':
      return [660];
    case 'lock':
      return [196];
    case 'clear1':
      return [523];
    case 'clear2':
      return [659];
    case 'clear3':
      return [784];
    case 'tetris':
      return [880, 1175];
    case 'shot':
      return [880, 1320];
    case 'bomb':
      return [140, 90, 60];
    case 'crash':
      return [220, 110, 55];
    case 'hourglass':
      return [392, 494, 587];
    case 'magnet':
      return [330, 247, 196];
    case 'tick':
      return [740];
    case 'go':
      return [523, 784];
    case 'over':
      return [392, 330, 262, 196];
    default:
      return [440];
  }
}

export function lineClearCue(lines: number): Cue {
  if (lines >= 4) return 'tetris';
  if (lines === 3) return 'clear3';
  if (lines === 2) return 'clear2';
  return 'clear1';
}

export function parseMuted(raw: string | null): boolean {
  return raw === '1';
}

type AudioCtor = typeof AudioContext;

function audioCtor(): AudioCtor | null {
  const scope = globalThis as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

function waveFor(cue: Cue): OscillatorType {
  if (cue === 'bomb' || cue === 'crash' || cue === 'over') return 'sawtooth';
  if (cue === 'hourglass' || cue === 'magnet') return 'triangle';
  return 'square';
}

/** Synthèse chiptune. Sans AudioContext (tests, navigateur ancien), les appels ne font rien. */
export class Sfx {
  muted: boolean;
  private ctx: AudioContext | null = null;

  constructor(muted = false) {
    this.muted = muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  unlock(): void {
    const Ctx = audioCtor();
    if (!Ctx) return;
    if (!this.ctx) {
      try {
        this.ctx = new Ctx();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(cue: Cue): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const notes = cueNotes(cue);
    const type = waveFor(cue);
    const now = ctx.currentTime;
    const dur = cue === 'bomb' || cue === 'crash' || cue === 'over' ? 0.22 : 0.08;
    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const start = now + index * 0.07;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.07, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }
}
