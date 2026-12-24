// All sounds are made in code with the browser's built-in synthesizer
// (Web Audio), so there are no sound files to download or license.
//
// iPads and iPhones keep audio silent until the player's first tap.
// main.ts calls unlockAudio() on the first touch to switch it on.

import { getMuted, setMuted } from './prefs';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = getMuted();

const MASTER_VOLUME = 0.55;

export function unlockAudio(): void {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.22;
    musicBus.connect(master);
    // One second of random "static", reused for splats and whooshes.
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  muted = !muted;
  setMuted(muted);
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime, 0.02);
  return muted;
}

// ---------- building blocks ----------

/** A single beep that slides from one pitch to another. */
function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.3, delay = 0, dest?: AudioNode): void {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(dest ?? master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A burst of filtered static — the "shhh" in a splat or whoosh. */
function noise(dur: number, vol: number, filter: BiquadFilterType, f0: number, f1: number, delay = 0): void {
  if (!ctx || !master || !noiseBuffer) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(f0, t);
  biquad.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(biquad).connect(gain).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// ---------- sound effects ----------

export const sfx = {
  click() {
    tone('sine', 880, 1320, 0.07, 0.18);
  },
  throw() {
    noise(0.12, 0.18, 'bandpass', 2500, 900);
    tone('triangle', 520, 300, 0.08, 0.06);
  },
  splat() {
    noise(0.22, 0.45, 'lowpass', 1800, 200);
    tone('sine', 220, 60, 0.18, 0.4);
    tone('square', 900 + Math.random() * 300, 1500, 0.06, 0.05, 0.02);
  },
  bonk() {
    // a big goo got hit but isn't splatted yet
    tone('square', 300, 180, 0.09, 0.12);
    noise(0.08, 0.2, 'lowpass', 1200, 400);
  },
  combo(level: number) {
    const base = 72 + Math.min(level, 8) * 2;
    [0, 4, 7].forEach((step, i) => tone('triangle', midi(base + step), midi(base + step), 0.1, 0.16, i * 0.05));
  },
  hurt() {
    tone('square', 240, 90, 0.35, 0.2);
    noise(0.3, 0.3, 'lowpass', 800, 120);
  },
  wave() {
    [60, 64, 67, 72].forEach((n, i) => tone('triangle', midi(n), midi(n), 0.16, 0.2, i * 0.09));
  },
  gameOver() {
    [67, 64, 60, 55].forEach((n, i) => tone('triangle', midi(n), midi(n) * 0.98, 0.28, 0.2, i * 0.18));
  },
  saved() {
    [72, 76, 79, 84, 88].forEach((n, i) => tone('sine', midi(n), midi(n), 0.14, 0.18, i * 0.07));
  },
  powerUp() {
    // a quick rising sparkle
    [76, 79, 83, 88].forEach((n, i) => tone('square', midi(n), midi(n + 2), 0.08, 0.1, i * 0.05));
  },
  freeze() {
    noise(0.5, 0.25, 'highpass', 3000, 8000);
    [91, 88, 84].forEach((n, i) => tone('sine', midi(n), midi(n), 0.2, 0.12, i * 0.06));
  },
  bossAppear() {
    // a deep grumbly "uh-oh"
    tone('sawtooth', 110, 55, 0.7, 0.22);
    tone('square', 82, 41, 0.9, 0.12, 0.15);
    noise(0.8, 0.2, 'lowpass', 400, 80);
  },
  bossHit() {
    tone('square', 180, 110, 0.12, 0.16);
    noise(0.15, 0.3, 'lowpass', 900, 200);
  },
  bossDefeated() {
    noise(0.7, 0.5, 'lowpass', 2000, 100);
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone('triangle', midi(n), midi(n), 0.18, 0.2, 0.2 + i * 0.08));
  },
  boom() {
    noise(0.55, 0.6, 'lowpass', 1400, 70);
    tone('sine', 130, 32, 0.5, 0.5);
  },
  clang() {
    // bucket knocked off
    tone('square', 1250, 1100, 0.18, 0.08);
    tone('triangle', 1870, 1700, 0.25, 0.12);
  },
  avalanche() {
    noise(1.6, 0.6, 'lowpass', 300, 1100);
    tone('sawtooth', 50, 90, 1.4, 0.18);
  },
  ready() {
    [79, 84, 88, 91].forEach((n, i) => tone('triangle', midi(n), midi(n), 0.12, 0.16, i * 0.06));
  },
  pick() {
    [67, 74, 79, 83, 86].forEach((n, i) => tone('triangle', midi(n), midi(n), 0.16, 0.18, i * 0.06));
  },
  bark() {
    tone('sawtooth', 620, 340, 0.09, 0.12);
    tone('square', 480, 260, 0.08, 0.05, 0.02);
  },
  ice() {
    noise(0.18, 0.25, 'highpass', 2500, 5000);
    tone('triangle', 1600, 900, 0.12, 0.12);
  },
  coin() {
    tone('square', 988, 988, 0.05, 0.06);
    tone('square', 1319, 1319, 0.14, 0.06, 0.05);
  },
  jump() {
    tone('square', 260, 620, 0.16, 0.08);
  },
  duck() {
    noise(0.2, 0.16, 'bandpass', 900, 300);
  },
  stomp() {
    tone('sine', 420, 120, 0.12, 0.35);
    noise(0.15, 0.3, 'lowpass', 1500, 300);
  },
  warn() {
    tone('square', 700, 700, 0.07, 0.07);
    tone('square', 700, 700, 0.07, 0.07, 0.11);
  },
  pop() {
    tone('sine', 300, 900, 0.1, 0.25);
  },
  golden() {
    [84, 88, 91, 96, 91, 96].forEach((n, i) => tone('sine', midi(n), midi(n), 0.1, 0.16, i * 0.07));
  },
  newWorld() {
    [67, 72, 76, 79, 84].forEach((n, i) => tone('triangle', midi(n), midi(n), 0.22, 0.18, i * 0.1));
  },
};

// ---------- background music ----------
// A short cheerful loop, scheduled slightly ahead of time so it never stutters
// (the same idea as a print queue: line the next notes up before they're due).

const MELODY = [72, 0, 76, 79, 76, 0, 74, 72, 74, 0, 77, 81, 79, 77, 76, 74, 72, 0, 76, 79, 84, 0, 83, 79, 81, 79, 77, 76, 74, 76, 72, 0];
const BASS = [48, 55, 48, 55, 50, 57, 50, 57, 53, 60, 53, 60, 55, 62, 55, 59];
// Each world plays the tune a little higher or lower; bosses play it faster.
const MOOD = [0, 5, -2, -5];
let shift = 0;
let noteLength = 0.19; // seconds per note

let musicTimer: number | null = null;
let nextTime = 0;
let step = 0;

function scheduleMusic(): void {
  if (!ctx || !musicBus) return;
  while (nextTime < ctx.currentTime + 0.3) {
    const delay = Math.max(0, nextTime - ctx.currentTime);
    const m = MELODY[step % MELODY.length];
    if (m) tone('square', midi(m + shift), midi(m + shift), noteLength * 0.9, 0.12, delay, musicBus);
    if (step % 2 === 0) {
      const b = BASS[(step / 2) % BASS.length];
      tone('triangle', midi(b + shift), midi(b + shift), noteLength * 1.8, 0.35, delay, musicBus);
    }
    nextTime += noteLength;
    step++;
  }
}

export const music = {
  setMood(world: number, boss: boolean, level = 0) {
    shift = MOOD[world % MOOD.length];
    noteLength = boss ? 0.15 : 0.19 - Math.min(0.045, level * 0.005); // later levels: faster tune
  },
  start() {
    if (musicTimer !== null || !ctx) return;
    step = 0;
    nextTime = ctx.currentTime + 0.1;
    musicTimer = window.setInterval(scheduleMusic, 60);
  },
  stop() {
    if (musicTimer !== null) window.clearInterval(musicTimer);
    musicTimer = null;
  },
};
