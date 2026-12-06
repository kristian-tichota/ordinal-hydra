import { ORACLE, type PerkId, type Style } from "../config";
import { type X, cmp, omega } from "../math/extended";
import { onTape } from "../math/tape";
import { tapeCap } from "./oracle/run";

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

/** Moves an Oracle save from other Challenge rules: every completion stays, an entered Challenge is left; true when the run must restart. */
function settleRules(raw: unknown): boolean {
  const o = (raw as { oracle?: Record<string, unknown> } | null)?.oracle;
  if (!o || typeof o !== "object") return false;
  if (Array.isArray(o["program"])) o["program"] = [0, 1, 2].map((col) => count((o["program"] as unknown[])[col], 4));
  if (o["rules"] === ORACLE.rules) return false;
  o["rules"] = ORACLE.rules;
  if (o["closed"] === true || count(o["challenge"], 6) === 0) return false;
  o["challenge"] = 0;
  o["jumps"] = 0;
  o["halted"] = 0;
  o["fuel"] = 0;
  return true;
}

/** Returns the longest tape a save's completions and Halts allow. */
function capOf(o: Record<string, unknown>): number {
  const done = Array.isArray(o["completions"]) ? (o["completions"] as unknown[]).reduce((a: number, n) => a + count(n, 3), 0) : 0;
  return tapeCap(done, count(o["halts"], 1e6));
}

/** Restarts a post-Limit Oracle run left by a Challenge, off its tape, or past its longest tape. */
function settleTape(raw: unknown, reset: boolean): void {
  const o = (raw as { oracle?: Record<string, unknown> } | null)?.oracle;
  if (!o || typeof o !== "object" || o["limit"] !== true) return;
  if (o["closed"] === true) {
    o["alpha"] = ORACLE.closedLabel;
    o["tape"] = ORACLE.maxTape;
    return;
  }
  const s = Number(o["tape"]);
  const tapeOk = Number.isInteger(s) && s >= ORACLE.tapeStart && s <= ORACLE.maxTape;
  const alpha = o["alpha"];
  const labels = o["labels"];
  const run = [...ORACLE.startLabels.slice(0, ORACLE.limitKeeps), ORACLE.topPlaceholder];
  const ringsOk = Array.isArray(labels) && labels.length === run.length && labels.every((l: unknown, i) => isTerm(l) && cmp(l, run[i]) === 0);
  if (!reset && "closed" in o && tapeOk && s <= capOf(o) && ringsOk && isTerm(alpha) && onTape(s, alpha)) return;
  o["tape"] = tapeOk ? Math.min(s, capOf(o)) : ORACLE.tapeStart;
  o["alpha"] = omega;
  o["labels"] = run;
  o["pos"] = run.map((_, i) => (i === run.length - 1 ? 0 : -1));
  o["frac"] = run.map(() => 0);
  o["freq"] = run.map(() => 0);
  o["cycles"] = 0;
  o["runCount"] = 0;
  o["runWrites"] = 0;
}

/** Takes an older save's tape length as the player's own. */
function keepOwnTape(raw: unknown): void {
  const o = (raw as { oracle?: Record<string, unknown> } | null)?.oracle;
  if (o && typeof o === "object" && !Number.isInteger(o["ownTape"]) && Number.isInteger(o["tape"])) o["ownTape"] = o["tape"];
}

/** Rewrites a parsed older save into the current shape before merging. */
export function migrate(raw: unknown): void {
  restartOracle(raw);
  settleTape(raw, settleRules(raw));
  keepOwnTape(raw);
  moveSandals(raw);
  restartArena(raw);
  movePerkSwitches(raw);
  renameOpponents(raw);
  movePuzzles(raw);
}
