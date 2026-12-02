/** Build limits: nodes above the body, edges from the body to the deepest head, and the highest label. */
export interface DummyLimit {
  nodes: number;
  depth: number;
  label: number;
}

/** Limits before any milestone. */
export const DUMMY_START: DummyLimit = { nodes: 8, depth: 2, label: 0 };

/** Limits each reached Playground milestone grants; the largest of each field applies. */
export const DUMMY_LIMITS: Readonly<Record<string, DummyLimit>> = {
  exponential: { nodes: 10, depth: 2, label: 0 },
  tower: { nodes: 12, depth: 2, label: 0 },
  ackermann: { nodes: 14, depth: 3, label: 0 },
  graham: { nodes: 16, depth: 3, label: 0 },
  "kirby-paris": { nodes: 18, depth: 5, label: 1 },
  feferman: { nodes: 20, depth: 5, label: 1 },
  "ackermann-ordinal": { nodes: 22, depth: 6, label: 1 },
  tree: { nodes: 24, depth: 6, label: 1 },
  bho: { nodes: 28, depth: 7, label: 2 },
};

/** The hydra of each Playground milestone's first ordinal, in the notation of `parse`; a build may reach the largest reached. */
export const DUMMY_CEILINGS: Readonly<Record<string, string>> = {
  exponential: "0(00)",
  tower: "0(000)",
  ackermann: "0(0(0))",
  graham: "0(00(0))",
  "kirby-paris": "0(1)",
  feferman: "0(1(1(1)))",
  "ackermann-ordinal": "0(1(1(11)))",
  tree: "0(1(1(1(0))))",
  bho: "0(2)",
};

/** The dummy a fresh session starts from, in the notation of `parse`. */
export const DUMMY_FIRST = "0(00)0(0)0";

/** Most nodes a cut may leave above the body; larger regrowth is refused. */
export const DUMMY_DRAWN = 1500;

/** Drawn picture limits: ends (heads and folded stubs), drawn nodes, and the deepest forced focus path. */
export const DUMMY_FOLD = {
  ends: 28,
  nodes: 72,
  path: 40,
  /** Runs of more identical siblings always stack. */
  splitMax: 8,
  /** Single-child knots in a row after which each further link shrinks to the chain share of a ring. */
  chainFrom: 2,
  chain: 0.42,
  /** Levels above the trunk after which each level draws smaller and closer by the recede factor, down to recedeMin. */
  recedeFrom: 5,
  recede: 0.86,
  recedeMin: 0.45,
  /** Levels below the focus kept whole; deeper focus path nodes form a trunk whose links shrink by the trunk factor toward the body. */
  window: 3,
  /** Half the angle the levels above the trunk tip spread over. */
  crown: 0.95,
  /** Levels above the trunk that may open; deeper branches fold. */
  reach: 10,
  trunk: 0.72,
  trunkMin: 0.3,
  /** Shadows drawn behind a stacked front copy, their spacing in world units, and their alphas. */
  shadows: 3,
  step: 13,
  shadowAlpha: [0.46, 0.28, 0.15],
} as const;

/** Highest counter the player dials. */
export const DUMMY_COUNTER_MAX = 12;

/** Undo steps kept. */
export const DUMMY_HISTORY = 96;

/** Seconds of the regrowth unrolling and other changes. */
export const DUMMY_MOTION = {
  /** Existing nodes start gliding after this lead. */
  lead: 0.12,
  glide: 0.72,
  /** The first copy leaves its original after this lead. */
  first: 0.22,
  /** Gap between copies, shrunk so that all copies leave within span. */
  step: 0.26,
  span: 1.3,
  unroll: 0.78,
  grow: 0.42,
  fall: 0.55,
  fade: 0.42,
  /** Rate of the camera ease. */
  camera: 3.2,
  /** Seconds the pointer rests on a head before its regrowth ghost shows, and the ghost's fade rates in and out. */
  ghostDwell: 0.12,
  ghostIn: 4,
  ghostOut: 14,
  /** Rate at which the sway fades while an arc is open and returns after. */
  calm: 6,
} as const;

/** Shape of the dummy in world units. */
export const DUMMY_LOOK = {
  post: 76,
  foot: 34,
  postWidth: 9,
  /** Screen pixels between the foot and the ordinal label. */
  footGap: 10,
  rod: 7,
  /** Head size per laid-out head radius. */
  head: 0.88,
  peg: 6.6,
  pin: 2.3,
  ghost: 62,
  /** Alpha of the copies a hovered cut would add. */
  ghostCopy: 0.55,
  pad: 56,
  maxScale: 1.3,
  fallX: 12,
  fallY: 46,
  /** Pastel mixes: toward the light tone, toward grey, and the rod and seam shades. */
  pastelLight: { light: 0.5, grey: 0.3, rod: 0.12, seam: 0.38 },
  pastelDark: { light: 0.58, grey: 0.22, rod: 0.14, seam: 0.45 },
  eyeAlpha: 0.9,
  /** Share of the main hydra's slow wave that turns the rods at their knots, and of its speed. */
  sway: 0.7,
  swayRate: 0.6,
} as const;

/** Hover arc geometry in screen pixels and radians, and the costs that turn it. */
export const DUMMY_MENU = {
  /** Diameter of an action button. */
  size: 28,
  /** Space between neighbouring buttons. */
  space: 5,
  /** Widest angle the button centres span. */
  span: 2.2,
  /** Least distance from the stage edge. */
  edge: 10,
  /** Distance from the node's ring to the buttons. */
  gap: 5,
  /** Margin around the buttons that still holds the arc open. */
  pad: 8,
  /** Factor on the open node's pick reach. */
  hold: 1.3,
  /** Width of the line that ties a pinned arc to its node once they part, and its alpha per theme. */
  tether: 2,
  tetherAlpha: { light: 0.36, dark: 0.6 },
  /** Pick reach: least, per node radius, and the core that wins inside an arc's zone. */
  reach: { min: 18, factor: 1.6, core: 14 },
  /** Turns of π/8 tried on each side of the outward direction. */
  turns: 8,
  /** Costs of a button over a node, rod, label row, or stage edge, and per turn. */
  cover: { node: 3, rod: 1, label: 3, edge: 100, turn: 0.05 },
  /** Least cost gain that wins a turn over an earlier one, and that moves an open arc while the camera eases. */
  tie: 0.01,
  keep: 0.5,
} as const;
