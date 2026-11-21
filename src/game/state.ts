import { CORE, OPPONENTS, SAVE_KEY, SAVE_VERSION } from "../config";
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
  decrementy: number;
  incrementy: number;
  iups: number[];
  manifolds: number;
  clicksLeft: number;
  autoMax: boolean;
  autoMarkup: boolean;
  acc: { succ: number; lim: number; max: number; markup: number; passive: number; perk: number };
  arena: { regrowth: number; pick: number; rage: number; vigor: number; tiers: Record<Style, number> };
  best: { shifts: number; markups: number };
  run: { ms: number; bestRate: number };
  settings: { dark: boolean; duelAnimation: boolean; perkAutoMarkup: boolean; perkAutoShift: boolean; perkSmartMax: boolean };
  playedMs: number;
  ended: boolean;
  lastTick: number;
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
    decrementy: 0,
    incrementy: 0,
    iups: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    manifolds: 0,
    clicksLeft: CORE.manualClicks,
    autoMax: true,
    autoMarkup: true,
    acc: { succ: 0, lim: 0, max: 0, markup: 0, passive: 0, perk: 0 },
    arena: { regrowth: 0, pick: 0, rage: 0, vigor: 0, tiers },
    best: { shifts: 0, markups: 0 },
    run: { ms: 0, bestRate: 0 },
    settings: { dark: false, duelAnimation: true, perkAutoMarkup: true, perkAutoShift: true, perkSmartMax: true },
    playedMs: 0,
    ended: false,
    lastTick: Date.now(),
  };
}

function merge<T>(base: T, saved: unknown): T {
  if (Array.isArray(base)) return (Array.isArray(saved) ? saved : base) as T;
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
