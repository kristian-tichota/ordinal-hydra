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

export const VIEW = {
  maxNodes: 300,
  headCap: 28,
  /** Largest copy count drawn as lens strands instead of a ×n badge; 1 draws none. */
  lensCopies: 1,
  /** Most receding copies drawn behind the front copy of a folded run. */
  queueMax: 6,
  /** Most tree nodes all receding copies of a hydra add. */
  queueNodes: 80,
  /** Most drawn ends all receding copies of one run carry, past a single copy. */
  queueEnds: 8,
  /** Scale of each receding copy relative to the one before it. */
  queueScale: 0.7,
  /** Turn in radians toward the fan's outside at the queue's vanishing point. */
  queueTurn: 0.9,
  /** Neck length fraction at the queue's vanishing point. */
  queueReach: 0.55,
  /** Extra fan angle a queued front reserves, as a fraction of its own span. */
  queueRoom: 0.25,
  simHz: 60,
  hudHz: 12,
  /** Seconds between hydra rebuilds from the Incrementyverse ordinal. */
  verseGap: 0.2,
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
  holdRepeatMs: 125,
} as const;
