import { CORE, SAVE_KEY } from "../../config";
import { KNOBS, completionCap, setCompletions, setOmegaCompletions, solvePuzzles, winArena } from "../../game/debug";
import { inOracle, omegaComp } from "../../game/rules";
import { type State, serialize } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown, setValue } from "../dom";
import { duration, fmt } from "../format";
import { type View, line, numberInput, section, setPicked } from "../kit";

const FLAG_KEY = `${SAVE_KEY}-debug`;
const UNDO_KEY = `${SAVE_KEY}-debug-undo`;
const SNAP_KEY = `${SAVE_KEY}-debug-snap`;
const REVEAL_CLICKS = 5;
const REVEAL_MS = 3000;
const SKIPS: readonly (readonly [string, number])[] = [
  ["1 min", 6e4],
  ["10 min", 6e5],
  ["1 h", 3.6e6],
  ["8 h", 2.88e7],
  ["1 d", 8.64e7],
  ["7 d", 6.048e8],
];
const SPEEDS = [0, 1, 10, 100, 1000];
const FLAT_ARRAY = /\[[^[\]{}]*\]/g;
const KEPT = ["dark", "notation", "sound", "duelAnimation", "confirmResets"] as const;
const CHALLENGE_ROWS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
];
const OMEGA_ROWS = [
  [1, 2, 3],
  [4, 5, 6],
];

interface Checkpoint {
  group: string;
  name: string;
  ms: number;
  save: { settings: Record<string, unknown> };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const held = new Map<string, boolean>();

function holds(key: string): boolean {
  let on = held.get(key);
  if (on === undefined) held.set(key, (on = read(key) !== null));
  return on;
}

function write(key: string, value: string | null): void {
  held.set(key, value !== null);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return;
  }
}

let on: boolean | null = null;

/** Whether the Debug sub-tab shows: after the hidden switch in Settings, or with `?debug`. */
export function debugShown(): boolean {
  on ??= read(FLAG_KEY) === "1" || (typeof location !== "undefined" && new URLSearchParams(location.search).has("debug"));
  return on;
}

/** Switches the Debug sub-tab on or off after repeated clicks on a target. */
export function debugSwitch(target: HTMLElement, game: Game): void {
  let clicks = 0;
  let first = 0;
  target.addEventListener("click", () => {
    const now = performance.now();
    if (now - first > REVEAL_MS) {
      clicks = 0;
      first = now;
    }
    if (++clicks < REVEAL_CLICKS) return;
    clicks = 0;
    on = !debugShown();
    write(FLAG_KEY, on ? "1" : null);
    game.toast(on ? "Debug on" : "Debug off", "debug");
  });
}

/** Replaces the state with a JSON save and keeps the replaced state for Undo. */
function replace(game: Game, text: string): boolean {
  const before = serialize(game.s);
  if (!game.loadJson(text)) return false;
  write(UNDO_KEY, before);
  return true;
}

function saves(root: HTMLElement, game: Game): (s: State) => void {
  const sec = section(root, "Checkpoints");
  const pick = h("select");
  pick.setAttribute("aria-label", "Checkpoint");
  let list: Checkpoint[] | null = null;
  let asked = false;
  const fill = (text: string): void => {
    list = JSON.parse(text) as Checkpoint[];
    let group: HTMLOptGroupElement | null = null;
    list.forEach((c, i) => {
      if (group?.label !== c.group) {
        group = pick.appendChild(h("optgroup"));
        group.label = c.group;
      }
      group.appendChild(h("option", "", `${c.name} · ${duration(c.ms / 1000)}`)).value = String(i);
    });
  };
  const load = button("Load", () => {
    const c = list?.[Number(pick.value)];
    if (!c) return;
    const settings = { ...c.save.settings };
    for (const key of KEPT) settings[key] = game.s.settings[key];
    game.toast(replace(game, JSON.stringify({ ...c.save, settings })) ? c.name : "✗", "checkpoint");
  });
  const undo = button("Undo", () => {
    const text = read(UNDO_KEY);
    if (text) replace(game, text);
  });
  put(sec.box, put(h("div", "row"), pick, load, undo));
  const take = button("Take", () => {
    write(SNAP_KEY, serialize(game.s));
    game.toast("Snapshot", "snapshot");
  });
  const restore = button("Restore", () => {
    const text = read(SNAP_KEY);
    if (text) replace(game, text);
  });
  line(sec.box, "Snapshot", take, restore);
  const enterOracleBtn = button("Enter Ω₃", () => {
    write(UNDO_KEY, serialize(game.s));
    game.debugEnterOracle();
  });
  const compareBtn = button("Compare", () => {
    location.search = "?compare";
  });
  line(sec.box, "Post-Endgame", enterOracleBtn, compareBtn);
  return (s) => {
    if (!asked) {
      asked = true;
      void import("../../config/checkpoints.json?raw").then((m) => fill(m.default));
    }
    setOff(load, list === null);
    setOff(undo, !holds(UNDO_KEY));
    setOff(restore, !holds(SNAP_KEY));
    enterOracleBtn.textContent = inOracle(s) ? "Reset Ω₃" : "Enter Ω₃";
  };
}

function time(root: HTMLElement, game: Game): () => void {
  const sec = section(root, "Time");
  put(line(sec.box, "Skip").value, put(h("div", "picks"), ...SKIPS.map(([label, ms]) => button(label, () => game.skip(ms)))));
  const speeds = SPEEDS.map((k) => button(k === 0 ? "Pause" : `×${k}`, () => (game.speed = k)));
  put(line(sec.box, "Speed").value, put(h("div", "picks"), ...speeds));
  return () => speeds.forEach((b, i) => setPicked(b, game.speed === SPEEDS[i]));
}

function completions(root: HTMLElement, game: Game): (s: State) => void {
  const sec = section(root, "Completions");
  const inputs: { input: HTMLInputElement; get: (s: State) => number }[] = [];
  for (const row of CHALLENGE_ROWS) {
    const l = line(sec.box, `Challenges ${row[0]}–${row[row.length - 1]}`);
    for (const c of row) {
      const input = numberInput(0, completionCap(c), (v) => game.edit((s) => setCompletions(s, c, v)), `Challenge ${c}`);
      put(l.value, h("span", "faint", String(c)), input);
      inputs.push({ input, get: (s) => s.completions[c - 1] });
    }
  }
  for (const row of OMEGA_ROWS) {
    const l = line(sec.box, `Omega ${row[0]}–${row[row.length - 1]}`);
    for (const n of row) {
      const input = numberInput(0, Infinity, (v) => game.edit((s) => setOmegaCompletions(s, n, v)), `Omega Challenge ${n}`);
      input.step = "any";
      put(l.value, h("span", "faint", String(n)), input);
      inputs.push({ input, get: (s) => Math.round(omegaComp(s, n) * 100) / 100 });
    }
  }
  const all = (s: State): void => {
    for (let c = 1; c <= 8; c++) setCompletions(s, c, Math.max(s.completions[c - 1], CORE.completions));
  };
  line(sec.box, "Challenges 1–8", button("Complete", () => game.edit(all)));
  return (s) => {
    for (const { input, get } of inputs) setValue(input, get(s));
  };
}

function grants(root: HTMLElement, game: Game): (s: State) => void {
  const sec = section(root, "Grants");
  const rows = KNOBS.map((k) => ({ k, l: line(sec.box, k.name, button(k.step, () => game.edit(k.grow))) }));
  line(
    sec.box,
    "Side games",
    button("Win Arena", () => game.edit((s) => winArena(s))),
    button("Solve puzzles", () => game.edit(solvePuzzles)),
  );
  return (s) => {
    for (const { k, l } of rows) {
      const shown = k.shown(s);
      setShown(l.el, shown);
      if (shown) setHtmlOf(l.value, k.value(s), fmt);
    }
  };
}

function editor(root: HTMLElement, game: Game): void {
  const sec = section(root, "State");
  const area = h("textarea");
  area.spellcheck = false;
  area.setAttribute("aria-label", "State");
  const show = (): void => void (area.value = JSON.stringify(JSON.parse(serialize(game.s)), null, 1).replace(FLAT_ARRAY, (list) => list.replace(/\n\s*/g, " ")));
  const apply = (): void => game.toast(replace(game, area.value) ? "✓" : "✗", "state");
  put(sec.box, area, put(h("div", "row"), button("Read", show), button("Apply", apply)));
}

/** Creates the Debug view: bot checkpoints, snapshots, time, completions, grants, and the raw state. */
export function debugView(game: Game): View {
  const root = h("div", "debug");
  const parts = [saves(root, game), time(root, game), completions(root, game), grants(root, game)];
  editor(root, game);
  return {
    root,
    update: (s) => {
      for (const part of parts) part(s);
    },
  };
}
