// Procedural audio synthesizer (Web Audio API when available, safe no-op fallback on native) and burst particle factory

interface MinimalAudioParam {
  setValueAtTime(value: number, startTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
}

interface MinimalOscillator {
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  frequency: MinimalAudioParam;
  connect(dest: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

interface MinimalGainNode {
  gain: MinimalAudioParam;
  connect(dest: unknown): void;
}

interface MinimalAudioContext {
  currentTime: number;
  state: string;
  destination: unknown;
  resume(): Promise<void>;
  createOscillator(): MinimalOscillator;
  createGain(): MinimalGainNode;
}

type AudioContextConstructor = new () => MinimalAudioContext;

let sharedAudioCtx: MinimalAudioContext | null = null;

function getAudioContext(): MinimalAudioContext | null {
  try {
    const g = globalThis as unknown as {
      AudioContext?: AudioContextConstructor;
      webkitAudioContext?: AudioContextConstructor;
    };
    const AudioCtx = g.AudioContext || g.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: MinimalAudioContext,
  freqStart: number,
  freqEnd: number,
  startOffsetSec: number,
  durationSec: number,
  type: 'sine' | 'square' | 'sawtooth' | 'triangle',
  peakGain: number
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.014, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playPickupSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    scheduleTone(ctx, 420, 620, 0, 0.065, 'triangle', 0.08);
  } catch {
    // Ignore audio scheduling errors
  }
}

export function playPlaceSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    scheduleTone(ctx, 210, 115, 0, 0.085, 'sine', 0.14);
    scheduleTone(ctx, 540, 480, 0.005, 0.055, 'triangle', 0.06);
  } catch {
    // Ignore audio errors
  }
}

export function playClearSound(linesCleared = 1, combo = 1, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const semitoneShift = Math.min(12, Math.max(0, combo - 1) * 2);
    const pitchMult = Math.pow(2, semitoneShift / 12);
    const baseNotes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    const chordSize = Math.min(baseNotes.length, Math.max(2, linesCleared + 1));

    for (let i = 0; i < chordSize; i += 1) {
      const freq = baseNotes[i] * pitchMult;
      scheduleTone(ctx, freq, freq * 1.02, i * 0.045, 0.22, 'triangle', 0.11);
    }
    scheduleTone(ctx, 261.63 * pitchMult, 261.63 * pitchMult, 0, 0.24, 'sine', 0.09);
  } catch {
    // Ignore audio errors
  }
}

export function playBombSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    scheduleTone(ctx, 180, 38, 0, 0.28, 'sawtooth', 0.13);
    scheduleTone(ctx, 120, 32, 0.01, 0.3, 'sine', 0.18);
  } catch {
    // Ignore audio errors
  }
}

export function playGameOverSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const notes = [440, 349.23, 293.66, 220];
    notes.forEach((freq, idx) => {
      scheduleTone(ctx, freq, freq * 0.96, idx * 0.11, 0.24, 'triangle', 0.09);
    });
  } catch {
    // Ignore audio errors
  }
}

export interface BurstParticle {
  id: string;
  row: number;
  col: number;
  colorHex: string;
  dx: number;
  dy: number;
  size: number;
}

let particleUid = 0;

export function createBurstParticles(
  row: number,
  col: number,
  colorHex = '#10b981'
): BurstParticle[] {
  const count = 5;
  const particles: BurstParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    particleUid += 1;
    const baseAngle = (Math.PI * 2 * i) / count;
    const jitterAngle = baseAngle + (Math.random() - 0.5) * 0.45;
    const distance = 16 + Math.random() * 18;

    particles.push({
      id: `mpt-${row}-${col}-${particleUid}`,
      row,
      col,
      colorHex,
      dx: Math.round(Math.cos(jitterAngle) * distance),
      dy: Math.round(Math.sin(jitterAngle) * distance),
      size: Math.round(4 + Math.random() * 4),
    });
  }

  return particles;
}
