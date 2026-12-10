import { GOAL_SIGN, PUZZLES, type PuzzleSpec, lemmasOf } from "../../config";
import { nextPuzzle, puzzleOpen, puzzleShown } from "../../game/puzzles";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, replay, setClass, setHtml, setOff, setShown, setText } from "../dom";
import { ICON, emblemSvg, prizeText, roman } from "../format";
import { card, section, setPicked } from "../kit";
import { silhouetteHtml } from "../puzzle";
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

function detailTagsHtml(spec: PuzzleSpec): string {
  const tags: string[] = [];
  if (spec.byCuts) tags.push(`<span class="tag strong-tag">≤ <b>${spec.cuts}</b> cuts</span>`);
  else if (spec.goal === "shape") {
    tags.push(`<span class="tag strong-tag">${ICON.shape}<b>Target</b></span>`);
    tags.push(`<span class="tag">${spec.cuts} cuts</span>`);
  } else {
    tags.push(`<span class="tag strong-tag">${GOAL_SIGN[spec.goal]} <b>${spec.count}</b></span>`);
    tags.push(`<span class="tag">${spec.cuts} cuts</span>`);
  }
  tags.push(`<span class="tag${spec.n0 === 0 ? " zero-tag" : ""}">Start counter ${spec.n0}</span>`);
  if (hasPortal(spec)) tags.push(`<span class="tag act-tag">${ICON.portal}Portal</span>`);
  if (isDual(spec)) tags.push(`<span class="tag">${ICON.dual}Two hydras</span>`);
  if (spec.kind === "contest") tags.push(`<span class="tag foe-tag">${emblemSvg("contest", "g")}Contest</span>`);
  if (spec.brand) tags.push(`<span class="tag foe-tag">${emblemSvg("rootNeck", "g")}No regrowth ×${spec.brand}</span>`);
  if (spec.drain) tags.push(`<span class="tag rose-tag">${emblemSvg("label", "g")}Label −1 ×${spec.drain}</span>`);
  if (spec.note) tags.push(`<span class="tag foe-tag">${emblemSvg("drop", "g")}Bank ×${spec.note}</span>`);
  if (spec.freeze) tags.push(`<span class="tag act-tag">${emblemSvg("freeze", "g")}Freeze ×${spec.freeze}</span>`);
  tags.push(`<span class="tag">${ICON.lemmas}+${prizeText("lemmas", lemmasOf(spec))}</span>`);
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
const LEGEND: readonly [string, string][] = [
  [`<i class="badge-dot">${emblemSvg("contest", "g")}</i>`, "Contest"],
  [`<i class="badge-dot">${emblemSvg("rootNeck", "g")}</i>`, "No regrowth"],
  [`<i class="badge-dot">${emblemSvg("drop", "g")}</i>`, "Bank"],
  [`<i class="badge-dot rose">${emblemSvg("label", "g")}</i>`, "Label −1"],
  [`<i class="badge-dot act">${emblemSvg("freeze", "g")}</i>`, "Freeze"],
  [`<i class="badge-dot act">${ICON.portal}</i>`, "Portal"],
  [`<i class="badge-dot ink">${ICON.dual}</i>`, "Two hydras"],
  [`<i class="shape-dot">${ICON.shape}</i>`, "Target"],
  [`<i class="psi-dot"></i>`, "ψ"],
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
  const now = card(root, "", "puzzle-card");
  const title = now.el.querySelector(".title > span")!;
  const tags = now.el.appendChild(h("div", "tags"));
  const silBox = now.el.appendChild(h("div", "sil-preview"));
  silBox.hidden = true;
  const statusMark = h("span", "solved-mark");
  statusMark.innerHTML = ICON.check;
  const playBtn = button("Play", () => {
    if (shownSpec) game.puzzle(shownSpec.id);
  }, "small primary");
  put(now.side, statusMark, playBtn);

  const head = section(root, "Puzzles");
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
  const legendItems = LEGEND.map(([iconHtml, label]) => {
    const item = h("span", "leg-item");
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

  let tallest = 0;
  /** Shows the played, hovered, next, or last puzzle; the card never shrinks. */
  const updateCard = (s: State): void => {
    const run = game.puzzleRun();
    const lastSolved = PUZZLES.find((p) => p.id === s.puzzles[s.puzzles.length - 1]) ?? null;
    const preview = run?.spec ?? hovered ?? nextPuzzle(s) ?? shownSpec ?? lastSolved;
    const changed = preview !== shownSpec;
    shownSpec = preview;
    setShown(now.el, preview !== null);
    if (!preview) return;
    const entry = byId.get(preview.id)!;
    const isActive = run?.spec.id === preview.id;
    const isSolved = s.puzzles.includes(preview.id);
    setClass(now.el, "active", isActive);
    setClass(now.el, "psi", preview.gate.psi === true);
    setHtml(title, preview.gate.psi ? `${entry.name}<span class="psi-tag">ψ</span>` : entry.name);
    setHtml(tags, detailTagsHtml(preview));
    setShown(silBox, preview.goal === "shape");
    if (preview.goal === "shape") setHtml(silBox, silhouetteHtml(preview));
    setShown(statusMark, isSolved);
    setShown(playBtn, !isActive && puzzleOpen(s, preview));
    setText(playBtn, isSolved ? "Replay" : "Play");
    if (!changed || now.el.offsetHeight <= tallest) return;
    tallest = now.el.offsetHeight;
    now.el.style.minHeight = `${tallest}px`;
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
