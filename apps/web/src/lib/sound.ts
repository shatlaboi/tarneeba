import { useSettings } from '../state/settings';

/**
 * Every sound is synthesised, so there are no audio files to download or license.
 * Browsers only allow audio after a touch; `unlock` is called on the first one.
 */
let ctx: AudioContext | null = null;
let master: GainNode;
let noise: AudioBuffer;

export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
}

const ready = () => ctx !== null && ctx.state === 'running' && useSettings.getState().sound;

function brush(at: number, freq: number, q: number, length: number, volume: number) {
  const src = ctx!.createBufferSource();
  src.buffer = noise;
  const filter = ctx!.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, at);
  filter.frequency.exponentialRampToValueAtTime(freq * 0.45, at + length);
  filter.Q.value = q;
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  src.connect(filter).connect(gain).connect(master);
  src.start(at, Math.random() * 0.15, length + 0.02);
}

function thump(at: number, from: number, to: number, length: number, volume: number) {
  const osc = ctx!.createOscillator();
  const gain = ctx!.createGain();
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + length);
}

/** A plucked string: a bright attack that mellows as it rings. */
function pluck(at: number, freq: number, volume = 0.22, length = 0.9) {
  const osc = ctx!.createOscillator();
  const filter = ctx!.createBiquadFilter();
  const gain = ctx!.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = freq;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq * 7, at);
  filter.frequency.exponentialRampToValueAtTime(freq * 1.4, at + length * 0.5);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(filter).connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + length);
}

// Notes of maqam Hijaz on D.
const D = 293.66;
const HIJAZ = [D, D * 1.0595, D * 1.2599, D * 1.3348, D * 1.4983, D * 1.5874, D * 1.7818, D * 2];

export const sfx = {
  deal() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    for (let i = 0; i < 26; i++) brush(t + i * 0.062, 3400 + Math.random() * 900, 1.1, 0.07, 0.16);
  },
  play() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    brush(t, 2600, 0.8, 0.11, 0.3);
    thump(t + 0.09, 190, 70, 0.12, 0.4);
    brush(t + 0.09, 1200, 0.7, 0.05, 0.4);
  },
  collect() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    for (let i = 0; i < 3; i++) brush(t + i * 0.045, 2100, 0.8, 0.12, 0.18);
  },
  turn() {
    if (!ready()) return;
    pluck(ctx!.currentTime, HIJAZ[4], 0.13, 0.5);
  },
  bid() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    thump(t, 420, 180, 0.07, 0.45);
    thump(t + 0.09, 380, 160, 0.08, 0.35);
  },
  pass() {
    if (ready()) thump(ctx!.currentTime, 240, 120, 0.1, 0.3);
  },
  trump() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [0, 2, 4].forEach((n, i) => pluck(t + i * 0.09, HIJAZ[n], 0.18));
  },
  no() {
    if (ready()) thump(ctx!.currentTime, 150, 95, 0.16, 0.4);
  },
  good() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [3, 4, 5, 7].forEach((n, i) => pluck(t + i * 0.1, HIJAZ[n], 0.18, 1));
  },
  bad() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [4, 3, 1, 0].forEach((n, i) => pluck(t + i * 0.14, HIJAZ[n] / 2, 0.2, 0.9));
  },
  win() {
    if (!ready()) return;
    const t = ctx!.currentTime;
    [0, 1, 2, 3, 4, 5, 6, 7, 5, 7].forEach((n, i) => pluck(t + i * 0.12, HIJAZ[n], 0.2, 1.3));
    [0, 4, 8].forEach((i) => thump(t + i * 0.12, 160, 60, 0.25, 0.5));
  },
  pop() {
    if (ready()) thump(ctx!.currentTime, 500, 900, 0.07, 0.18);
  },
};

export function buzz(pattern: number | number[]) {
  try {
    if (useSettings.getState().vibration) navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}
