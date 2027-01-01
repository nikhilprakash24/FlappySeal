/**
 * Every sound in the game, made from simple waves as it plays: no audio files.
 * A sound is a list of notes in SOUNDS, so changing one is changing numbers.
 * docs/SOUND.md explains the fields.
 */

export type Cue = 'up' | 'dive' | 'coin' | 'doubloon' | 'brick' | 'ride' | 'hatch' | 'portal' | 'hurt' | 'death' | 'button' | 'record' | 'level';

interface Note {
  wave: 'square' | 'triangle' | 'sine' | 'noise';
  /** Pitch at the start and the end, in hertz. For noise, the brightest pitch let through. */
  from: number; to: number;
  /** Seconds: when it starts and how long it lasts. */
  at: number; for: number;
  /** Loudness, 0 to 1. */
  vol: number;
}

const run = (wave: Note['wave'], pitches: number[], each: number, vol: number, last = each): Note[] =>
  pitches.map((p, i) => ({ wave, from: p, to: p, at: i * each, for: i === pitches.length - 1 ? last : each, vol }));

export const SOUNDS: Record<Cue, Note[]> = {
  // heard several times a second, so short and quiet
  up: [{ wave: 'triangle', from: 300, to: 520, at: 0, for: 0.07, vol: 0.22 }],
  dive: [{ wave: 'triangle', from: 420, to: 150, at: 0, for: 0.13, vol: 0.26 }, { wave: 'noise', from: 1400, to: 300, at: 0, for: 0.12, vol: 0.1 }],
  coin: [{ wave: 'square', from: 988, to: 988, at: 0, for: 0.05, vol: 0.1 }, { wave: 'square', from: 1319, to: 1319, at: 0.05, for: 0.12, vol: 0.1 }],
  doubloon: run('square', [784, 988, 1175, 1568], 0.06, 0.13, 0.22),
  brick: [{ wave: 'square', from: 220, to: 110, at: 0, for: 0.08, vol: 0.14 }, { wave: 'noise', from: 2600, to: 500, at: 0, for: 0.1, vol: 0.2 }],
  ride: [{ wave: 'sine', from: 330, to: 880, at: 0, for: 0.22, vol: 0.2 }, { wave: 'noise', from: 500, to: 2200, at: 0, for: 0.25, vol: 0.08 }],
  hatch: [{ wave: 'noise', from: 3000, to: 200, at: 0, for: 0.35, vol: 0.3 }, { wave: 'triangle', from: 200, to: 60, at: 0, for: 0.3, vol: 0.35 }],
  portal: [{ wave: 'sine', from: 260, to: 1040, at: 0, for: 0.4, vol: 0.25 }, { wave: 'sine', from: 390, to: 1560, at: 0.05, for: 0.4, vol: 0.14 }],
  hurt: [{ wave: 'square', from: 330, to: 130, at: 0, for: 0.2, vol: 0.18 }],
  death: [{ wave: 'noise', from: 2000, to: 150, at: 0, for: 0.25, vol: 0.28 }, { wave: 'square', from: 392, to: 65, at: 0.05, for: 0.5, vol: 0.16 }],
  button: [{ wave: 'square', from: 660, to: 660, at: 0, for: 0.04, vol: 0.07 }],
  record: run('square', [523, 659, 784, 1047], 0.09, 0.13, 0.35),
  level: run('triangle', [440, 554, 659, 880], 0.08, 0.3, 0.3),
};

/** Coins taken in a row climb this scale, in semitones. */
const CLIMB = [0, 2, 4, 7, 9, 12, 14, 16, 19];

/** Puts one sound on an audio graph. Returns when it ends. */
export function schedule(ctx: BaseAudioContext, out: AudioNode, cue: Cue, when: number, semitones = 0): number {
  const shift = 2 ** (semitones / 12);
  let end = when;
  for (const n of SOUNDS[cue]) {
    const t0 = when + n.at;
    const t1 = t0 + n.for;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(n.vol, t0 + 0.005);              // a few milliseconds of fade at each end stops clicks
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);
    gain.connect(out);
    let source: AudioScheduledSourceNode;
    if (n.wave === 'noise') {
      const s = ctx.createBufferSource();
      s.buffer = hiss(ctx);
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.setValueAtTime(n.from, t0);
      low.frequency.exponentialRampToValueAtTime(n.to, t1);
      s.connect(low).connect(gain);
      source = s;
    } else {
      const o = ctx.createOscillator();
      o.type = n.wave;
      o.frequency.setValueAtTime(n.from * shift, t0);
      o.frequency.exponentialRampToValueAtTime(n.to * shift, t1);
      o.connect(gain);
      source = o;
    }
    source.onended = () => gain.disconnect();
    source.start(t0);
    source.stop(t1);
    end = Math.max(end, t1);
  }
  return end;
}

let noise: AudioBuffer | null = null;
function hiss(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate / 2), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

export class Sound {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private lastCoin = -1;
  private streak = 0;

  constructor(public on: boolean) {}

  /** Browsers allow sound only after a tap or key, so call this from one. Safe to call every time. */
  wake(): void {
    if (!this.on) return;
    try {
      if (!this.ctx) {
        // play along with the player's own music instead of stopping it
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = 'ambient';
        this.ctx = new AudioContext();
        const limit = this.ctx.createDynamicsCompressor();                // several sounds at once never distort
        limit.connect(this.ctx.destination);
        this.out = limit;
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => { /* the next tap tries again */ });
    } catch { /* no audio here: the game stays silent */ }
  }

  sleep(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => { /* already closed */ });
  }

  play(cue: Cue): void {
    if (!this.on || !this.ctx || !this.out || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    let up = 0;
    if (cue === 'coin') {
      this.streak = this.lastCoin >= 0 && now - this.lastCoin < 0.7 ? Math.min(this.streak + 1, CLIMB.length - 1) : 0;
      this.lastCoin = now;
      up = CLIMB[this.streak];
    }
    schedule(this.ctx, this.out, cue, now, up);
  }
}
