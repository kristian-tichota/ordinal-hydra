import { GOAL_SIGN, PUZZLES, type PuzzleSpec, THEOREMS } from "../../config";
import { lemmas, lemmasEarned } from "../../game/lemmas";
import { nextPuzzle, puzzleOpen, puzzleShown } from "../../game/puzzles";
import type { Game } from "../contract";
import { button, h, put, replay, setClass, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, emblemSvg } from "../format";
import { type View, card, section, setPicked } from "../kit";
import { silhouetteHtml } from "../puzzle";
import type { Notice } from "../section";
import type { Page } from "../tabs";

const COLS = 1 + Math.max(...PUZZLES.map((p) => p.at[0]));
const ROWS = 1 + Math.max(...PUZZLES.map((p) => p.at[1]));
const UNIT = 100;
const SVG = "http://www.w3.org/2000/svg";
const ROMAN: readonly [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

function roman(n: number): string {
  let out = "";
  for (const [value, mark] of ROMAN) for (; n >= value; n -= value) out += mark;
  return out;
}

const hasPortal = (spec: PuzzleSpec): boolean => spec.hydra.includes("<") || (spec.hydra2?.includes("<") ?? false);
const isDual = (spec: PuzzleSpec): boolean => spec.hydra2 !== undefined;
const signOf = (spec: PuzzleSpec): string => (spec.goal === "shape" ? ICON.shape : spec.byCuts ? "≤" : GOAL_SIGN[spec.goal]);
const midX = (spec: PuzzleSpec): number => (spec.at[0] + 0.5) * UNIT;
const midY = (spec: PuzzleSpec): number => (spec.at[1] + 0.5) * UNIT;

function badgesHtml(spec: PuzzleSpec): string {
  const parts: string[] = [];
  if (spec.kind === "contest") parts.push(`<i class="badge-dot">${emblemSvg("pincer", "g")}</i>`);
  if (hasPortal(spec)) parts.push(`<i class="badge-dot act">${ICON.portal}</i>`);
  if (isDual(spec)) parts.push(`<i class="badge-dot ink">${ICON.dual}</i>`);
  if (spec.drain) parts.push(`<i class="badge-dot rose">${emblemSvg("drop", "g")}</i>`);
  if (spec.freeze) parts.push(`<i class="badge-dot act">${emblemSvg("arrow", "g")}</i>`);
  if (spec.brand) parts.push(`<i class="badge-dot">${emblemSvg("flame", "g")}</i>`);
  if (spec.note) parts.push(`<i class="badge-dot">${emblemSvg("note", "g")}</i>`);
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
  tags.push(`<span class="tag${spec.n0 === 0 ? " zero-tag" : ""}">n₀ = ${spec.n0}</span>`);
  if (hasPortal(spec)) tags.push(`<span class="tag act-tag">${ICON.portal}Portal</span>`);
  if (isDual(spec)) tags.push(`<span class="tag">${ICON.dual}Dual +/−</span>`);
  if (spec.kind === "contest") tags.push(`<span class="tag foe-tag">${emblemSvg("pincer", "g")}Contest</span>`);
  if (spec.brand) tags.push(`<span class="tag foe-tag">${emblemSvg("flame", "g")}Brand ×${spec.brand}</span>`);
  if (spec.drain) tags.push(`<span class="tag rose-tag">${emblemSvg("drop", "g")}Drain ×${spec.drain}</span>`);
  if (spec.note) tags.push(`<span class="tag foe-tag">${emblemSvg("note", "g")}Note ×${spec.note}</span>`);
  if (spec.freeze) tags.push(`<span class="tag act-tag">${emblemSvg("arrow", "g")}Freeze ×${spec.freeze}</span>`);
  return tags.join("");
}

const lemmaHtml = (n: number): string => ICON.lemmas + n;

/** Creates the Theorems view: Lemmas from solved puzzles held in main-game clock speed-ups, movable at any time. */
function theoremsView(game: Game, root: HTMLElement): View {
  const head = section(root, "Lemmas");
  const rows = THEOREMS.map((spec, i) => {
    const less = button("−", () => game.lowerTheorem(i), "small");
    const more = button("", () => game.raiseTheorem(i));
    const el = h("div", "row stack");
    const body = h("div", "grow");
    const level = h("b");
    const text = h("div", "note", spec.text);
    put(body, put(h("div", "stack-head"), h("span", "name", spec.name), level), text);
    put(el, body, less, more);
    head.box.append(el);
    const levelText = (n: number): string => `${n}/${spec.costs.length}`;
    return { spec, i, less, more, level, levelText };
  });
  return {
    root: head.box,
    update: (s) => {
      setShown(head.box, lemmasEarned(s) > 0);
      const have = lemmas(s);
      setHtmlOf(head.value, have, lemmaHtml);
      for (const { spec, i, less, more, level, levelText } of rows) {
        const n = s.theorems[i] ?? 0;
        const next = spec.costs[n];
        setTextOf(level, n, levelText);
        setOff(less, n === 0);
        setShown(more, next !== undefined);
        if (next !== undefined) setHtmlOf(more, next, lemmaHtml);
        setOff(more, next === undefined || have < next);
      }
    },
  };
}

/** Creates the Puzzles tab page: active card, progress bar, constellation map, legend, and Theorems. */
export function puzzlesPage(game: Game, notice: Notice): Page {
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

  const nodes = PUZZLES.map((spec, i) => {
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
    b.addEventListener("pointerenter", () => {
      if (!b.disabled) hovered = spec;
    });
    b.addEventListener("pointerleave", () => {
      if (hovered === spec) hovered = null;
    });
    b.addEventListener("focus", () => {
      if (!b.disabled) hovered = spec;
    });
    b.addEventListener("blur", () => {
      if (hovered === spec) hovered = null;
    });
    return { spec, b, name, wasWon: false };
  });

  const byId = new Map(nodes.map((n) => [n.spec.id, n]));
  const edges = nodes.flatMap(({ spec }) =>
    spec.after.map((id) => {
      const from = byId.get(id)!.spec;
      const path = lines.appendChild(document.createElementNS(SVG, "path"));
      const bend = (midX(spec) - midX(from)) / 2;
      path.setAttribute("d", `M${midX(from)} ${midY(from)}C${midX(from) + bend} ${midY(from)} ${midX(spec) - bend} ${midY(spec)} ${midX(spec)} ${midY(spec)}`);
      if (spec.gate.psi) path.classList.add("psi");
      return { path, from, to: spec };
    }),
  );

  const legend = head.box.appendChild(h("div", "puzzle-legend"));
  const legendItem = (iconHtml: string, label: string): HTMLElement => {
    const item = h("span", "leg-item");
    item.innerHTML = `${iconHtml}<span>${label}</span>`;
    return legend.appendChild(item);
  };
  const legContest = legendItem(`<i class="badge-dot">${emblemSvg("pincer", "g")}</i>`, "Contest");
  const legBrand = legendItem(`<i class="badge-dot">${emblemSvg("flame", "g")}</i>`, "Brand");
  const legNote = legendItem(`<i class="badge-dot">${emblemSvg("note", "g")}</i>`, "Note");
  const legDrain = legendItem(`<i class="badge-dot rose">${emblemSvg("drop", "g")}</i>`, "Drain");
  const legFreeze = legendItem(`<i class="badge-dot act">${emblemSvg("arrow", "g")}</i>`, "Freeze");
  const legPortal = legendItem(`<i class="badge-dot act">${ICON.portal}</i>`, "Portal");
  const legDual = legendItem(`<i class="badge-dot ink">${ICON.dual}</i>`, "Dual +/−");
  const legShape = legendItem(`<i class="shape-dot">${ICON.shape}</i>`, "Target");
  const legPsi = legendItem(`<i class="psi-dot"></i>`, "ψ");
  const theorems = theoremsView(game, root);

  return {
    root,
    watch: (s) => {
      let shown = 0;
      for (const spec of PUZZLES) if (puzzleShown(s, spec)) shown++;
      if (notice.primed() && prevShown >= 0 && shown > prevShown) notice.flag();
      prevShown = shown;
    },
    update: (s) => {
      theorems.update(s);
      const run = game.puzzleRun();
      let won = 0;
      let shown = 0;
      let hasContest = false;
      let hasBrand = false;
      let hasNote = false;
      let hasDrain = false;
      let hasFreeze = false;
      let hasPort = false;
      let hasDual = false;
      let hasShape = false;
      let hasPsi = false;

      for (const node of nodes) {
        const { spec, b } = node;
        const on = puzzleShown(s, spec);
        setShown(b, on);
        if (!on) continue;
        shown++;
        hasContest ||= spec.kind === "contest";
        hasBrand ||= (spec.brand ?? 0) > 0;
        hasNote ||= (spec.note ?? 0) > 0;
        hasDrain ||= (spec.drain ?? 0) > 0;
        hasFreeze ||= (spec.freeze ?? 0) > 0;
        hasPort ||= hasPortal(spec);
        hasDual ||= isDual(spec);
        hasShape ||= spec.goal === "shape";
        hasPsi ||= spec.gate.psi === true;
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

      for (const { path, from, to } of edges) {
        const on = puzzleShown(s, from) && puzzleShown(s, to);
        path.style.display = on ? "" : "none";
        const fromWon = on && s.puzzles.includes(from.id);
        const toWon = on && s.puzzles.includes(to.id);
        setClass(path, "lit", fromWon);
        setClass(path, "done", fromWon && toWon);
      }

      setText(head.value, `${won}/${shown}`);
      fill.style.width = `${shown > 0 ? (won / shown) * 100 : 0}%`;
      setClass(bar, "all-won", shown > 0 && won === shown);

      setShown(legContest, hasContest);
      setShown(legBrand, hasBrand);
      setShown(legNote, hasNote);
      setShown(legDrain, hasDrain);
      setShown(legFreeze, hasFreeze);
      setShown(legPortal, hasPort);
      setShown(legDual, hasDual);
      setShown(legShape, hasShape);
      setShown(legPsi, hasPsi);
      setShown(legend, hasContest || hasBrand || hasNote || hasDrain || hasFreeze || hasPort || hasDual || hasShape || hasPsi);

      const preview = run?.spec ?? hovered ?? nextPuzzle(s);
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
    },
  };
}
