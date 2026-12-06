'use client';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.04); // 40ms reusable noise buffer
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const direct = window.localStorage.getItem('electrohub-sound-enabled');
    if (direct === 'false') return false;
    if (direct === 'true') return true;
    const prefsRaw = window.localStorage.getItem('electrohub-preferences-v1');
    if (prefsRaw) {
      const prefs = JSON.parse(prefsRaw) as { soundEnabled?: boolean };
      if (typeof prefs.soundEnabled === 'boolean') return prefs.soundEnabled;
    }
  } catch {
    // Ignore storage errors
  }
  return true;
}

export function setSoundEnabledStorage(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('electrohub-sound-enabled', String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function playNoiseTransient(
  ctx: AudioContext,
  duration: number,
  filterType: BiquadFilterType,
  filterFreq: number,
  q: number,
  gainPeak: number,
  delay = 0
): void {
  const start = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, start);
  filter.Q.setValueAtTime(q, start);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  src.start(start);
  src.stop(start + duration + 0.004);
}

function playImpulse(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0
): void {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(30, freqEnd),
    start + duration
  );

  gain.gain.setValueAtTime(gainPeak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.004);
}

/** Ultra-crisp 14ms mechanical switch click */
export function playClick(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playNoiseTransient(ctx, 0.012, 'highpass', 2400, 1.2, 0.09);
    playImpulse(ctx, 1550, 380, 0.014, 'triangle', 0.075);
  } catch {
    // Ignore audio errors
  }
}

/** Snappy 22ms upward haptic pop for upvotes */
export function playUpvote(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playNoiseTransient(ctx, 0.01, 'bandpass', 2800, 1.5, 0.065);
    playImpulse(ctx, 640, 1180, 0.022, 'triangle', 0.08);
  } catch {
    // Ignore audio errors
  }
}

/** Dry 12ms trackpad micro-tick for tabs & filters */
export function playTabSwitch(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playNoiseTransient(ctx, 0.01, 'bandpass', 2200, 1.8, 0.055);
    playImpulse(ctx, 980, 520, 0.012, 'sine', 0.045);
  } catch {
    // Ignore audio errors
  }
}

/** Crisp percussive double-click confirmation (zero syrupy tail) */
export function playSuccess(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playNoiseTransient(ctx, 0.01, 'highpass', 2600, 1.1, 0.065, 0);
    playImpulse(ctx, 880, 520, 0.016, 'triangle', 0.065, 0);
    playNoiseTransient(ctx, 0.012, 'highpass', 3100, 1.1, 0.075, 0.036);
    playImpulse(ctx, 1320, 760, 0.02, 'triangle', 0.075, 0.036);
  } catch {
    // Ignore audio errors
  }
}

/** Dry muted low thud for auth gate / errors */
export function playError(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playNoiseTransient(ctx, 0.018, 'lowpass', 650, 1.0, 0.07);
    playImpulse(ctx, 210, 105, 0.026, 'triangle', 0.085);
  } catch {
    // Ignore audio errors
  }
}
