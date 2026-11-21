import Decimal from "break_eternity.js";
import { COLLAPSE, CORE, OPPONENTS, SAVE_KEY, SAVE_VERSION } from "../config";
import type { Style } from "../math/battle";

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
  challenge: number;
  completions: number[];
  nineCompletions: number;
  decrementy: number;
  incrementy: Decimal;
  maxIncrementyRate: Decimal;
  iups: number[];
  manifolds: number;
  clicksLeft: number;
  autoMax: boolean;
  autoMarkup: boolean;
  acc: { succ: number; lim: number; max: number; markup: number; passive: number; perk: number };
  arena: { regrowth: number; pick: number; rage: number; vigor: number; tiers: Record<Style, number> };
  best: { shifts: number; markups: number };
  run: { ms: number; bestRate: number };
  settings: { dark: boolean; duelAnimation: boolean; perkAutoMarkup: boolean; perkAutoShift: boolean; perkSmartMax: boolean; bulkBoost: boolean; boostOnRefund: boolean; boostOnChallenge: boolean; offline: boolean };
  collapse: Collapse;
  dark: { ups: number[]; manifolds: number; max: boolean };
  sing: { dm: number; m: number; nw: number; most: number; spent: number; bought: number[]; ever: number[] };
  omega: { active: number; pair: number[]; best: Decimal[]; stash: number; collapseFirst: boolean };
  baseless: { mostChal4: number; points: number; pointMs: number; advancedShift: boolean; mostEight: number };
  records: { achievements: number[]; rows: number[]; bestLevel: number; ms: number };
  playedMs: number;
  lastTick: number;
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

export function fresh(): State {
  const tiers = {} as Record<Style, number>;
  for (const o of OPPONENTS) tiers[o.id] = 0;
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
    challenge: 0,
    completions: [0, 0, 0, 0, 0, 0, 0, 0],
    nineCompletions: 0,
    decrementy: 0,
    incrementy: new Decimal(0),
    maxIncrementyRate: new Decimal(0),
    iups: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    manifolds: 0,
    clicksLeft: CORE.manualClicks,
    autoMax: true,
    autoMarkup: true,
    acc: { succ: 0, lim: 0, max: 0, markup: 0, passive: 0, perk: 0 },
    arena: { regrowth: 0, pick: 0, rage: 0, vigor: 0, tiers },
    best: { shifts: 0, markups: 0 },
    run: { ms: 0, bestRate: 0 },
    settings: { dark: false, duelAnimation: true, perkAutoMarkup: true, perkAutoShift: true, perkSmartMax: true, bulkBoost: true, boostOnRefund: false, boostOnChallenge: false, offline: true },
    collapse: freshCollapse(),
    dark: { ups: [0, 0, 0], manifolds: 0, max: false },
    sing: { dm: 0, m: 0, nw: 0, most: 0, spent: 0, bought: [], ever: [] },
    omega: { active: 0, pair: [0, 0], best: [0, 0, 0, 0, 0, 0].map(() => new Decimal(0)), stash: 0, collapseFirst: true },
    baseless: { mostChal4: 0, points: 0, pointMs: 0, advancedShift: false, mostEight: 0 },
    records: { achievements: [], rows: [1], bestLevel: 0, ms: 0 },
    playedMs: 0,
    lastTick: Date.now(),
  };
}

function merge<T>(base: T, saved: unknown): T {
  if (base instanceof Decimal) return (typeof saved === "string" || typeof saved === "number" ? new Decimal(saved) : base) as T;
  if (Array.isArray(base)) {
    if (!Array.isArray(saved)) return base;
    return (base.length > 0 && base[0] instanceof Decimal ? base.map((b, i) => merge(b, saved[i])) : saved) as T;
  }
  if (base === null || typeof base !== "object") return (typeof saved === typeof base ? saved : base) as T;
  const out = { ...base } as Record<string, unknown>;
  const src = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  for (const key of Object.keys(out)) out[key] = merge(out[key], src[key]);
  return out as T;
}

const revive = (_: string, v: unknown) => (v === "Infinity" ? Infinity : v);
const replace = (_: string, v: unknown) => (v === Infinity ? "Infinity" : v);

export function serialize(s: State): string {
  return JSON.stringify(s, replace);
}

export function deserialize(text: string): State {
  return merge(fresh(), JSON.parse(text, revive));
}

export function exportSave(s: State): string {
  return btoa(unescape(encodeURIComponent(serialize(s))));
}

export function importSave(text: string): State {
  return deserialize(decodeURIComponent(escape(atob(text.trim()))));
}

export function save(s: State): void {
  try {
    localStorage.setItem(SAVE_KEY, serialize(s));
  } catch {
    return;
  }
}

export function load(): State {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    return text ? deserialize(text) : fresh();
  } catch {
    return fresh();
  }
}
