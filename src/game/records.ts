import { ACHIEVEMENT_ROWS, ORDINAL_LEVELS, PORTAL_ACHIEVEMENTS, VERSE } from "../config";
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
const ownedFrom = { list: null as readonly number[] | null, length: 0 };

/** Marks the achievements of a list as owned, reading only entries appended since the last call on the same list. */
function syncOwned(list: readonly number[]): void {
  const k = ownedFrom;
  if (list !== k.list || list.length < k.length) {
    owned.fill(0);
    rowOwned.fill(0);
    k.list = list;
    k.length = 0;
  }
  for (let i = k.length; i < list.length; i++) {
    const id = list[i];
    if (id < 0 || id >= owned.length || owned[id]) continue;
    owned[id] = 1;
    rowOwned[Math.floor((id - 1) / 10)]++;
  }
  k.length = list.length;
}

const rowsFrom = { list: null as readonly number[] | null, length: 0, mask: 0 };

/** Returns the opened rows as bits, reading only entries appended since the last call on the same list. */
function openedRows(list: readonly number[]): number {
  const k = rowsFrom;
  if (list !== k.list || list.length < k.length) {
    k.list = list;
    k.length = 0;
    k.mask = 0;
  }
  for (let i = k.length; i < list.length; i++) if (Number.isInteger(list[i]) && list[i] >= 0 && list[i] < 31) k.mask |= 1 << list[i];
  k.length = list.length;
  return k.mask;
}


const thresholds = new Map<number, Float64Array>();

function levelOrds(b: number): Float64Array {
  let table = thresholds.get(b);
  if (!table) {
    table = Float64Array.from(ORDINAL_LEVELS, ([, threshold]) => threshold(b));
    thresholds.set(b, table);
  }
  return table;
}

export function ordinalLevel(s: State): number {
  if (inVerse(s)) return verseOrdinalLevel(s);
  const ords = levelOrds(base(s));
  for (let i = 0; i < ORDINAL_LEVELS.length; i++) if (s.ord >= ords[i]) return ORDINAL_LEVELS[i][0];
  return 1;
}

/** Returns the ordinal the next Ordinal Level needs, or Infinity at the last one. */
export function nextLevelOrd(s: State): number {
  if (inVerse(s)) return Infinity;
  const level = ordinalLevel(s);
  const ords = levelOrds(base(s));
  for (let i = ORDINAL_LEVELS.length - 1; i >= 0; i--) if (ORDINAL_LEVELS[i][0] > level) return ords[i];
  return Infinity;
}

/** Unlocks achievements and playground milestones, and records the best Ordinal Level. */
export function stepRecords(s: State, ms: number): void {
  const r = s.records;
  r.ms += ms;
  if (r.ms < RECORD_MS) return;
  r.ms = 0;
  const verse = inVerse(s);
  syncOwned(r.achievements);
  const opened = openedRows(r.rows);
  for (let row = 0; row < ROWS.length; row++) {
    if (!(opened & (1 << (row + 1)))) {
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
