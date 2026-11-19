// Pure ES JavaScript procedural Web Audio synthesizer, haptics, and burst particle factory

/** @type {AudioContext | null} */
let sharedAudioCtx = null;

/**
 * Lazily retrieves or initializes the Web Audio API context.
 * Returns null gracefully when running in headless/SSR or blocked environments.
 * @returns {AudioContext | null}
 */
function getAudioContext() {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      /** @type {typeof AudioContext | undefined} */ (
        /** @type {Record<string, unknown>} */ (window).webkitAudioContext
      );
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

/**
 * Schedules a single oscillator tone with clean attack/release envelope.
 * @param {AudioContext} ctx
 * @param {number} freqStart
 * @param {number} freqEnd
 * @param {number} startOffsetSec
 * @param {number} durationSec
 * @param {OscillatorType} type
 * @param {number} peakGain
 */
function scheduleTone(
  ctx,
  freqStart,
  freqEnd,
  startOffsetSec,
  durationSec,
  type,
  peakGain
) {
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

/**
 * Plays a light upward chirp when picking up a block piece.
 * @param {boolean} [muted=false]
 */
export function playPickupSound(muted = false) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    scheduleTone(ctx, 420, 620, 0, 0.065, 'triangle', 0.08);
  } catch {
    // Ignore audio scheduling errors in restricted contexts
  }
}

/**
 * Plays a crisp tactile click/thud when placing a block on the 8x8 grid.
 * @param {boolean} [muted=false]
 */
export function playPlaceSound(muted = false) {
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

/**
 * Plays an ascending celebratory harmonic chord scaled by cleared lines and combo streak.
 * @param {number} [linesCleared=1]
 * @param {number} [combo=1]
 * @param {boolean} [muted=false]
 */
export function playClearSound(linesCleared = 1, combo = 1, muted = false) {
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
    // Warm sub shimmer
    scheduleTone(ctx, 261.63 * pitchMult, 261.63 * pitchMult, 0, 0.24, 'sine', 0.09);
  } catch {
    // Ignore audio errors
  }
}

/**
 * Plays a punchy 3x3 bomb detonation sweep and noise burst.
 * @param {boolean} [muted=false]
 */
export function playBombSound(muted = false) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    scheduleTone(ctx, 180, 38, 0, 0.28, 'sawtooth', 0.13);
    scheduleTone(ctx, 120, 32, 0.01, 0.3, 'sine', 0.18);

    // Filtered noise burst for crunch
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.22);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  } catch {
    // Ignore audio errors
  }
}

/**
 * Plays a soft descending minor cadence on game over.
 * @param {boolean} [muted=false]
 */
export function playGameOverSound(muted = false) {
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

/**
 * Triggers device vibration feedback if supported by the browser/device.
 * @param {number | number[]} [pattern=15]
 */
export function triggerHaptic(pattern = 15) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported vibration errors
  }
}

let particleUid = 0;

/**
 * @typedef {Object} BurstParticle
 * @property {string} id
 * @property {number} row
 * @property {number} col
 * @property {string} colorHex
 * @property {number} dx
 * @property {number} dy
 * @property {number} size
 * @property {number} angle
 * @property {number} durationMs
 * @property {number} delayMs
 */

/**
 * Generates radial burst particle descriptors for a cleared grid cell.
 * @param {number} row
 * @param {number} col
 * @param {string} [colorHex='#10b981']
 * @returns {BurstParticle[]}
 */
export function createBurstParticles(row, col, colorHex = '#10b981') {
  const count = 8;
  /** @type {BurstParticle[]} */
  const particles = [];

  for (let i = 0; i < count; i += 1) {
    particleUid += 1;
    const baseAngle = (Math.PI * 2 * i) / count;
    const jitterAngle = baseAngle + (Math.random() - 0.5) * 0.45;
    const distance = 22 + Math.random() * 26;

    particles.push({
      id: `pt-${row}-${col}-${particleUid}`,
      row,
      col,
      colorHex,
      dx: Math.round(Math.cos(jitterAngle) * distance),
      dy: Math.round(Math.sin(jitterAngle) * distance),
      size: Math.round(4 + Math.random() * 5),
      angle: Math.round((jitterAngle * 180) / Math.PI),
      durationMs: Math.round(420 + Math.random() * 200),
      delayMs: Math.round(Math.random() * 45),
    });
  }

  return particles;
}
