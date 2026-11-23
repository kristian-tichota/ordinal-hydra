import { PENTATONIC, SOUND_ROOT, type Voice } from "../config/sound";

const FADE = 0.006;
const HIGH_PASS = 60;

/** Returns the frequency in Hz of a major pentatonic scale step above the root. */
export function stepHz(step: number): number {
  const n = PENTATONIC.length;
  const octave = Math.floor(step / n);
  const degree = step - octave * n;
  return SOUND_ROOT * 2 ** (octave + PENTATONIC[degree]! / 12);
}

/** Renders a voice at its reference step, normalized to a peak of 1, with silent ends. */
export function render(v: Voice, rate: number): Float32Array<ArrayBuffer> {
  const len = Math.max(1, Math.round(v.length * rate));
  const out = new Float32Array(len);
  const hz = stepHz(v.ref);
  const dt = 1 / rate;
  const lowK = 1 - Math.exp((-2 * Math.PI * v.tone) / rate);
  const highK = Math.exp((-2 * Math.PI * HIGH_PASS) / rate);
  let phase = 0;
  let seed = 0x9e3779b9;
  let lp1 = 0;
  let lp2 = 0;
  let hpIn = 0;
  let hpOut = 0;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const t = i * dt;
    const rise = t < v.attack ? 0.5 - 0.5 * Math.cos((Math.PI * t) / v.attack) : 1;
    const f = hz * (1 + (v.bend - 1) * Math.exp(-t / v.bendTime));
    phase += 2 * Math.PI * f * dt;
    let x = 0;
    for (const [ratio, gain, decay] of v.partials) x += gain * Math.exp(-t / decay) * Math.sin(phase * ratio);
    if (v.noise > 0) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      x += v.noise * Math.exp(-t / v.noiseTime) * (seed / 2147483648 - 1);
    }
    x *= rise;
    lp1 += lowK * (x - lp1);
    lp2 += lowK * (lp1 - lp2);
    hpOut = highK * (hpOut + lp2 - hpIn);
    hpIn = lp2;
    out[i] = hpOut;
    peak = Math.max(peak, Math.abs(hpOut));
  }
  const fade = Math.min(len, Math.round(FADE * rate));
  for (let i = 0; i < fade; i++) out[len - 1 - i]! *= i / fade;
  if (peak > 0) for (let i = 0; i < len; i++) out[i]! /= peak;
  return out;
}
