import type { PuzzleSpec } from "../config";
import type { Run } from "../game/puzzles";
import { type Hy, parse } from "../math/cut";
import { HEAD_SHAPE } from "../view/textures";
import { TreeBuf } from "../view/tree";
import type { Game, PuzzleOverlay } from "./contract";
import { button, h, put, setClass, setHtml, setOff, setShown } from "./dom";
import { hint } from "./keys";
import { setPicked } from "./kit";

/** Names a tool, with the uses left when the puzzle gives more than one. */
const toolHtml = (name: string, left: number, uses = 0): string => (uses > 1 ? `${name} <b>${left} left</b>` : name);
export const TOOL_HINT = {
  brand: "No regrowth removes a plain head on a root neck without making copies. The counter changes as if a root head fell.",
  drain: "Label −1 lowers a label on a head or knot by one without regrowth.",
  note: "Bank sets the counter to 1 and adds the difference to the final score. Banked points do not affect regrowth.",
  freeze: "Freeze keeps the counter fixed for the rest of the attempt. Each root head cut adds 1 to the bank.",
  contest: "Contest turns alternate. Opponent actions do not use the cut budget.",
  portal: "While both portal ends remain, copies that would grow at the entrance grow at the exit.",
  dual: "Both hydras share the counter. A root head adds 1 on the + side or subtracts 1 on the − side, down to 0.",
  shape: "Match the target branches, heads and labels exactly. Root heads stay until cut.",
} as const;

const SIL_BUF = new TreeBuf();
const SIL_CACHE = new Map<string, string>();
const R1 = (x: number): string => String(Math.round(x * 10) / 10);

function headPath(cx: number, cy: number, r: number, angle: number): string {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const pt = (lx: number, ly: number): string => `${R1(cx + lx * c - ly * s)} ${R1(cy + lx * s + ly * c)}`;
  const { tipY, wingX, wingY, notchY } = HEAD_SHAPE;
  return `M${pt(0, tipY * r)}L${pt(wingX * r, wingY * r)}Q${pt(0, notchY * r)} ${pt(-wingX * r, wingY * r)}Z`;
}

/** Returns a hydra spec drawn as an SVG silhouette, in the warm or the cool palette. */
export function hydraSvg(specStr: string, cooling: boolean): string {
  const key = `${cooling ? 1 : 0}|${specStr}`;
  const cached = SIL_CACHE.get(key);
  if (cached !== undefined) return cached;
  const root = parse(specStr);
  SIL_BUF.reset();
  const walk = (n: Hy, parent: number): void => {
    for (const k of n.kids) {
      const i = SIL_BUF.child(parent, k.label);
      if (i >= 0) walk(k, i);
    }
  };
  walk(root, 0);
  SIL_BUF.rekey(true);
  SIL_BUF.layout();

  const b = SIL_BUF;
  let minX = -b.radius[0]! * 1.4;
  let maxX = b.radius[0]! * 1.4;
  let minY = -b.radius[0]! * 1.4;
  let maxY = b.radius[0]! * 1.25;
  for (let i = 1; i < b.count; i++) {
    const pad = b.radius[i]! * (b.kids[i] === 0 ? 1.8 : 1.4) + (b.kind[i]! > 0 ? b.radius[i]! * 2.4 : 0);
    minX = Math.min(minX, b.x[i]! - pad);
    maxX = Math.max(maxX, b.x[i]! + pad);
    minY = Math.min(minY, b.y[i]! - pad);
    maxY = Math.max(maxY, b.y[i]! + pad);
  }
  const margin = 12;
  minX -= margin;
  minY -= margin;
  const w = Math.max(80, maxX - minX + margin);
  const ht = Math.max(68, maxY - minY + margin);

  const necks: string[] = [];
  const bodies: string[] = [];
  const heads: string[] = [];
  const minis: string[] = [];
  const cls = cooling ? "sil-cool" : "sil-warm";

  for (let i = 1; i < b.count; i++) {
    const p = b.parent[i]!;
    const rose = b.kind[i] === 2 ? " rose" : "";
    necks.push(`<line class="sil-neck${rose}" x1="${R1(b.x[p]!)}" y1="${R1(b.y[p]!)}" x2="${R1(b.x[i]!)}" y2="${R1(b.y[i]!)}" stroke-width="${R1(Math.max(5.5, b.thick[i]! * 1.7))}"/>`);
  }
  const br = b.radius[0]!;
  bodies.push(`<circle class="sil-body" cx="0" cy="0" r="${R1(br)}"/>`);
  const sprout = (bx: number, by: number, dir: number, unit: number, label: number, rose: string): void => {
    const len = 1.65 * unit;
    const mr = 0.82 * unit;
    minis.push(`<circle class="sil-knot${rose}" cx="${R1(bx)}" cy="${R1(by)}" r="${R1(0.28 * unit)}"/>`);
    for (let j = 0; j < label; j++) {
      const a = dir + (label === 1 ? 0 : (j / (label - 1) - 0.5) * 1.85);
      const hx = bx + Math.sin(a) * len;
      const hy = by - Math.cos(a) * len;
      minis.push(`<line class="sil-neck${rose}" x1="${R1(bx)}" y1="${R1(by)}" x2="${R1(hx)}" y2="${R1(hy)}" stroke-width="${R1(Math.max(3.2, 0.28 * unit))}"/>`);
      minis.push(`<path class="sil-head${rose}" d="${headPath(hx, hy, mr, a)}"/>`);
    }
  };
  for (let i = 1; i < b.count; i++) {
    const x = b.x[i]!;
    const y = b.y[i]!;
    const r = b.radius[i]!;
    const kind = b.kind[i]!;
    const rose = kind === 2 ? " rose" : "";
    const p = b.parent[i]!;
    const dir = Math.atan2(x - b.x[p]!, -(y - b.y[p]!));
    if (b.kids[i]! > 0) {
      heads.push(`<circle class="sil-knot${rose}" cx="${R1(x)}" cy="${R1(y)}" r="${R1(Math.max(6.8, r * 1.3))}"/>`);
      if (kind > 0) {
        const tx = Math.sin(dir);
        const ty = -Math.cos(dir);
        sprout(x - ty * r, y + tx * r, dir + Math.PI / 2, r * 2.6, kind, rose);
      }
    } else {
      heads.push(`<path class="sil-head${rose}" d="${headPath(x, y, r * 1.12, dir)}"/>`);
      if (kind > 0) sprout(x + Math.sin(dir) * r * 1.45, y - Math.cos(dir) * r * 1.45, dir, r * 1.08, kind, rose);
    }
  }
  const svg = `<svg class="sil-svg ${cls}" viewBox="${R1(minX)} ${R1(minY)} ${R1(w)} ${R1(ht)}" aria-hidden="true">${necks.join("")}${bodies.join("")}${heads.join("")}${minis.join("")}</svg>`;
  SIL_CACHE.set(key, svg);
  return svg;
}

/** Renders the target silhouette HTML for a shape puzzle. */
export function silhouetteHtml(spec: PuzzleSpec): string {
  if (spec.goal !== "shape") return "";
  if (spec.hydra2 !== undefined) {
    return `<div class="sil-pair"><span class="sil-slot warm"><i class="sil-pol">+</i>${hydraSvg(spec.target ?? "", false)}</span><span class="sil-slot cool"><i class="sil-pol">−</i>${hydraSvg(spec.target2 ?? "", true)}</span></div>`;
  }
  return `<div class="sil-pair"><span class="sil-slot warm">${hydraSvg(spec.target ?? "", false)}</span></div>`;
}

/** Appends a labelled scoreboard cell. */
function cell(board: HTMLElement, label: string, ...parts: HTMLElement[]): void {
  board.append(put(h("div", "pz-cell"), h("div", "pz-lab", label), ...parts));
}

/** Creates the hidden puzzle overlay: scoreboard, turn, verdict, and controls. */
export function puzzleOverlay(game: Game): PuzzleOverlay {
  const root = h("div", "duel puzzle");
  const who = h("div", "who");
  const board = h("div", "pz-board");
  const goal = h("div", "pz-goal");
  const goalSub = h("div", "pz-sub");
  const target = h("div", "sil-hud");
  target.hidden = true;
  const count = h("div", "count");
  const total = h("div", "pz-sub");
  const pips = h("div", "cut-pips");
  pips.setAttribute("aria-hidden", "true");
  const cutsSub = h("div", "pz-sub");
  cell(board, "Goal", goal, target, goalSub);
  cell(board, "Counter", count, total);
  cell(board, "Cuts left", pips, cutsSub);
  const turn = h("div", "turn");
  const verdict = h("div", "verdict");
  const seatLabel = h("span", "seat-label", "Turn order");
  const first = button("First", () => game.puzzleSeat("first"), "primary");
  const second = button("Second", () => game.puzzleSeat("second"), "primary");
  const seats = put(h("div", "acts seats"), seatLabel, first, second);
  const brand = button("", () => game.puzzleArm("brand"), "tool brand");
  const drain = button("", () => game.puzzleArm("drain"), "tool drain");
  const note = button("", () => game.puzzleSing(), "tool note");
  const freeze = button("", () => game.puzzleFreeze(), "tool freeze");
  brand.setAttribute("aria-pressed", "false");
  drain.setAttribute("aria-pressed", "false");
  brand.title = TOOL_HINT.brand;
  drain.title = TOOL_HINT.drain;
  note.title = TOOL_HINT.note;
  freeze.title = TOOL_HINT.freeze;
  const next = button("Next", () => game.puzzleNext(), "small primary");
  const undo = button("Undo", () => game.puzzleUndo(), "small", hint("undo"));
  const restart = button("Restart", () => game.puzzleRestart(), "small");
  const end = button("Leave", () => game.puzzleLeave(), "small", hint("skip"));
  const acts = put(h("div", "acts"), brand, drain, note, freeze, next, undo, restart, end);
  root.hidden = true;
  put(root, who, board, put(h("div", "state"), turn, verdict), seats, acts);
  return {
    root,
    who,
    goal,
    goalSub,
    cutsSub,
    pips,
    target,
    count,
    total,
    turn,
    verdict,
    end,
    update: (run: Run | null, hasNext: boolean) => {
      if (!run) return;
      const { spec, pos } = run;
      const playing = run.phase === "play" && !run.crab;
      const lost = run.phase === "lost";
      const won = run.phase === "won";
      setShown(seats, run.phase === "seat");
      setShown(brand, (spec.brand ?? 0) > 0);
      setShown(drain, (spec.drain ?? 0) > 0);
      setShown(note, (spec.note ?? 0) > 0);
      setShown(freeze, (spec.freeze ?? 0) > 0);
      setShown(next, won && hasNext);
      setHtml(brand, toolHtml("No regrowth", pos.brand, spec.brand));
      setHtml(drain, toolHtml("Label −1", pos.drain, spec.drain));
      setHtml(note, toolHtml("Bank", pos.note, spec.note));
      setHtml(freeze, toolHtml("Freeze", pos.freeze, spec.freeze));
      setPicked(brand, run.weapon === "brand");
      setPicked(drain, run.weapon === "drain");
      setOff(brand, pos.brand === 0 || !playing);
      setOff(drain, pos.drain === 0 || !playing);
      setOff(note, pos.note === 0 || pos.n < 2 || pos.frozen || !playing);
      setOff(freeze, pos.freeze === 0 || pos.frozen || !playing);
      setOff(undo, run.history.length === 0);
      setClass(undo, "primary", lost && run.history.length > 0);
      setClass(restart, "primary", lost && run.history.length === 0);
    },
  };
}
