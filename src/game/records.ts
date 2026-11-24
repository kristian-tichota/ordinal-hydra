import { ACHIEVEMENT_ROWS, PORTAL_ACHIEVEMENTS, VERSE } from "../config";
import { OmegaNum } from "../math/hyper";
import { BHO, PSI_START } from "../math/psi";
import { stepPlayground } from "./playground";
import { base, baselessLevel, completionSum, factorMult, has, hasAleph, inAnyChal, inChal, inVerse, omegaComp, omegaSum, singLevel, sluggish } from "./rules";
import type { State } from "./state";
import { verseOrdinalLevel } from "./verse/rules";

type Check = (s: State) => boolean;

const RECORD_MS = 250;
const GRANTED_ROWS = 8;
const at = (n: number): Check => (s) => s.ord >= n;
const pair = (a: number, b: number): Check => (s) => s.omega.active === 1 && s.omega.pair.includes(a) && s.omega.pair.includes(b) && s.decrementy >= 1e100;

const ROWS: readonly { open: Check; items: readonly Check[] }[] = [
  {
    open: () => true,
    items: [
      at(1),
      (s) => s.ord >= 10 || (s.ord === 9 && s.over >= 1),
      (s) => s.ord >= base(s) ** 2,
      (s) => s.ord >= base(s) ** base(s),
      at(PSI_START),
      at(3 ** 12 * PSI_START),
      at(3 ** 25 * PSI_START),
      at(BHO),
      (s) => s.ord > 2 * BHO,
      at(342 * BHO),
    ],
  },
  {
    open: (s) => s.markupUnlocked,
    items: [
      ...[0, 1, 2, 3, 4, 5, 6].map((i): Check => (s) => (s.factors[i] ?? 0) >= 1),
      (s) => factorMult(s) >= 2e6,
      (s) => factorMult(s) >= 2e8,
      (s) => factorMult(s) >= 4e12,
    ],
  },
  { open: (s) => s.boostUnlocked, items: [1, 5, 15, 25, 100, 1e4, 1e8, 1e12, 1e16, 1e21].map((n): Check => (s) => s.boosts >= n) },
  {
    open: (s) => has(s, 4),
    items: [
      (s) => s.completions[0] >= 1,
      (s) => s.completions[1] >= 1,
      (s) => s.completions[2] >= 2,
      (s) => s.completions[3] >= 2,
      (s) => s.completions[4] >= 3,
      (s) => s.completions[5] >= 3,
      (s) => completionSum(s) >= 24,
      (s) => completionSum(s) >= 48,
      (s) => inAnyChal(s) && s.ord >= BHO,
      (s) => inChal(s, 3) && s.ord >= base(s) ** base(s) ** base(s),
    ],
  },
  { open: (s) => has(s, 12), items: [1, 2, 4, 7, 13, 26, 52, 69, 156, 398].map((n): Check => (s) => s.manifolds >= n) },
  { open: (s) => s.collapse.unlocked, items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n): Check => (s) => hasAleph(s, n)) },
  {
    open: (s) => s.collapse.unlocked,
    items: [...[1, 2, 3, 4, 5, 6].map((n): Check => (s) => sluggish(s) >= n), ...[1, 2, 3, 4].map((n): Check => (s) => baselessLevel(s) >= n)],
  },
  { open: (s) => s.collapse.least <= 1.5, items: [2, 16, 20, 42, 69, 100, 200, 404, 420, 616].map((n): Check => (s) => singLevel(s) >= n) },
  {
    open: (s) => has(s, 24),
    items: [
      (s) => omegaComp(s, 1) >= 1,
      (s) => omegaComp(s, 2) >= 2,
      (s) => omegaComp(s, 3) >= 3,
      (s) => omegaComp(s, 4) >= Math.PI,
      (s) => omegaComp(s, 5) >= 5,
      pair(1, 8),
      pair(7, 8),
      (s) => omegaSum(s) >= 24,
      (s) => omegaComp(s, 1) >= 12,
      (s) => omegaComp(s, 6) >= 1.1,
    ],
  },
  {
    open: inVerse,
    items: [
      inVerse,
      ...VERSE.achievementIncrementy.map((x): Check => {
        const goal = new OmegaNum(x);
        return (s) => s.verse.incrementy.gte(goal);
      }),
      ...Array.from({ length: 5 }, (): Check => () => false),
    ],
  },
];

if (ROWS.length !== ACHIEVEMENT_ROWS.length) throw new Error("achievement rows out of sync");

export function achievementId(row: number, col: number): number {
  return row * 10 + col + 1;
}

const owned = new Uint8Array(achievementId(ROWS.length, 0));
const rowOwned = new Uint8Array(ROWS.length);

/** Ordinal Level thresholds on the stored ordinal, highest first; levels 120, 122, and 124 coincide with 125 in doubles. */
const LEVELS: readonly [number, (b: number) => number][] = (
  [
    [1, () => 0], [2, (b) => b], [3, (b) => 2 * b], [4, (b) => 3 * b], [5, (b) => 4 * b], [6, (b) => b ** 2], [7, (b) => 2 * b ** 2],
    [8, (b) => b ** 3], [9, (b) => b ** 4], [10, (b) => b ** 10], [11, (b) => b ** b], [12, (b) => 2 * b ** b], [13, (b) => b ** (b + 1)],
    [14, (b) => 2 * b ** (b + 1)], [15, (b) => b ** (b + 2)], [16, (b) => b ** (b + 3)], [17, (b) => b ** (2 * b)], [18, (b) => b ** (2 * b + 1)],
    [19, (b) => b ** (3 * b)], [20, (b) => b ** (b * b)], [21, (b) => b ** (b * b) + b * b], [22, (b) => b ** (b * b + 1)], [23, (b) => b ** (b * b + b)],
    [24, (b) => b ** (2 * b * b)], [25, (b) => b ** (3 * b * b)], [26, (b) => b ** b ** 3], [27, (b) => b ** (2 * b ** 3)], [28, (b) => b ** b ** 4],
    [29, (b) => b ** b ** 5], [30, (b) => b ** b ** b], [31, (b) => b ** b ** b + b * b], [32, (b) => b ** (b ** b + 1)], [33, (b) => b ** (b ** b + b)],
    [34, (b) => b ** (2 * b ** b)], [51, () => 4e270], [67, () => 5e270], [68, () => 8e270], [70, () => 1.2e271], [77, () => 1.3e271], [78, () => 2.4e271],
    [90, () => 3.6e271], [94, () => 3.7e271], [95, () => 3.8e271], [96, () => 4e271], [97, () => 7.2e271], [98, () => 7.6e271], [100, () => 1.08e272],
    [102, () => 1.09e272], [103, () => 2.16e272], [104, () => 3.24e272], [105, () => 3 ** 6 * PSI_START], [106, () => 3 ** 7 * PSI_START],
    [107, () => 3 ** 11 * PSI_START], [108, () => (3 ** 11 * 4 + 108) * 1e270], [109, () => (3 ** 11 * 8 + 108) * 1e270], [110, () => 3 ** 12 * PSI_START],
    [111, () => (3 ** 12 * 4 + 1) * 1e270], [112, () => 3 ** 13 * PSI_START], [113, () => 3 ** 15 * PSI_START], [114, () => 3 ** 16 * PSI_START],
    [115, () => 3 ** 24 * PSI_START], [116, () => 3 ** 25 * PSI_START], [117, () => 3 ** 38 * PSI_START], [118, () => 3 ** 38 * 8e270],
    [119, () => (3 ** 38 * 8 + 3 ** 12 * 4) * 1e270], [125, () => 3 ** 39 * PSI_START], [150, () => BHO], [151, () => 2 * BHO], [152, () => 41 * BHO],
    [153, () => 86 * BHO], [154, () => 342 * BHO],
  ] as [number, (b: number) => number][]
).reverse();

const thresholds = new Map<number, Float64Array>();

function levelOrds(b: number): Float64Array {
  let table = thresholds.get(b);
  if (!table) {
    table = Float64Array.from(LEVELS, ([, threshold]) => threshold(b));
    thresholds.set(b, table);
  }
  return table;
}

export function ordinalLevel(s: State): number {
  if (inVerse(s)) return verseOrdinalLevel(s);
  const ords = levelOrds(base(s));
  for (let i = 0; i < LEVELS.length; i++) if (s.ord >= ords[i]) return LEVELS[i][0];
  return 1;
}

/** Returns the ordinal the next Ordinal Level needs, or Infinity at the last one. */
export function nextLevelOrd(s: State): number {
  if (inVerse(s)) return Infinity;
  const level = ordinalLevel(s);
  const ords = levelOrds(base(s));
  for (let i = LEVELS.length - 1; i >= 0; i--) if (LEVELS[i][0] > level) return ords[i];
  return Infinity;
}

/** Unlocks achievement rows, achievements, and playground milestones, and records the best Ordinal Level, four times per second. */
export function stepRecords(s: State, ms: number): void {
  const r = s.records;
  r.ms += ms;
  if (r.ms < RECORD_MS) return;
  r.ms = 0;
  const verse = inVerse(s);
  owned.fill(0);
  rowOwned.fill(0);
  for (const id of r.achievements) {
    if (id < 0 || id >= owned.length || owned[id]) continue;
    owned[id] = 1;
    rowOwned[Math.floor((id - 1) / 10)]++;
  }
  for (let row = 0; row < ROWS.length; row++) {
    if (!r.rows.includes(row + 1)) {
      if (!ROWS[row].open(s) && !(verse && row < GRANTED_ROWS)) continue;
      r.rows.push(row + 1);
    }
    if (rowOwned[row] >= ROWS[row].items.length) continue;
    for (let col = 0; col < ROWS[row].items.length; col++) {
      const id = achievementId(row, col);
      if (owned[id] === 0 && ((verse && id <= PORTAL_ACHIEVEMENTS) || ROWS[row].items[col](s))) r.achievements.push(id);
    }
  }
  r.bestLevel = Math.max(r.bestLevel, ordinalLevel(s));
  stepPlayground(s);
}
