import type { TreeGlyphId } from "./glyphs";

export interface LeafSpec {
  name: string;
  glyph: TreeGlyphId;
  text: string;
  apples: number;
  lemmas: number;
}

export interface RouteSpec {
  id: RouteId;
  name: string;
  text: string;
  /** Whether the first Lemma leaf opens only once the first Apple leaf is held. */
  lemmasNeedBase: boolean;
  /** Apple and Lemma leaves of layers 1 to 3 in turn, then the top leaf. */
  leaves: readonly LeafSpec[];
}

/** The untaxed root: clock ×(level + 1); prices per level in each currency. */
export const ROOT = { name: "Root", text: "Clock ×(level + 1)", apples: [1, 1, 2, 2, 30, 30], lemmas: [0, 0, 0, 0, 8, 9] } as const;

export const LEAVES = 7;
export const TOP = 6;

/** Effect sizes of the tree's leaves, by route. */
export const TREE = {
  dilation: { clock: 1.3, challenge: 1.15, tiers: 1.5, flat: 1.1, outside: 1.15, perLeaf: 1.1 },
  recurrence: { base: 1.25, below: 1.6, amplitude: 1.75, fadeMin: 2, cardinals: 2, top: 1.25 },
  fixed: { rampMin: 90, low: 1.6, high: 3.3, top: 4.4, dynamic: 3 },
  induction: { base: 1.25, rate: 0.25, high: 0.4, incrementy: 2, layer: 1.15 },
} as const;

export type RouteId = keyof typeof TREE;

const TOP_COST = { apples: 50, lemmas: 12 };
const D = TREE.dilation;
const R = TREE.recurrence;
const F = TREE.fixed;
const I = TREE.induction;

const a = (name: string, glyph: TreeGlyphId, text: string, apples: number): LeafSpec => ({ name, glyph, text, apples, lemmas: 0 });
const l = (name: string, glyph: TreeGlyphId, text: string, lemmas: number): LeafSpec => ({ name, glyph, text, apples: 0, lemmas });
const top = (name: string, glyph: TreeGlyphId, text: string): LeafSpec => ({ name, glyph, text, ...TOP_COST });

const r2 = (x: number): number => Math.round(x * 100) / 100;

export const ROUTES: readonly RouteSpec[] = [
  {
    id: "dilation",
    name: "Dilation",
    text: "A constant clock factor",
    lemmasNeedBase: false,
    leaves: [
      a("Scaling", "scaling", `Clock ×${D.clock}`, 4),
      l("Restriction", "restriction", `Clock ×${D.challenge} in Challenges`, 1),
      a("Product", "product", `Tier 1 and Tier 2 ×${D.tiers}`, 12),
      l("Linearity", "linearity", `Clock ×${D.flat}`, 2),
      a("Homothety", "homothety", `Scaling ×${D.clock} → ×${r2(D.clock * D.clock)}`, 30),
      l("Complement", "complement", `Clock ×${D.outside} outside Challenges`, 4),
      top("Lorentz Factor", "lorentz", `Clock ×${D.perLeaf} per held Dilation leaf`),
    ],
  },
  {
    id: "recurrence",
    name: "Recurrence",
    text: "Faster while a run re-climbs to the last run's peak",
    lemmasNeedBase: true,
    leaves: [
      a("Return Map", "returnMap", `Clock ×${R.base}; ×${R.below} more below the peak`, 4),
      l("Hysteresis", "hysteresis", `Past the peak, the lift lingers ${R.fadeMin} min`, 1),
      a("Cardinality", "cardinality", `Cardinals ×${R.cardinals}`, 12),
      l("Amplitude", "amplitude", `Below the peak: ×${R.below} → ×${R.amplitude}`, 2),
      a("Recurrence Relation", "relation", "Return Map applies twice", 30),
      l("Limit Superior", "limsup", "The peak is the best of the last three runs", 4),
      top("Poincaré Recurrence", "poincare", `Clock ×${R.top} more below half the peak`),
    ],
  },
  {
    id: "fixed",
    name: "Fixed Point",
    text: "Rises with time since the last milestone",
    lemmasNeedBase: true,
    leaves: [
      a("Iteration", "iteration", `Clock rises to ×${F.low} in ${F.rampMin} min`, 4),
      l("Contraction", "contraction", "The clock rises twice as fast", 1),
      a("Flow", "flow", `Dynamic Factor grows ×${F.dynamic} as fast`, 12),
      l("Invariance", "invariance", "Challenge completions keep the rise", 2),
      a("Attractor", "attractor", `The clock rises to ×${F.high}`, 30),
      l("Stability", "stability", "Factor Shifts keep the rise", 4),
      top("Banach Fixed Point", "banach", `The clock rises to ×${F.top}`),
    ],
  },
  {
    id: "induction",
    name: "Induction",
    text: "Grows with every achievement",
    lemmasNeedBase: true,
    leaves: [
      a("Base Case", "baseCase", `Clock ×${I.base}, +${I.rate}% per achievement`, 4),
      l("Strengthening", "strengthening", "Solved puzzles and won Arena tiers count as achievements", 1),
      a("Successor", "successor", `Incrementy ×${I.incrementy}`, 12),
      l("Exponentiation", "exponentiation", "The per-achievement bonus compounds", 2),
      a("Inductive Step", "inductiveStep", `Base Case ×${I.base} → ×${r2(I.base * I.base)}, +${I.rate}% → +${I.high}%`, 30),
      l("Well-Ordering", "wellOrdering", "Challenge completions count as achievements", 4),
      top("Transfinite Induction", "transfinite", `Clock ×${I.layer} per layer from Collapse`),
    ],
  },
];

/** Index of each route in ROUTES. */
export const ROUTE = Object.fromEntries(ROUTES.map((r, i) => [r.id, i])) as Record<RouteId, number>;
