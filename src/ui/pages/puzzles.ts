import { type EmblemId, GOAL_SIGN, PUZZLES, type PuzzleSpec, lemmasOf } from "../../config";
import { nextPuzzle, puzzleOpen, puzzleShown } from "../../game/puzzles";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, replay, setClass, setHtml, setOff, setShown, setText, setTitle } from "../dom";
import { ICON, emblemSvg, roman } from "../format";
import { texHtml } from "../tex";
import { liveTip, section, setPicked } from "../kit";
import { TOOL_HINT, hydraSvg, silhouetteHtml } from "../puzzle";
import { type Page, TAB, type Tabs } from "../tabs";

const COLS = 1 + Math.max(...PUZZLES.map((p) => p.at[0]));
const ROWS = 1 + Math.max(...PUZZLES.map((p) => p.at[1]));
const UNIT = 100;
const SVG = "http://www.w3.org/2000/svg";

const hasPortal = (spec: PuzzleSpec): boolean => spec.hydra.includes("<") || (spec.hydra2?.includes("<") ?? false);
const isDual = (spec: PuzzleSpec): boolean => spec.hydra2 !== undefined;
const signOf = (spec: PuzzleSpec): string => (spec.goal === "shape" ? ICON.shape : spec.byCuts ? "≤" : GOAL_SIGN[spec.goal]);
const midX = (spec: PuzzleSpec): number => (spec.at[0] + 0.5) * UNIT;
const midY = (spec: PuzzleSpec): number => (spec.at[1] + 0.5) * UNIT;
/** Draws a tool glyph once per use. */
const usesHtml = (glyph: EmblemId, n: number): string => emblemSvg(glyph, "g").repeat(n);

function previewTip(spec: PuzzleSpec): string {
  const start = `The counter starts at $${spec.n0}$. A deeper cut makes one copy per counter point. Each cut or tool use costs one of ${spec.cuts} actions.`;
  return [start, isDual(spec) ? TOOL_HINT.dual : "", spec.goal === "shape" ? TOOL_HINT.shape : ""].filter(Boolean).join("\n");
}

function badgesHtml(spec: PuzzleSpec): string {
  const parts: string[] = [];
  if (spec.kind === "contest") parts.push(`<i class="badge-dot">${emblemSvg("contest", "g")}</i>`);
  if (hasPortal(spec)) parts.push(`<i class="badge-dot act">${ICON.portal}</i>`);
  if (isDual(spec)) parts.push(`<i class="badge-dot ink">${ICON.dual}</i>`);
  if (spec.drain) parts.push(`<i class="badge-dot rose">${emblemSvg("label", "g")}</i>`);
  if (spec.freeze) parts.push(`<i class="badge-dot act">${emblemSvg("freeze", "g")}</i>`);
  if (spec.brand) parts.push(`<i class="badge-dot">${emblemSvg("rootNeck", "g")}</i>`);
  if (spec.note) parts.push(`<i class="badge-dot">${emblemSvg("drop", "g")}</i>`);
  const cls = parts.length >= 3 ? "badges compact" : "badges";
  return parts.length > 0 ? `<span class="${cls}" aria-hidden="true">${parts.join("")}</span>` : "";
}

/** Draws a puzzle's starting hydras and, for a shape goal, the target after an arrow. */
function pictureHtml(spec: PuzzleSpec): string {
  const second = spec.hydra2 !== undefined ? `<span class="sil-slot cool">${hydraSvg(spec.hydra2, true)}</span>` : "";
  const target = spec.goal === "shape" ? `<span class="pz-to">→</span>${silhouetteHtml(spec)}` : "";
  return `<div class="sil-pair"><span class="sil-slot warm">${hydraSvg(spec.hydra, false)}</span>${second}</div>${target}`;
}

/** Lists a puzzle's goal, its extra rules with their uses, and its Pieces. */
function cardTagsHtml(spec: PuzzleSpec): string {
  const tags: string[] = [];
  const tag = (cls: string, title: string, html: string): void => void tags.push(`<span class="tag ${cls}" data-tip="${title}">${html}</span>`);
  if (spec.byCuts) tag("strong-tag", `Clear all root necks with a final score $${GOAL_SIGN[spec.goal]} ${spec.count}$. Each remaining root head adds $1$ to the score.`, `≤ <b>${spec.cuts}</b> cuts`);
  else if (spec.goal !== "shape") tag("strong-tag", `The final score adds the counter, banked points and remaining root heads${isDual(spec) ? " on the $+$ side" : ""}.`, `Score ${GOAL_SIGN[spec.goal]} <b>${spec.count}</b>`);
  if (hasPortal(spec)) tag("act-tag", TOOL_HINT.portal, ICON.portal);
  if (spec.kind === "contest") tag("foe-tag", TOOL_HINT.contest, emblemSvg("contest", "g"));
  if (spec.brand) tag("foe-tag", TOOL_HINT.brand, usesHtml("rootNeck", spec.brand));
  if (spec.drain) tag("rose-tag", TOOL_HINT.drain, usesHtml("label", spec.drain));
  if (spec.note) tag("foe-tag", TOOL_HINT.note, usesHtml("drop", spec.note));
  if (spec.freeze) tag("act-tag", TOOL_HINT.freeze, usesHtml("freeze", spec.freeze));
  tag("", "Only the first solution awards Pieces for the Tree.", `${ICON.lemmas}+${lemmasOf(spec)}`);
  return tags.join("");
}

interface MapNode {
  spec: PuzzleSpec;
  b: HTMLButtonElement;
  name: string;
  wasWon: boolean;
}

interface MapEdge {
  path: SVGPathElement;
  from: PuzzleSpec;
  to: PuzzleSpec;
}

/** Legend entries in the order of legendFlags: an icon and a label each. */
const LEGEND: readonly [string, string, string][] = [
  [`<i class="badge-dot">${emblemSvg("contest", "g")}</i>`, "Contest", TOOL_HINT.contest],
  [`<i class="badge-dot">${emblemSvg("rootNeck", "g")}</i>`, "No regrowth", TOOL_HINT.brand],
  [`<i class="badge-dot">${emblemSvg("drop", "g")}</i>`, "Bank", TOOL_HINT.note],
  [`<i class="badge-dot rose">${emblemSvg("label", "g")}</i>`, "Label −1", TOOL_HINT.drain],
  [`<i class="badge-dot act">${emblemSvg("freeze", "g")}</i>`, "Freeze", TOOL_HINT.freeze],
  [`<i class="badge-dot act">${ICON.portal}</i>`, "Portal", TOOL_HINT.portal],
  [`<i class="badge-dot ink">${ICON.dual}</i>`, "Two hydras", TOOL_HINT.dual],
  [`<i class="shape-dot">${ICON.shape}</i>`, "Target shape", TOOL_HINT.shape],
  [`<i class="psi-dot"></i>`, texHtml("ψ"), "These puzzles unlock at the ψ scale or later."],
];

/** Returns, in LEGEND order, whether any shown puzzle has each mechanic. */
function legendFlags(s: State): boolean[] {
  const flags = LEGEND.map(() => false);
  for (const spec of PUZZLES) {
    if (!puzzleShown(s, spec)) continue;
    flags[0] ||= spec.kind === "contest";
    flags[1] ||= (spec.brand ?? 0) > 0;
    flags[2] ||= (spec.note ?? 0) > 0;
    flags[3] ||= (spec.drain ?? 0) > 0;
    flags[4] ||= (spec.freeze ?? 0) > 0;
    flags[5] ||= hasPortal(spec);
    flags[6] ||= isDual(spec);
    flags[7] ||= spec.goal === "shape";
    flags[8] ||= spec.gate.psi === true;
  }
  return flags;
}

/** Creates a node button per puzzle; enter and leave follow hover and focus. */
function mapNodes(game: Game, map: HTMLElement, enter: (spec: PuzzleSpec, b: HTMLButtonElement) => void, leave: (spec: PuzzleSpec) => void): MapNode[] {
  return PUZZLES.map((spec, i) => {
    const num = roman(i + 1);
    const name = `Puzzle ${num}`;
    const cls = ["node", spec.gate.psi ? "psi" : "", spec.at[0] === COLS - 1 ? "crown" : ""].filter(Boolean).join(" ");
    const b = map.appendChild(button("", () => game.puzzle(spec.id), cls));
    b.innerHTML = `<span class="sign">${signOf(spec)}</span><span class="num">${num}</span>${badgesHtml(spec)}`;
    b.style.left = `${((spec.at[0] + 0.5) / COLS) * 100}%`;
    b.style.top = `calc(var(--pz-row) * ${spec.at[1] + 0.5})`;
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-pressed", "false");
    b.dataset["mood"] = "fight";
    liveTip(b, () => previewTip(spec), (s) => puzzleOpen(s, spec));
    b.addEventListener("pointerenter", () => enter(spec, b));
    b.addEventListener("pointerleave", () => leave(spec));
    b.addEventListener("focus", () => enter(spec, b));
    b.addEventListener("blur", () => leave(spec));
    return { spec, b, name, wasWon: false };
  });
}

/** Draws a curve from each puzzle to every puzzle that it opens. */
function mapEdges(lines: SVGSVGElement, nodes: readonly MapNode[], byId: Map<string, MapNode>): MapEdge[] {
  return nodes.flatMap(({ spec }) =>
    spec.after.map((id) => {
      const from = byId.get(id)!.spec;
      const path = lines.appendChild(document.createElementNS(SVG, "path"));
      const bend = (midX(spec) - midX(from)) / 2;
      path.setAttribute("d", `M${midX(from)} ${midY(from)}C${midX(from) + bend} ${midY(from)} ${midX(spec) - bend} ${midY(spec)} ${midX(spec)} ${midY(spec)}`);
      if (spec.gate.psi) path.classList.add("psi");
      return { path, from, to: spec };
    }),
  );
}

/** Creates the Puzzles tab page: active card, progress bar, constellation map, and legend. */
export function puzzlesPage(game: Game, tabs: Tabs): Page {
  const root = h("section", "page");
  const now = { el: root.appendChild(h("div", "card puzzle-card")) };
  const pic = now.el.appendChild(h("div", "pz-pic sil-preview"));
  const tags = now.el.appendChild(h("div", "tags"));
  const side = now.el.appendChild(h("div", "pz-side"));
  const statusMark = h("span", "solved-mark");
  statusMark.innerHTML = ICON.check;
  const playBtn = button("Play", () => {
    if (shownSpec) game.puzzle(shownSpec.id);
  }, "small primary");
  put(side, statusMark, playBtn);

  const head = section(root, "Puzzles solved", undefined, "The total counts visible puzzles. Each puzzle requires all connected puzzles to its left.");
  const bar = head.box.appendChild(h("div", "bar puzzle-bar"));
  const fill = bar.appendChild(h("i"));
  const board = head.box.appendChild(h("div", "puzzle-board"));
  const map = board.appendChild(h("div", "puzzle-map"));
  map.style.height = `calc(var(--pz-row) * ${ROWS})`;
  const lines = map.appendChild(document.createElementNS(SVG, "svg"));
  lines.setAttribute("viewBox", `0 0 ${COLS * UNIT} ${ROWS * UNIT}`);
  lines.setAttribute("preserveAspectRatio", "none");
  lines.setAttribute("aria-hidden", "true");

  let hovered: PuzzleSpec | null = null;
  let shownSpec: PuzzleSpec | null = null;
  let prevShown = -1;
  let primedNodes = false;

  const nodes = mapNodes(
    game,
    map,
    (spec, b) => {
      if (!b.disabled) hovered = spec;
    },
    (spec) => {
      if (hovered === spec) hovered = null;
    },
  );
  const byId = new Map(nodes.map((n) => [n.spec.id, n]));
  const edges = mapEdges(lines, nodes, byId);
  const legend = head.box.appendChild(h("div", "puzzle-legend"));
  const legendItems = LEGEND.map(([iconHtml, label, tip]) => {
    const item = h("span", "leg-item");
    setTitle(item, tip);
    item.innerHTML = `${iconHtml}<span>${label}</span>`;
    return legend.appendChild(item);
  });

  /** Marks each shown node won, open, locked, or picked; returns the solved and shown counts. */
  const updateNodes = (s: State): [number, number] => {
    const run = game.puzzleRun();
    let won = 0;
    let shown = 0;
    for (const node of nodes) {
      const { spec, b } = node;
      const on = puzzleShown(s, spec);
      setShown(b, on);
      if (!on) continue;
      shown++;
      const solved = s.puzzles.includes(spec.id);
      const open = puzzleOpen(s, spec);
      if (solved) won++;
      if (primedNodes && solved && !node.wasWon) replay(b, "just-won");
      node.wasWon = solved;
      setClass(b, "won", solved);
      setClass(b, "open", open && !solved);
      setOff(b, !open);
      setPicked(b, run?.spec.id === spec.id);
    }
    primedNodes = true;
    return [won, shown];
  };

  /** Shows the played, hovered, next, or last puzzle. */
  const updateCard = (s: State): void => {
    const run = game.puzzleRun();
    if (hovered && !puzzleOpen(s, hovered)) hovered = null;
    if (shownSpec && !puzzleOpen(s, shownSpec)) shownSpec = null;
    const lastSolved = PUZZLES.find((p) => p.id === s.puzzles[s.puzzles.length - 1]) ?? null;
    const preview = run?.spec ?? hovered ?? nextPuzzle(s) ?? shownSpec ?? lastSolved;
    const changed = preview !== shownSpec;
    shownSpec = preview;
    setShown(now.el, preview !== null);
    if (!preview) return;
    const isActive = run?.spec.id === preview.id;
    const isSolved = s.puzzles.includes(preview.id);
    setClass(now.el, "active", isActive);
    setClass(now.el, "psi", preview.gate.psi === true);
    if (changed) {
      setTitle(pic, previewTip(preview));
      setHtml(pic, pictureHtml(preview));
      setHtml(tags, cardTagsHtml(preview));
    }
    setShown(statusMark, isSolved);
    setShown(playBtn, !isActive && puzzleOpen(s, preview));
    setText(playBtn, isSolved ? "Replay" : "Play");
  };

  return {
    root,
    watch: (s) => {
      let shown = 0;
      for (const spec of PUZZLES) if (puzzleShown(s, spec)) shown++;
      if (tabs.primed && prevShown >= 0 && shown > prevShown) tabs.flag(TAB.puzzles);
      prevShown = shown;
    },
    update: (s) => {
      const [won, shown] = updateNodes(s);
      for (const { path, from, to } of edges) {
        const on = puzzleShown(s, from) && puzzleShown(s, to);
        path.style.display = on ? "" : "none";
        const fromWon = on && s.puzzles.includes(from.id);
        const toWon = on && s.puzzles.includes(to.id);
        setClass(path, "lit", fromWon);
        setClass(path, "done", fromWon && toWon);
      }
      setText(head.value, `${won} / ${shown}`);
      fill.style.width = `${shown > 0 ? (won / shown) * 100 : 0}%`;
      setClass(bar, "all-won", shown > 0 && won === shown);
      const flags = legendFlags(s);
      legendItems.forEach((item, i) => setShown(item, flags[i]));
      setShown(legend, flags.some(Boolean));
      updateCard(s);
    },
  };
}
