import Decimal from "break_eternity.js";
import { ASPECTS, COLLAPSE, CORE, LAWS, OPPONENTS, ORACLE, ORACLE_CHALLENGES, PERKS, PRESETS, PRESET_UPGRADES, type PerkId, ROUTES, SAVE_KEY, SAVE_VERSION, SOUND, type Style } from "../config";
import type { GiftMode } from "../math/battle";
import type { X } from "../math/extended";
import { OmegaNum } from "../math/hyper";
import { migrate, restartMigrated } from "./migrate";
import { stepPlayground } from "./playground";

export interface State {
  version: number;
  ord: number;
  over: number;
  op: number;
  succAuto: number;
  limAuto: number;
  factors: number[];
  shifts: number;
  dynamic: number;
  dynamicUnlocked: boolean;
  markupUnlocked: boolean;
  boostUnlocked: boolean;
  boosts: number;
  upgrades: number[];
  /** Named Booster upgrade orders that buy in one click. */
  presets: { name: string; ups: number[] }[];
  challenge: number;
  completions: number[];
  nineCompletions: number;
  decrementy: number;
  incrementy: Decimal;
  maxIncrementyRate: Decimal;
  bestIncrementy: Decimal;
  iups: number[];
  manifolds: number;
  clicksLeft: number;
  autoMax: boolean;
  autoMarkup: boolean;
  acc: { succ: number; lim: number; max: number; markup: number; passive: number; perk: number; psi: number };
  arena: {
    steady: number;
    laws: boolean[];
    pick: number;
    gift: number;
    giftPick: number;
    brood: boolean;
    giftMode: GiftMode;
    aspects: boolean[];
    /** Worn Aspects as a bit mask over ASPECTS. */
    worn: number;
    tiers: Record<Style, number>;
    rest: Record<Style, number>;
    /** Consecutive lost duels per opponent. */
    losses: Record<Style, number>;
  };
  /** Identifiers of solved puzzles. */
  puzzles: string[];
  tree: Tree;
  /** Identifiers of reached milestones and unlocked toys. */
  playground: { milestones: string[]; toys: string[] };
  best: { shifts: number; markups: number };
  run: { ms: number; bestRate: number };
  settings: { dark: boolean; duelAnimation: boolean; perks: Record<PerkId, boolean>; bulkBoost: boolean; boostOnRefund: boolean; boostOnChallenge: boolean; tidyOffInChallenges: boolean; offline: boolean; confirmResets: boolean; warnTree: boolean; slowCounter: boolean; notation: number; sound: number };
  collapse: Collapse;
  dark: { ups: number[]; manifolds: number; max: boolean };
  sing: { dm: number; m: number; nw: number; most: number; spent: number; bought: number[]; ever: number[] };
  omega: { active: number; pair: number[]; best: Decimal[]; stash: number; collapseFirst: boolean };
  baseless: { mostChal4: number; points: number; pointMs: number; advancedShift: boolean; mostEight: number };
  records: { achievements: number[]; rows: number[]; bestLevel: number; ms: number };
  verse: Verse;
  oracle: Oracle;
  /** Story entry ids read in the Journal or played, and interludes waiting to play. */
  story: { read: string[]; due: string[] };
  playedMs: number;
  gameMs: number;
  lastTick: number;
}

export interface Tree {
  root: number;
  /** Held leaves as one bit mask per route. */
  held: number[];
  /** Real milliseconds since the last milestone. */
  still: number;
  /** Real milliseconds since the run was last below a peak. */
  fade: number;
  /** Progress counters at the last step, compared to detect milestones. */
  seen: number[];
  /** The three most recent peaks of shift and boost runs. */
  peaks: number[];
  /** Played milliseconds at the last Factor Shift, Factor Boost, Collapse, and Incrementyverse ordinal reset. */
  resets: number[];
}

export interface Machine {
  level: number;
  own: OmegaNum;
  charge: OmegaNum;
}

export interface Verse {
  active: boolean;
  incrementy: OmegaNum;
  ord: OmegaNum;
  multifolds: OmegaNum;
  iups: OmegaNum[];
  acc: OmegaNum[];
  auto: boolean[];
  ups: number[];
  engine: Machine[];
  shifts: number;
  feups: number[];
  orbs: boolean[];
  orbExp: number;
}

export interface Oracle {
  active: boolean;
  limit: boolean;
  /** Label tape length s: the subscript walks L(s). */
  tape: number;
  /** The player's tape length, kept while Kolmogorov Complexity sets the run's. */
  ownTape: number;
  /** Longest tape the player has used; the tape cap never falls below it. */
  longest: number;
  /** The top ring's subscript after the Limit, else the placeholder label; the machine runs it as the placeholder. */
  alpha: X;
  /** True once the longest tape closed into Ω_Ω: the stage is over. */
  closed: boolean;
  /** Inner ring places where the last run, Turing Jump run, and halted run ended. */
  seen: number[];
  jumpSeen: number[];
  haltSeen: number[];
  /** Why the run halted: 0 running, 1 banned place, 2 time or steps, 3 unpaid. */
  halted: number;
  /** Halting Problem: accepted purchases since the last subscript. */
  moves: number;
  /** Chaitin's Ω: the codes of the collected Programs. */
  counted: number[];
  /** Busy Beaver: seconds left in the run. */
  clock: number;
  /** Challenge rule version the completions belong to. */
  rules: number;
  labels: X[];
  pos: number[];
  frac: number[];
  freq: number[];
  cycles: number;
  states: number;
  program: number[];
  challenge: number;
  completions: number[];
  halts: number;
  auto: boolean;
  writes: number;
  runCount: number;
  /** Subscripts the run wrote. */
  runWrites: number;
}

export interface Collapse {
  unlocked: boolean;
  cardinals: Decimal;
  points: Decimal[];
  power: Decimal[];
  mult: number[];
  omega: Decimal;
  aups: number[];
  seconds: number;
  peak: boolean;
  least: number;
  mostOnce: Decimal;
  maxCard: Decimal;
  shiftAuto: number;
  boostAuto: number;
  autoShift: boolean;
  autoBoost: boolean;
  acc: { window: number; shift: number; boost: number; bulk: number; cards: number };
  bestFbps: number;
  qol: { autoBuy: boolean; autoComplete: boolean; completeAt: number; eightAt: number; autoCollapse: boolean; collapseAfter: number };
}

function freshCollapse(): Collapse {
  const zeros = (): Decimal[] => [new Decimal(0), new Decimal(0), new Decimal(0)];
  return {
    unlocked: false,
    cardinals: new Decimal(0),
    points: zeros(),
    power: zeros(),
    mult: [1, 1, 1],
    omega: new Decimal(0),
    aups: [],
    seconds: 0,
    peak: false,
    least: Infinity,
    mostOnce: new Decimal(0),
    maxCard: new Decimal(0),
    shiftAuto: 1,
    boostAuto: 1,
    autoShift: true,
    autoBoost: true,
    acc: { window: 0, shift: 0, boost: 0, bulk: 0, cards: 0 },
    bestFbps: 0,
    qol: { autoBuy: true, autoComplete: true, completeAt: 0, eightAt: 0, autoCollapse: false, collapseAfter: COLLAPSE.autoCollapseAfter },
  };
}

export function freshMachine(level: number): Machine {
  return { level, own: new OmegaNum(0), charge: new OmegaNum(0) };
}

function freshVerse(): Verse {
  const zeros = (): OmegaNum[] => [new OmegaNum(0), new OmegaNum(0), new OmegaNum(0)];
  return {
    active: false,
    incrementy: new OmegaNum(0),
    ord: new OmegaNum(0),
    multifolds: new OmegaNum(0),
    iups: zeros(),
    acc: zeros(),
    auto: [true, true, true],
    ups: [],
    engine: [freshMachine(1)],
    shifts: 0,
    feups: [0, 0, 0, 0],
    orbs: [false, false, false],
    orbExp: 0,
  };
}

export function freshOracle(active = false): Oracle {
  const labels = ORACLE.startLabels.slice();
  return {
    active,
    limit: false,
    tape: ORACLE.tapeStart,
    ownTape: ORACLE.tapeStart,
    longest: ORACLE.tapeStart,
    alpha: ORACLE.topPlaceholder,
    closed: false,
    seen: [0, 0, 0],
    jumpSeen: [0, 0, 0],
    haltSeen: [0, 0, 0],
    halted: 0,
    moves: 0,
    counted: [],
    clock: 0,
    rules: ORACLE.rules,
    labels,
    pos: labels.map((_, i) => (i === labels.length - 1 ? 0 : -1)),
    frac: labels.map(() => 0),
    freq: labels.map(() => 0),
    cycles: 0,
    states: 0,
    program: [0, 0, 0],
    challenge: 0,
    completions: ORACLE_CHALLENGES.map(() => 0),
    halts: 0,
    auto: false,
    writes: 0,
    runCount: 0,
    runWrites: 0,
  };
}

function perksOn(): Record<PerkId, boolean> {
  const on = {} as Record<PerkId, boolean>;
  for (const id of Object.keys(PERKS) as PerkId[]) on[id] = true;
  return on;
}

export function fresh(): State {
  const tiers = {} as Record<Style, number>;
  const rest = {} as Record<Style, number>;
  const losses = {} as Record<Style, number>;
  for (const o of OPPONENTS) tiers[o.id] = rest[o.id] = losses[o.id] = 0;
  return {
    version: SAVE_VERSION,
    ord: 0,
    over: 0,
    op: 0,
    succAuto: 0,
    limAuto: 0,
    factors: [],
    shifts: 0,
    dynamic: 1,
    dynamicUnlocked: false,
    markupUnlocked: false,
    boostUnlocked: false,
    boosts: 0,
    upgrades: [],
    presets: [],
    challenge: 0,
    completions: [0, 0, 0, 0, 0, 0, 0, 0],
    nineCompletions: 0,
    decrementy: 0,
    incrementy: new Decimal(0),
    maxIncrementyRate: new Decimal(0),
    bestIncrementy: new Decimal(0),
    iups: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    manifolds: 0,
    clicksLeft: CORE.manualClicks,
    autoMax: true,
    autoMarkup: true,
    acc: { succ: 0, lim: 0, max: 0, markup: 0, passive: 0, perk: 0, psi: 0 },
    arena: {
      steady: 0,
      laws: LAWS.map(() => false),
      pick: 0,
      gift: 0,
      giftPick: 0,
      brood: false,
      giftMode: "rage",
      aspects: ASPECTS.map(() => false),
      worn: 0,
      tiers,
      rest,
      losses,
    },
    puzzles: [],
    tree: { root: 0, held: ROUTES.map(() => 0), still: 0, fade: 0, seen: [0, 0, 0, 1, 0, 0, 0], peaks: new Array<number>(6).fill(0), resets: [0, 0, 0, 0] },
    playground: { milestones: [], toys: [] },
    best: { shifts: 0, markups: 0 },
    run: { ms: 0, bestRate: 0 },
    settings: { dark: false, duelAnimation: true, perks: perksOn(), bulkBoost: true, boostOnRefund: false, boostOnChallenge: false, tidyOffInChallenges: false, offline: true, confirmResets: true, warnTree: true, slowCounter: false, notation: 0, sound: SOUND.on },
    collapse: freshCollapse(),
    dark: { ups: [0, 0, 0], manifolds: 0, max: false },
    sing: { dm: 0, m: 0, nw: 0, most: 0, spent: 0, bought: [], ever: [] },
    omega: { active: 0, pair: [0, 0], best: [0, 0, 0, 0, 0, 0].map(() => new Decimal(0)), stash: 0, collapseFirst: true },
    baseless: { mostChal4: 0, points: 0, pointMs: 0, advancedShift: false, mostEight: 0 },
    records: { achievements: [], rows: [1], bestLevel: 0, ms: 0 },
    verse: freshVerse(),
    oracle: freshOracle(),
    story: { read: [], due: [] },
    playedMs: 0,
    gameMs: 0,
    lastTick: Date.now(),
  };
}

function bigSaved(saved: unknown): saved is string | number {
  return typeof saved === "string" || typeof saved === "number";
}

function hugeSaved(saved: unknown): saved is string | number | { array: number[]; sign: number } {
  return bigSaved(saved) || (typeof saved === "object" && saved !== null && Array.isArray((saved as { array?: unknown }).array));
}

/** Keeps saved entries that match the fresh entry's type and pads short tuples. */
function mergeValues(base: unknown[], saved: unknown[]): unknown[] {
  const out = saved.map((x, i) => {
    const fallback = i < base.length ? base[i] : base[0];
    return typeof x === typeof fallback ? x : fallback;
  });
  for (let i = saved.length; i < base.length; i++) out.push(base[i]);
  return out;
}

function merge<T>(base: T, saved: unknown): T {
  if (base instanceof Decimal) {
    const value = bigSaved(saved) ? new Decimal(saved) : base;
    return (value.isNan() ? base : value) as T;
  }
  if (base instanceof OmegaNum) {
    const value = hugeSaved(saved) ? new OmegaNum(saved) : base;
    return (value.isNaN() ? base : value) as T;
  }
  if (Array.isArray(base)) {
    if (!Array.isArray(saved)) return base;
    const first: unknown = base[0];
    if (first instanceof Decimal || first instanceof OmegaNum) return base.map((b, i) => merge(b, saved[i])) as T;
    if (first !== null && typeof first === "object") return (saved.length > 0 ? saved.map((x) => merge(first, x)) : base) as T;
    return (base.length > 0 ? mergeValues(base, saved) : saved) as T;
  }
  if (base === null || typeof base !== "object") return (typeof saved === typeof base ? saved : base) as T;
  const out = { ...base } as Record<string, unknown>;
  const src = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  for (const key of Object.keys(out)) out[key] = merge(out[key], src[key]);
  return out as T;
}

/** Keeps well-formed saved presets and their valid upgrades. */
function cleanPresets(saved: readonly unknown[]): State["presets"] {
  const out: State["presets"] = [];
  for (const p of saved.slice(0, PRESETS.limit)) {
    const { name, ups } = (p ?? {}) as { name?: unknown; ups?: unknown };
    if (typeof name === "string" && Array.isArray(ups)) out.push({ name: name.slice(0, PRESETS.nameLength), ups: ups.filter((u): u is number => PRESET_UPGRADES.has(u as number)) });
  }
  return out;
}

const revive = (_: string, v: unknown) => (v === "Infinity" ? Infinity : v);
const replace = (_: string, v: unknown) => (v === Infinity ? "Infinity" : v);

export function serialize(s: State): string {
  return JSON.stringify(s, replace);
}

/** Parses and migrates a save, recording playground progress it already proves. */
export function deserialize(text: string): State {
  const raw: unknown = JSON.parse(text, revive);
  const restart = migrate(raw);
  const s = merge(fresh(), raw);
  restartMigrated(s, restart);
  s.version = SAVE_VERSION;
  s.presets = cleanPresets(s.presets);
  stepPlayground(s);
  return s;
}

export function exportSave(s: State): string {
  return btoa(unescape(encodeURIComponent(serialize(s))));
}

export function importSave(text: string): State {
  return deserialize(decodeURIComponent(escape(atob(text.trim()))));
}

function store(key: string, text: string): void {
  try {
    localStorage.setItem(key, text);
  } catch {
    return;
  }
}

export function save(s: State): void {
  store(SAVE_KEY, serialize(s));
}

/** Loads the save, keeping an unreadable save under its own key. */
export function load(): State {
  let text: string | null = null;
  try {
    text = localStorage.getItem(SAVE_KEY);
    return text ? deserialize(text) : fresh();
  } catch {
    if (text) store(`${SAVE_KEY}-unreadable`, text);
    return fresh();
  }
}
