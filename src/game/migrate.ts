import { ORACLE, ORACLE_CHALLENGES, type PerkId, type Style } from "../config";
import { type X, cmp } from "../math/extended";
import { onTape } from "../math/tape";
import { KOLMOGOROV } from "./oracle/rules";
import { baseLabels, restartRun } from "./oracle/run";
import type { State } from "./state";

const ARENA_REWORK = 8;
const PERK_SWITCHES: Readonly<Record<string, PerkId>> = { perkAutoMarkup: "autoMarkup", perkAutoShift: "autoShift", perkSmartMax: "smartMax" };

/** Moves the three perk switches of older saves into the per-perk switches. */
function movePerkSwitches(raw: unknown): void {
  const settings = (raw as { settings?: Record<string, unknown> } | null)?.settings;
  if (!settings || typeof settings !== "object" || settings["perks"]) return;
  const perks: Record<string, boolean> = {};
  for (const [old, id] of Object.entries(PERK_SWITCHES)) if (typeof settings[old] === "boolean") perks[id] = settings[old];
  settings["perks"] = perks;
}

const RENAMED: Readonly<Record<string, Style>> = { hercules: "heracles", geryon: "hermes", ladon: "philoctetes" };

/** Moves Arena records saved under former opponent ids to the current ids. */
function renameOpponents(raw: unknown): void {
  const arena = (raw as { arena?: Record<string, unknown> } | null)?.arena;
  if (!arena || typeof arena !== "object") return;
  for (const field of ["tiers", "rest"]) {
    const record = arena[field] as Record<string, unknown> | undefined;
    if (!record || typeof record !== "object") continue;
    for (const [old, id] of Object.entries(RENAMED)) if (old in record) record[id] = record[old];
  }
}

/** Moves solved puzzle ids saved under the former labours key. */
function movePuzzles(raw: unknown): void {
  const obj = raw as Record<string, unknown> | null;
  if (!obj || typeof obj !== "object" || Array.isArray(obj["puzzles"]) || !Array.isArray(obj["labours"])) return;
  obj["puzzles"] = obj["labours"];
}

const SANDALS = 5;

/** Moves the Sandals boon level of older saves into the tree's root. */
function moveSandals(raw: unknown): void {
  const obj = raw as { arena?: { boons?: unknown }; tree?: unknown } | null;
  const level = Array.isArray(obj?.arena?.boons) ? Number(obj.arena.boons[SANDALS]) : NaN;
  if (!obj || obj.tree !== undefined || !(level > 0)) return;
  obj.tree = { root: level };
}

/** Restarts the Arena of a save from before the current ladders and frees its tree. */
function restartArena(raw: unknown): void {
  const obj = raw as { version?: unknown; arena?: unknown; tree?: { root?: unknown; held?: unknown } } | null;
  if (!obj || typeof obj !== "object" || Number(obj.version ?? 0) >= ARENA_REWORK) return;
  Reflect.deleteProperty(obj, "arena");
  if (obj.tree && typeof obj.tree === "object") {
    obj.tree.root = 0;
    Reflect.deleteProperty(obj.tree, "held");
  }
}

/** Restarts an Oracle machine saved before ring dials at Ω₃. */
function restartOracle(raw: unknown): void {
  const obj = raw as { oracle?: Record<string, unknown> } | null;
  const o = obj?.oracle;
  if (!o || typeof o !== "object" || (Array.isArray(o["labels"]) && (o["labels"] as unknown[]).every(Array.isArray))) return;
  obj.oracle = { active: o["active"] === true };
}

function isTerm(t: unknown): t is X {
  return Array.isArray(t) && t.every((p) => p !== null && typeof p === "object" && isTerm((p as { l?: unknown }).l) && isTerm((p as { a?: unknown }).a));
}

const count = (v: unknown, max: number): number => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));

/** Leaves a Challenge entered under other rules, keeping every completion; true when the run restarts. */
function settleRules(o: Record<string, unknown>): boolean {
  if (Array.isArray(o["program"])) o["program"] = [0, 1, 2].map((col) => count((o["program"] as unknown[])[col], 4));
  const c = count(o["challenge"], ORACLE_CHALLENGES.length);
  const bad = typeof o["challenge"] === "number" && o["challenge"] !== c;
  o["challenge"] = bad ? 0 : c;
  if (o["rules"] === ORACLE.rules) return bad;
  o["rules"] = ORACLE.rules;
  if (o["closed"] === true || c === 0) return false;
  o["challenge"] = 0;
  return true;
}

/** Keeps the longest tape a save used, so no reached tape is lost. */
function keepTape(o: Record<string, unknown>): void {
  const tape = Number.isInteger(o["tape"]) ? count(o["tape"], ORACLE.maxTape) : 0;
  const challenge = count(o["challenge"], ORACLE_CHALLENGES.length);
  const own = Number.isInteger(o["ownTape"]) ? count(o["ownTape"], ORACLE.maxTape) : challenge === KOLMOGOROV ? 0 : tape;
  o["ownTape"] = Math.max(ORACLE.tapeStart, Number.isInteger(o["ownTape"]) ? own : tape);
  o["longest"] = Math.max(ORACLE.tapeStart, count(o["longest"], ORACLE.maxTape), own);
}

/** True when a post-Limit run cannot go on: rings, α, or tape off shape. */
function runBroken(o: Record<string, unknown>): boolean {
  const s = Number(o["tape"]);
  const alpha = o["alpha"];
  const labels = o["labels"];
  const run = baseLabels();
  const ringsOk = Array.isArray(labels) && labels.length === run.length && labels.every((l: unknown, i) => isTerm(l) && cmp(l, run[i]) === 0);
  const tapeOk = Number.isInteger(s) && s >= ORACLE.tapeStart && s <= ORACLE.maxTape;
  return !("closed" in o) || !tapeOk || !ringsOk || !isTerm(alpha) || !onTape(s, alpha);
}

/** Settles an older Oracle save; true when its post-Limit run must restart. */
function settleOracle(raw: unknown): boolean {
  const o = (raw as { oracle?: Record<string, unknown> } | null)?.oracle;
  if (!o || typeof o !== "object") return false;
  keepTape(o);
  const left = settleRules(o);
  if (o["limit"] !== true) return false;
  if (o["closed"] === true) {
    o["alpha"] = ORACLE.closedLabel;
    o["tape"] = ORACLE.maxTape;
    return false;
  }
  return left || runBroken(o);
}

/** Restarts the merged post-Limit run through the game's own restart when migration asked for it. */
export function restartMigrated(s: State, restart: boolean): void {
  const o = s.oracle;
  if (!restart || !o.limit || o.closed) return;
  o.runCount = 0;
  o.runWrites = 0;
  o.halted = 0;
  restartRun(o);
}

/** Rewrites an older save before merging; true when the Oracle run must restart. */
export function migrate(raw: unknown): boolean {
  restartOracle(raw);
  const restart = settleOracle(raw);
  moveSandals(raw);
  restartArena(raw);
  movePerkSwitches(raw);
  renameOpponents(raw);
  movePuzzles(raw);
  return restart;
}
