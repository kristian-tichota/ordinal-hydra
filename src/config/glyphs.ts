/** A stroke width and SVG path data; width 0 fills the path. */
export type GlyphPart = readonly [width: number, d: string];

export interface Glyph {
  readonly size: number;
  readonly parts: readonly GlyphPart[];
}

const r2 = (x: number): number => Math.round(x * 100) / 100;

/** Returns path data for a circle. */
function circle(cx: number, cy: number, r: number): string {
  return `M${r2(cx - r)} ${cy} a${r} ${r} 0 1 0 ${r2(2 * r)} 0 a${r} ${r} 0 1 0 ${r2(-2 * r)} 0Z`;
}

/** Returns path data for an ellipse turned by deg degrees. */
function oval(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const dx = rx * Math.cos((deg * Math.PI) / 180);
  const dy = rx * Math.sin((deg * Math.PI) / 180);
  return `M${r2(cx + dx)} ${r2(cy + dy)} a${rx} ${ry} ${deg} 1 0 ${r2(-2 * dx)} ${r2(-2 * dy)} a${rx} ${ry} ${deg} 1 0 ${r2(2 * dx)} ${r2(2 * dy)}Z`;
}

/** Returns path data for an axis-aligned ellipse. */
function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${r2(cx + rx)} ${cy} a${rx} ${ry} 0 1 0 ${r2(-2 * rx)} 0 a${rx} ${ry} 0 1 0 ${r2(2 * rx)} 0Z`;
}

/** Returns the numeral 1 with its stem at x from top to bottom. */
const one = (x: number, top: number, bottom: number, flag = 16): string => `M${x - flag} ${r2(top + flag * 0.85)}L${x} ${top}V${bottom}`;

/** Returns a plus sign centred on (x, y) with arm half-length h. */
const plus = (x: number, y: number, h: number): string => `M${x - h} ${y}H${x + h}M${x} ${y - h}V${y + h}`;

const small = (...parts: GlyphPart[]): Glyph => ({ size: 24, parts });
const large = (...parts: GlyphPart[]): Glyph => ({ size: 128, parts });

const HEAD = "M12 3.2L20.4 19Q12 14.6 3.6 19Z";
const STAR = "M12 1.6L14.5 9.5L22.4 12L14.5 14.5L12 22.4L9.5 14.5L1.6 12L9.5 9.5Z";
const TURN = "M13 1.2L13 8.8L7.6 5Z";

export const CURRENCY_GLYPHS = {
  op: small([0, HEAD], [2.2, HEAD]),
  boosters: small([3.4, "M4.8 12.4L12 5.2L19.2 12.4M4.8 19.6L12 12.4L19.2 19.6"]),
  incrementy: small([4.4, "M12 3.8V20.2M3.8 12H20.2"]),
  decrementy: small([4.4, "M3.8 12H20.2"]),
  manifolds: small([4.2, circle(12, 12, 6.9)]),
  darkManifolds: small([2.6, circle(12, 12, 7.6)], [0, circle(12, 12, 3.2)]),
  cardinals: small([0, STAR], [1, STAR]),
  alephOmega: small([3.6, "M6.4 4.4L17.6 19.6"], [2.5, "M12.6 11.8L15.4 10.8C17 10.2 17.8 8.8 17.8 4.4M11.4 12.2L8.6 13.2C7 13.8 6.4 15.2 6.4 19.6M4.2 19.6H8.6"]),
  functions: small([3, "M17.2 4.6C15.2 3.5 13 4.1 12.4 7.1L10 17.6C9.4 20.4 7.6 21 5.6 20M7.4 10.4H16.2"]),
  refund: small([3, "M12 5A7 7 0 1 1 5.2 10.4"], [0, TURN], [1.2, TURN]),
  laurels: small([0, "M12 2.4L20.4 5.4V12.2C20.4 17 16.6 20.4 12 22C7.4 20.4 3.6 17 3.6 12.2V5.4Z"]),
  lemmas: small([0, "M3.2 8.4H8.1A2.7 2.7 0 1 1 11.9 8.4H16.6V12.8A2.7 2.7 0 1 1 16.6 16.6V21H3.2V17.2A2.5 2.5 0 0 0 3.2 12.2Z"]),
  cycles: small([2.4, circle(12, 12, 7.6)], [2.2, "M12 12H19.6"]),
  witnesses: small([2.4, "M7.2 6.2C7.2 11.4 9.2 14.4 12 14.4C14.8 14.4 16.8 11.4 16.8 6.2M12 4.2V20.2"]),
  states: small([2.2, circle(12, 12, 8)], [2.2, circle(12, 12, 4.2)]),
  apples: small(
    [0, "M12 8.4C10.2 6.2 3.6 5.8 3.6 12.8C3.6 18 6.8 21.6 9.4 21.6C10.8 21.6 11 21 12 21C13 21 13.2 21.6 14.6 21.6C17.2 21.6 20.4 18 20.4 12.8C20.4 5.8 13.8 6.2 12 8.4Z"],
    [0, oval(17.2, 4.4, 3, 1.5, -28)],
    [2, "M12 8C12 5.6 12.8 3.6 14.2 2.6"],
  ),
} as const satisfies Record<string, Glyph>;

export const MARK_GLYPHS = {
  check: small([3.4, "M4.6 12.6L9.8 17.6L19.4 6.8"]),
  perk: small([0, "M12 3L21 12L12 21L3 12Z"]),
  play: small([0, "M7.5 4.8L19.5 12L7.5 19.2Z"]),
  soundOn: small([0, "M3.6 9.2H7.4L12.2 5V19L7.4 14.8H3.6Z"], [2.2, "M15.4 9.2A3.9 3.9 0 0 1 15.4 14.8M17.9 6.6A7.4 7.4 0 0 1 17.9 17.4"]),
  soundOff: small([0, "M3.6 9.2H7.4L12.2 5V19L7.4 14.8H3.6Z"], [2.2, "M15.6 9.4L20.6 14.4M20.6 9.4L15.6 14.4"]),
  clock: small([2.2, circle(12, 12, 8.2)], [2.2, "M12 7.4V12L15.2 14"]),
  pin: small([0, "M13.5 4.2L19.8 10.5L18.2 12.1L16.9 10.8L13.6 14.1L15 15.5L13.4 17.1L6.9 10.6L8.5 9L9.9 10.4L13.2 7.1L11.9 5.8Z"], [2.4, "M10.2 13.8L4.8 19.2"]),
  shape: small([2.2, "M12 19V12.5M12 12.5L6.8 7.5M12 12.5L17.2 7.5"], [0, circle(12, 19.2, 2.4)], [0, circle(6.8, 7.2, 2.3)], [0, circle(17.2, 7.2, 2.3)]),
  portal: small([2.4, "M9.4 7A5 5 0 1 0 9.4 17M14.6 7A5 5 0 1 1 14.6 17M8.5 12H15.5M13 9.5L15.8 12L13 14.5"]),
  dual: small([2.4, "M3.6 12H9.8M6.7 8.9V15.1M14.2 12H20.4"]),
  auto: small([2.2, "M18.53 8.96A7.2 7.2 0 0 0 5.47 8.96M5.47 15.04A7.2 7.2 0 0 0 18.53 15.04"], [0, "M4.46 11.13L7.88 8.98L3.9 7.12ZM19.54 12.87L16.12 15.02L20.1 16.88Z"]),
  journal: small([2.2, "M12 6.6C9.6 5 6.6 4.7 3.8 5.3V18.5C6.6 17.9 9.6 18.2 12 19.8C14.4 18.2 17.4 17.9 20.2 18.5V5.3C17.4 4.7 14.4 5 12 6.6ZM12 6.6V19.8"]),
} as const satisfies Record<string, Glyph>;

export const TAB_GLYPHS = {
  markup: small([0, HEAD]),
  boosters: CURRENCY_GLYPHS.boosters,
  challenges: small([2.4, "M6.2 20.2V4.2"], [0, "M7 4.2H19.2L15.7 8.9L19.2 13.6H7Z"]),
  collapse: small([0, "M12 2.6L14.6 9.4L21.4 12L14.6 14.6L12 21.4L9.4 14.6L2.6 12L9.4 9.4Z"]),
  verse: small([2.6, circle(12, 12, 8.4)], [3, "M12 8.2V15.8M8.2 12H15.8"]),
  oracle: small([2.0, circle(12, 12, 8.6)], [1.8, circle(12, 12, 4.8)], [2.0, "M12 12H20.6"]),
  arena: small([2.2, "M5.6 18.4L18.4 5.6M18.4 18.4L5.6 5.6M5.4 13.8L10.2 18.6M18.6 13.8L13.8 18.6"]),
  puzzles: small([2.0, "M4 8.4H8.3A2.5 2.5 0 1 1 11.3 8.4H15.6V12.7A2.5 2.5 0 1 1 15.6 15.7V20H4V15.6A2.2 2.2 0 1 0 4 12.8Z"]),
  tree: small([2.0, "M12 21V8.4M12 15.2L7.8 12.2M12 15.2L16.2 12.2"], [1.8, circle(6.2, 10.8, 2.2)], [1.8, "M15.8 8.8H19.8V12.8H15.8ZM12 2.8L14.6 5.4L12 8L9.4 5.4Z"]),
  playground: small([2.0, "M12.4 2.4L18 10.4L10.6 18.2L6.6 7.6Z"], [1.8, "M10.6 18.2C8.6 19.6 12.8 20.6 10.6 22.2"]),
  dummy: small([2.2, "M12 9V20.8M6.6 13.4H17.4M8.4 20.8H15.6"], [2.0, circle(12, 5.6, 2.8)]),
} as const satisfies Record<string, Glyph>;

const FLAG = "M6.5 20V4.5H18L15.2 8.6L18 12.7H6.5";

/** One glyph per tree leaf, keyed by the leaf's glyph id. */
export const TREE_GLYPHS = {
  scaling: small([2, circle(12, 12, 8)], [2, "M12 7.5V12L15.2 13.8"]),
  restriction: small([2, FLAG]),
  product: small([2, "M4.4 6.4H19.6V17.6H4.4Z"], [1.5, "M9.5 6.4V17.6M14.5 6.4V17.6M4.4 12H19.6"]),
  linearity: small([1.5, "M4 4V20H20"], [2.3, "M4 20L19 7.2"]),
  homothety: small([1.9, "M3.6 19.6L11.4 19.6L11.4 13.4Z"], [1.9, "M3.6 19.6L20.4 19.6L20.4 6.2Z"], [0, circle(3.6, 19.6, 1.7)]),
  complement: small([2, FLAG], [2.2, "M4 4L20 20"]),
  lorentz: small([2.2, "M3.4 19.2C11 19.2 15 17.6 17.2 4.6"], [1.6, "M20.4 4V6.4M20.4 9.2V11.6M20.4 14.4V16.8M20.4 19.4V20.6"]),
  returnMap: small([2, "M16.5 3.5V20.5"], [2, "M16.5 7.2C3.5 4.6 3.5 19.4 16.5 16.8"], [0, circle(16.5, 7.2, 2)], [0, circle(16.5, 16.8, 2)]),
  hysteresis: small([2, "M4 18C12 18 10 6 20 6"], [2, "M4 18C14 18 12 6 20 6"]),
  cardinality: small([0, STAR], [1, STAR]),
  amplitude: small([2, "M3 12C5 12 5.5 8.6 7.5 8.6S10 15.6 12.5 15.6S15.5 4.4 18 4.4S20.5 12 21 12"]),
  relation: small([2, "M5 14.2Q8.5 5.6 12 14.2M12 14.2Q15.5 5.6 19 14.2"], [0, circle(5, 17.6, 2.1)], [0, circle(12, 17.6, 2.1)], [0, circle(19, 17.6, 2.1)]),
  limsup: small([2, "M3 19.4L7 10.4L10.5 15.2L14.5 6.8L17.5 13.2L21 9.6"], [1.6, "M3 4.4H21"]),
  poincare: small([2, circle(12, 12, 7.5)], [0, circle(19.5, 12, 2.3)], [0, circle(12, 12, 1.4)]),
  iteration: small([1.4, "M4 20L20 4"], [1.8, "M4 14L20 6"], [1.8, "M6 20V13H11V10.5H13.5V9.25H14.75"], [0, circle(16, 8, 1.6)]),
  contraction: small([2, "M4 4L9.6 9.6M9.6 5.4V9.6H5.4M20 4L14.4 9.6M14.4 5.4V9.6H18.6M4 20L9.6 14.4M9.6 18.6V14.4H5.4M20 20L14.4 14.4M14.4 18.6V14.4H18.6"]),
  flow: small([2, "M4.4 17A8.6 8.6 0 1 1 19.6 17"], [2.2, "M12 14.4L16.4 8.6"], [0, circle(12, 14.4, 1.8)]),
  invariance: small([2, circle(12, 12, 8)], [2, "M8 12H15.4M12.8 9L15.8 12L12.8 15"]),
  attractor: small([2, "M12 12.6A1.2 1.2 0 1 1 13.2 11.4A3.4 3.4 0 1 1 9.4 14.6A5.8 5.8 0 1 1 18 9A8.2 8.2 0 1 1 4.2 15"]),
  stability: small([2, "M3.4 8.4Q12 23 20.6 8.4"], [0, circle(12, 13.6, 2.3)]),
  banach: small([1.5, "M4 20L20 4"], [2.2, "M4 14Q12 13 20 8"], [0, circle(12, 12, 2)]),
  baseCase: small([2, "M3 20.4H21"], [2, "M10 20.4L14.2 20.4L14.2 7.4L10 7.4Z"]),
  strengthening: small([2, "M4 8.4H8.3A2.5 2.5 0 1 1 11.3 8.4H15.6V12.7A2.5 2.5 0 1 1 15.6 15.7V20H4V15.6A2.2 2.2 0 1 0 4 12.8Z"]),
  successor: small([2.2, "M12 18.6V5.8M7.6 10.2L12 5.8L16.4 10.2"], [2, "M6 20.6H18"]),
  exponentiation: small([1.9, circle(4.6, 17.4, 2)], [1.9, circle(10.4, 15.6, 3.3)], [1.9, circle(17.6, 12.6, 5.2)]),
  inductiveStep: small([2, "M3 20H8V15H13V10H18V5H21"]),
  wellOrdering: small([3, "M6 20.4V15M12 20.4V10.4M18 20.4V5"]),
  transfinite: small([2.2, "M5 8.4C3 15 6.6 19.6 9.6 16C10.6 14.6 11 12.8 12 12.8C13 12.8 13.4 14.6 14.4 16C17.4 19.6 21 15 19 8.4"]),
} as const satisfies Record<string, Glyph>;

export type TreeGlyphId = keyof typeof TREE_GLYPHS;

export const CHALLENGE_GLYPHS: readonly Glyph[] = [
  small([2.1, "M3.8 16H8.6L12 6L15.4 16H20.2"]),
  small([2.1, circle(12, 12, 6.6)], [2.1, "M5.4 18.6L18.6 5.4"]),
  small([2.1, "M4.8 14.2H19.2V18.8H4.8ZM12 4.6V10.4M9.1 7.5H14.9"]),
  small([2.0, circle(12, 6, 2)], [2.0, "M12 8V19M8.5 11H15.5M5.5 14.5A6.5 4.5 0 0 0 18.5 14.5"]),
  small([2.1, "M4.5 6.2H19.5M5.2 18.8H10.2V14.4H15.2V10H18.8"]),
  small([2.0, "M10.2 15.2V12.2L4.8 5.5H19.2L13.8 12.2V15.2"], [0, circle(12, 19.2, 1.5)]),
  small([2.0, "M12 3.8L19.1 7.9V16.1L12 20.2L4.9 16.1V7.9Z"], [1.7, "M12 7.4V16.6M8 9.7L16 14.3M16 9.7L8 14.3"]),
  small([2.3, "M4.5 17.5H11.5M8.5 12H15.5M12.5 6.5H19.5"]),
  small([2.0, "M6.2 4.6H17.8M6.2 19.4H17.8M7.4 4.6L16.6 19.4M16.6 4.6L7.4 19.4"]),
];

export const OMEGA_CHALLENGE_GLYPHS: readonly Glyph[] = [
  small([2.0, circle(9, 12, 5)], [2.0, circle(15, 12, 5)]),
  small([2.1, "M4.5 17.5L10.5 11.5H19.2M16.4 8.7L19.2 11.5L16.4 14.3"]),
  small([2.0, "M6.5 12.6L12 7.2L17.5 12.6M6.5 17.6L12 12.2L17.5 17.6"], [2.1, "M4.8 19.2L19.2 4.8"]),
  small([2.1, "M4.6 18.8C11.5 18.8 15.2 14.5 17.4 5.2M14.4 7.8L17.4 5.2L19.6 8.5"]),
  small([2.0, "M5 5.2H19M5 18.8H19M12 5.2V10.2M9.6 8L12 10.4L14.4 8M12 18.8V13.8M9.6 16L12 13.6L14.4 16"]),
  small([2.0, "M8.2 5.5H5.5V18.5H8.2M15.8 5.5H18.5V18.5H15.8"], [0, circle(12, 12, 2.3)]),
];

/** One sign per rule, keyed by rule: the change the rule makes to the counter or to regrowth. */
export const EMBLEM_GLYPHS = {
  /** Empty ring: no rule beyond the base rule. */
  standard: large([16, circle(64, 64, 30)]),
  /** ↓1: the counter drops to 1 (opponent; puzzle tool Bank). */
  drop: large([16, "M38 20V100M20 82L38 100L56 82"], [16, one(96, 24, 104)]),
  /** ×0: the neck is copied zero times (opponent; puzzle tool No regrowth). */
  rootNeck: large([16, "M10 44L44 84M44 44L10 84"], [16, ellipse(90, 64, 17, 30)]),
  /** −: regrowth lowers the counter. */
  costly: large([18, "M22 64H106"]),
  /** Descending bars: largest first (opponent and modifier). */
  largest: large([18, "M30 22V106M64 46V106M98 70V106"]),
  /** ÷: regrowth divided by the start counter. */
  divided: large([16, "M20 64H108"], [0, circle(64, 29, 11)], [0, circle(64, 99, 11)]),
  /** +1: every cut adds 1. */
  perCut: large([16, plus(32, 64, 22)], [16, one(96, 24, 104)]),
  /** (1): the whole hydra in one group, counter 1. */
  oneNeck: large([15, "M34 14Q8 64 34 114M94 14Q120 64 94 114"], [15, one(70, 34, 94, 14)]),
  /** ≤: cut down to the size limit. */
  limit: large([16, "M96 20L32 46L96 72M32 102H96"]),
  /** −1: the label drops by one (puzzle tool). */
  label: large([16, "M10 64H54"], [16, one(96, 24, 104)]),
  /** =: the counter stays (puzzle tool). */
  freeze: large([16, "M24 42H104M24 86H104"]),
  /** ⇄: turns alternate (puzzle kind). */
  contest: large([14, "M20 40H98M80 22L98 40L80 58M108 88H30M48 70L30 88L48 106"]),
  harpe: large([12, "M26 116L50 92"], [0, "M44 98C26 62 40 22 76 12C100 6 118 16 122 30C106 20 88 22 74 32C58 44 56 70 62 92Z"]),
  venom: large([12, "M22 106L90 38"], [0, "M108 20L104 62L66 24Z"], [0, "M100 72C112 88 113 104 100 104C87 104 88 88 100 72Z"]),
} as const satisfies Record<string, Glyph>;

/** A falling droplet (Challenge 6). */
export const DROPLET = large([0, "M64 12C100 62 104 114 64 114C24 114 28 62 64 12Z"]);

export const TOY_GLYPHS = {
  ball: large([0, circle(64, 64, 46)]),
  bubbles: large([8, circle(50, 78, 30)], [8, circle(92, 42, 20)], [8, circle(98, 98, 12)]),
  hoop: large([12, circle(64, 64, 44)]),
  kite: large([0, "M64 14L114 96Q64 84 14 96Z"], [6, "M64 90C52 100 76 108 64 120"]),
  top: large([10, "M64 8V34"], [0, "M64 30C92 30 112 42 112 54C112 68 84 94 64 118C44 94 16 68 16 54C16 42 36 30 64 30Z"]),
} as const satisfies Record<string, Glyph>;

const SAIL = "M64 12L116 100Q64 86 12 100Z";

/** The canvas kite in sail units: sail, face, tail root, and string knot. */
export const KITE = {
  sail: large([0, SAIL], [6, SAIL]),
  face: large([6.5, "M54 52V62M74 52V62"], [5.5, "M46 74A9 7.5 0 0 0 64 74A9 7.5 0 0 0 82 74"]),
  tail: [64, 92],
  knot: [64, 70],
} as const;

export type CurrencyId = keyof typeof CURRENCY_GLYPHS;
export type EmblemId = keyof typeof EMBLEM_GLYPHS;
export type TabGlyphId = keyof typeof TAB_GLYPHS;
export type ToyId = keyof typeof TOY_GLYPHS;
