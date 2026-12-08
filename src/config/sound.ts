import type { RuleId } from "./arena";

export type VoiceId = "pop" | "bell" | "knock" | "tick" | "breath" | "type";

export interface Voice {
  /** Sine partials as frequency ratio, gain, and decay time in seconds. */
  readonly partials: readonly (readonly [number, number, number])[];
  readonly attack: number;
  readonly length: number;
  /** Start pitch as a ratio of the end pitch, approached with time constant `bendTime`. */
  readonly bend: number;
  readonly bendTime: number;
  readonly noise: number;
  readonly noiseTime: number;
  readonly tone: number;
  readonly gain: number;
  readonly ref: number;
}

export const VOICES: Readonly<Record<VoiceId, Voice>> = {
  pop: { partials: [[1, 1, 0.07], [2, 0.16, 0.03], [3, 0.04, 0.018]], attack: 0.003, length: 0.22, bend: 0.72, bendTime: 0.02, noise: 0, noiseTime: 0, tone: 2400, gain: 0.5, ref: 6 },
  bell: { partials: [[1, 1, 0.55], [2, 0.26, 0.28], [3, 0.08, 0.15], [4.2, 0.04, 0.07]], attack: 0.004, length: 1.4, bend: 1, bendTime: 0.01, noise: 0, noiseTime: 0, tone: 4200, gain: 0.3, ref: 10 },
  knock: { partials: [[1, 1, 0.05], [2.4, 0.32, 0.024], [4.1, 0.08, 0.012]], attack: 0.002, length: 0.16, bend: 1.25, bendTime: 0.012, noise: 0.22, noiseTime: 0.008, tone: 1800, gain: 0.55, ref: 2 },
  tick: { partials: [[1, 1, 0.014], [2.7, 0.28, 0.008]], attack: 0.001, length: 0.05, bend: 1, bendTime: 0.01, noise: 0.12, noiseTime: 0.004, tone: 4000, gain: 0.2, ref: 14 },
  breath: { partials: [], attack: 0.03, length: 0.34, bend: 1, bendTime: 0.01, noise: 1, noiseTime: 0.1, tone: 1300, gain: 0.22, ref: 2 },
  type: { partials: [[1, 1, 0.018], [2.2, 0.22, 0.009]], attack: 0.0015, length: 0.048, bend: 1.12, bendTime: 0.006, noise: 0.36, noiseTime: 0.006, tone: 2200, gain: 0.14, ref: 6 },
};

/** Pitch of scale step 0 in Hz; steps walk a major pentatonic scale. */
export const SOUND_ROOT = 196;
export const PENTATONIC: readonly number[] = [0, 2, 4, 7, 9];

/** One note of a cue: voice, scale step, gain, and delay in seconds. */
export type Note = readonly [VoiceId, number, number, number];

export const CUES = {
  tick: [["tick", 14, 0.75, 0]],
  type: [["type", 6, 0.65, 0]],
  poke: [["pop", 7, 0.5, 0]],
  cut: [["pop", 6, 0.75, 0]],
  grow: [["pop", 8, 0.28, 0]],
  fall: [["pop", 3, 0.7, 0]],
  count: [["pop", 8, 0.26, 0]],
  restore: [["pop", 5, 0.45, 0], ["pop", 7, 0.4, 0.06]],
  strike: [["knock", 2, 0.8, 0]],
  drip: [["pop", 12, 0.6, 0]],
  sear: [["breath", 0, 0.7, 0], ["pop", 4, 0.35, 0.03]],
  note: [["bell", 9, 0.45, 0], ["bell", 7, 0.4, 0.22]],
  arrow: [["breath", 5, 0.4, 0], ["knock", 8, 0.45, 0.07]],
  warp: [["pop", 6, 0.5, 0], ["pop", 9, 0.42, 0.08], ["pop", 11, 0.34, 0.16]],
  ward: [["bell", 14, 0.4, 0]],
  weigh: [["bell", 4, 0.42, 0], ["knock", 6, 0.45, 0.14]],
  goal: [["bell", 10, 0.45, 0]],
  win: [["bell", 7, 0.5, 0], ["bell", 9, 0.45, 0.11], ["bell", 12, 0.45, 0.22]],
  miss: [["pop", 4, 0.5, 0], ["pop", 2, 0.45, 0.18]],
  markup: [["pop", 8, 0.55, 0], ["pop", 6, 0.5, 0.05], ["pop", 4, 0.45, 0.1], ["bell", 9, 0.3, 0.15]],
  rise: [["bell", 7, 0.45, 0], ["bell", 10, 0.45, 0.13]],
  bloom: [["breath", 2, 0.3, 0], ["bell", 5, 0.42, 0], ["bell", 7, 0.42, 0.09], ["bell", 9, 0.42, 0.18], ["bell", 12, 0.42, 0.27]],
  toss: [["breath", 3, 0.9, 0]],
  catch: [["pop", 8, 0.32, 0]],
  bounce: [["knock", 1, 0.5, 0]],
  bubble: [["pop", 9, 0.3, 0]],
} as const satisfies Record<string, readonly Note[]>;

export type Cue = keyof typeof CUES;

export const ABILITY_CUES: Readonly<Record<RuleId, Cue>> = { blood: "drip", lull: "note", volley: "arrow", torch: "sear", hubris: "weigh" };

export const TOAST_CUES: Readonly<Record<string, Cue>> = { shift: "rise", boost: "rise", collapse: "bloom", singularity: "bloom", manifold: "bloom" };

export const SOUND = {
  /** Master gain per Sound setting. */
  levels: [0, 0.18, 0.32, 0.55],
  names: ["Off", "Low", "Medium", "High"],
  /** Level that a sound switch turns on before any level was chosen. */
  on: 2,
  /** Shortest time in seconds between two plays of one cue. */
  gap: 0.035,
  countGap: 0.06,
  voices: 24,
  pan: 0.3,
} as const;
