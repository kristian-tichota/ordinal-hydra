export const SOLARIZED = {
  base03: 0x002b36,
  base02: 0x073642,
  base01: 0x586e75,
  base00: 0x657b83,
  base0: 0x839496,
  base1: 0x93a1a1,
  base2: 0xeee8d5,
  base3: 0xfdf6e3,
  yellow: 0xb58900,
  orange: 0xcb4b16,
  red: 0xdc322f,
  magenta: 0xd33682,
  violet: 0x6c71c4,
  blue: 0x268bd2,
  cyan: 0x2aa198,
  green: 0x859900,
} as const;

export const ROLE = {
  hydra: SOLARIZED.cyan,
  currency: SOLARIZED.yellow,
  foe: SOLARIZED.red,
  superFoe: SOLARIZED.magenta,
} as const;

export interface DuelLevelSpec {
  readonly roman: string;
  readonly name: string;
  readonly spanMs: number;
  readonly startMs: number;
  readonly minMs: number;
  readonly decay: number;
  readonly holdBeats: number;
}

export const DUEL_LEVELS: readonly DuelLevelSpec[] = [
  { roman: "I", name: "Strike", spanMs: 5000, startMs: 760, minMs: 240, decay: 0.84, holdBeats: 2 },
  { roman: "II", name: "Sweep", spanMs: 5500, startMs: 460, minMs: 180, decay: 0.85, holdBeats: 1 },
  { roman: "III", name: "Cleave", spanMs: 6000, startMs: 400, minMs: 155, decay: 0.85, holdBeats: 1 },
  { roman: "IV", name: "Shatter", spanMs: 6000, startMs: 360, minMs: 135, decay: 0.85, holdBeats: 1 },
  { roman: "V", name: "Raze", spanMs: 7500, startMs: 320, minMs: 120, decay: 0.85, holdBeats: 1 },
];

export const VIEW = {
  maxNodes: 300,
  headCap: 28,
  /** Largest copy count drawn as lens strands instead of a ×n badge. */
  lensCopies: 3,
  simHz: 60,
  hudHz: 12,
  ring: 92,
  ringShrink: 0.86,
  ringMin: 0.5,
  fan: 1.32,
  headMin: 0.75,
  headShare: 1,
  staggerFrom: 6,
  staggerRows: 2,
  staggerStep: 2.3,
  loose: 1.35,
  looseRoot: 1.9,
  gap: 12,
  headRadius: 15,
  knotRadius: 5,
  neckWidth: 3,
  bodyRadius: 26,
  wander: 3.2,
  waveAmp: 4,
  waveHz: 0.45,
  beatPeriod: 2.4,
  beatLag: 0.1,
  beatAmp: 0.06,
  curiosity: 110,
  blinkEvery: 3.6,
  sparkles: 320,
  duelMaxMs: 30000,
  duelFinishMs: 1400,
  holdRepeatMs: 125,
} as const;
