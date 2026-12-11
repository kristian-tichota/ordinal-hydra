import { ORACLE, type PerkId, type Style } from "../config";
import Decimal from "break_eternity.js";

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

/** Restarts the ITTM stage of a save under other rules at Ω₃. */
function restartOracle(raw: unknown): void {
  const obj = raw as { oracle?: Record<string, unknown> } | null;
  const o = obj?.oracle;
  if (o && typeof o === "object" && o["rules"] !== ORACLE.rules) obj.oracle = { active: o["active"] === true };
}

const held = (x: unknown): boolean => (typeof x === "string" || typeof x === "number") && new Decimal(x).gt(0);

/** Marks older saves that hold or spent ℵ, ℵω, or Aleph upgrades as past their first assignment. */
function markAssigned(raw: unknown): void {
  const obj = raw as { collapse?: Record<string, unknown>; sing?: Record<string, unknown> } | null;
  const c = obj?.collapse;
  if (!c || typeof c !== "object" || typeof c["assigned"] === "boolean") return;
  const points = Array.isArray(c["points"]) ? (c["points"] as unknown[]) : [];
  const spent = Number(c["shiftAuto"]) > 1 || Number(c["boostAuto"]) > 1 || held(obj?.sing?.["nw"]);
  c["assigned"] = points.some(held) || held(c["omega"]) || (Array.isArray(c["aups"]) && c["aups"].length > 0) || spent;
}

/** Rewrites a parsed older save into the current shape before merging. */
export function migrate(raw: unknown): void {
  restartOracle(raw);
  moveSandals(raw);
  restartArena(raw);
  movePerkSwitches(raw);
  renameOpponents(raw);
  movePuzzles(raw);
  markAssigned(raw);
}
