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
  /** Whether the first Piece leaf opens only once the first Trophy leaf is held. */
  lemmasNeedBase: boolean;
  /** Trophy and Piece leaves of layers 1–3 in turn, then the top leaf. */
  leaves: readonly LeafSpec[];
}

/** The untaxed root: game speed ×(level + 1); prices per level in each currency. */
export const ROOT = { name: "Root", text: "Root purchases are permanent and exempt from route costs.", apples: [1, 1, 2, 2, 30, 30], lemmas: [0, 0, 0, 0, 8, 9] } as const;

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
    name: "Constant speed",
    text: "A constant game speed factor",
    lemmasNeedBase: false,
    leaves: [
      a("Speed up", "scaling", `Multiply game speed by $${D.clock}$.`, 4),
      l("Speed in Challenges", "restriction", `Multiply game speed by $${D.challenge}$ in Challenges`, 1),
      a("Tier speed", "product", `Multiply Tier 1 and Tier 2 automation speed by $${D.tiers}$.`, 12),
      l("Small speed up", "linearity", `Multiply game speed by $${D.flat}$.`, 2),
      a("Speed up twice", "homothety", `Multiply game speed by $${D.clock}$. With the first Trophy leaf, the combined factor is $${r2(D.clock * D.clock)}$.`, 30),
      l("Speed outside Challenges", "complement", `Multiply game speed by $${D.outside}$ outside Challenges`, 4),
      top("Speed per leaf", "lorentz", `Each leaf on this route counts once, including this one.`),
    ],
  },
  {
    id: "recurrence",
    name: "Catch-up speed",
    text: "Faster while below the last run's peak",
    lemmasNeedBase: true,
    leaves: [
      a("Catch-up", "returnMap", `Multiply game speed by $${R.base}$. Below either the Factor Shift or Factor Boost peak, apply another ×${R.below}.`, 4),
      l("Catch-up fade", "hysteresis", `After both peaks, the extra multiplier falls linearly to ×1 over ${R.fadeMin} real minutes.`, 1),
      a("Cardinal gain", "cardinality", `Multiply Cardinal gain by $${R.cardinals}$.`, 12),
      l("Bigger catch-up", "amplitude", `Raise the extra factor below either peak from $${R.below}$ to $${R.amplitude}$.`, 2),
      a("Catch-up twice", "relation", "Square the base speed multiplier and the bonus below the peak.", 30),
      l("Best of three", "limsup", "Use the highest value from the last three runs for each peak.", 4),
      top("Half-peak speed", "poincare", `Multiply game speed by another $${R.top}$ below half of either peak.`),
    ],
  },
  {
    id: "fixed",
    name: "Rising speed",
    text: "Rises with time since the last reset or completion",
    lemmasNeedBase: true,
    leaves: [
      a("Speed rise", "iteration", `The speed factor rises linearly from ×1 to ×${F.low} in ${F.rampMin} real minutes.`, 4),
      l("Faster rise", "contraction", `Time to full speed falls from ${F.rampMin} to ${F.rampMin / 2} real minutes.`, 1),
      a("Faster Dynamic", "flow", `Multiply the Dynamic Factor growth rate by $${F.dynamic}$.`, 12),
      l("Keep on completion", "invariance", "Challenge completions preserve the speed bonus.", 2),
      a("Higher rise", "attractor", `Raise the maximum speed factor to ×${F.high}.`, 30),
      l("Keep on Shift", "stability", "Factor Shifts preserve the speed bonus.", 4),
      top("Highest rise", "banach", `Raise the maximum speed factor to ×${F.top}.`),
    ],
  },
  {
    id: "induction",
    name: "Achievement speed",
    text: "Grows with every achievement",
    lemmasNeedBase: true,
    leaves: [
      a("Achievement bonus", "baseCase", `With $n$ achievements, the base speed factor is $${I.base}(1 + ${I.rate / 100}n)$.`, 4),
      l("Wins count", "strengthening", "Each solved puzzle and each Arena goal reached counts as one achievement.", 1),
      a("Incrementy gain", "successor", `Multiply Incrementy gain by $${I.incrementy}$.`, 12),
      l("Compounding", "exponentiation", "Compound the bonus once per achievement.", 2),
      a("Stronger bonus", "inductiveStep", `Raise the base factor from ×${I.base} to ×${I.base ** 2} and the bonus per achievement from ${I.rate}% to ${I.high}%.`, 30),
      l("Completions count", "wellOrdering", "Each Challenge completion counts as one achievement.", 4),
      top("Speed per layer", "transfinite", `Each qualifying unlock multiplies game speed by $${I.layer}$.`),
    ],
  },
];

/** Index of each route in ROUTES. */
export const ROUTE = Object.fromEntries(ROUTES.map((r, i) => [r.id, i])) as Record<RouteId, number>;
