export interface LeafSpec {
  text: string;
  apples: number;
  lemmas: number;
}

export interface RouteSpec {
  name: string;
  text: string;
  /** Apple and Lemma leaves of layers 1 to 3 in turn, then the top leaf. */
  leaves: readonly LeafSpec[];
}

/** The untaxed root: clock ×(level + 1). */
export const ROOT = { name: "Root", text: "Clock ×(level + 1)", costs: [1, 1, 2, 2] } as const;

export const LEAVES = 7;
export const TOP = 6;

export const ROUTE = { dilation: 0, recurrence: 1, fixed: 2, induction: 3 } as const;

/** Effect sizes of the tree's leaves, by route. */
export const TREE = {
  dilation: { clock: 1.3, challenge: 1.15, tiers: 1.5, flat: 1.1, outside: 1.15, top: 1.2 },
  recurrence: { base: 1.25, below: 1.6, fadeMin: 2, cardinals: 2, top: 1.25 },
  fixed: { rampMin: 90, low: 1.6, high: 3.3, top: 4.4, dynamic: 3 },
  induction: { base: 1.25, rate: 0.25, high: 0.3, incrementy: 2, layer: 0.15 },
} as const;

const TOP_COST = { apples: 50, lemmas: 12 };
const D = TREE.dilation;
const R = TREE.recurrence;
const F = TREE.fixed;
const I = TREE.induction;

const a = (text: string, apples: number): LeafSpec => ({ text, apples, lemmas: 0 });
const l = (text: string, lemmas: number): LeafSpec => ({ text, apples: 0, lemmas });
const top = (text: string): LeafSpec => ({ text, ...TOP_COST });

const lift = Math.round(R.base * R.below * 100) / 100;

export const ROUTES: readonly RouteSpec[] = [
  {
    name: "Dilation",
    text: "Always on",
    leaves: [
      a(`Clock ×${D.clock}`, 4),
      l(`×${D.challenge} in Challenges`, 1),
      a(`Tiers 1 and 2 ×${D.tiers}`, 12),
      l(`Clock ×${D.flat}`, 2),
      a(`Clock ×${D.clock}`, 30),
      l(`×${D.outside} outside Challenges`, 4),
      top(`Clock ×${D.top}`),
    ],
  },
  {
    name: "Recurrence",
    text: "Below the last run's peak",
    leaves: [
      a(`×${R.base}, below the peak ×${lift}`, 4),
      l(`Fades over ${R.fadeMin} min`, 1),
      a(`Cardinals ×${R.cardinals}`, 12),
      l("OP runs count", 2),
      a(`×${R.base}, below the peak ×${lift}`, 30),
      l("Best of the last 3 runs", 4),
      top(`×${R.top} below half the peak`),
    ],
  },
  {
    name: "Fixed Point",
    text: "Rises between milestones",
    leaves: [
      a(`Rises to ×${F.low} in ${F.rampMin} min`, 4),
      l("Rises twice as fast", 1),
      a(`Dynamic Factor ×${F.dynamic} speed`, 12),
      l("Completions keep the rise", 2),
      a(`Rises to ×${F.high}`, 30),
      l("Factor Shifts keep the rise", 4),
      top(`Rises to ×${F.top}`),
    ],
  },
  {
    name: "Induction",
    text: "Per achievement",
    leaves: [
      a(`×${I.base}, +${I.rate}% each`, 4),
      l("Puzzles and tiers count", 1),
      a(`Incrementy ×${I.incrementy}`, 12),
      l("Compounds", 2),
      a(`×${I.base}, +${I.high}% each`, 30),
      l("Completions count", 4),
      top(`+×${I.layer} per layer from Collapse`),
    ],
  },
];
