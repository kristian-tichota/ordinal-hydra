import { LEAVES, ROOT, ROUTE, ROUTES, TAB_GLYPHS, TOP, TREE, TREE_GLYPHS } from "../../config";
import { omegaUnlocked } from "../../game/omega";
import { singularityUnlocked } from "../../game/singularity";
import { belowPeak, challengesUnlocked, hadFunction, holds, inVerse, inductionCount, leafCount, peakOf, riseShare, rootClock, routeClocks, topLayer } from "../../game/rules";
import type { State } from "../../game/state";
import { RESET, type Reset, apples, canPlace, canRaiseRoot, leafPrice, leafTax, lemmas, needs, pickPreview, pickReset, placeLeaf, rootPrice, supported } from "../../game/tree";
import { type Confirm, type Guarded, runReset } from "../confirm";
import type { Box, Game } from "../contract";
import { button, h, put, setClass, setDescription, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { type Amount, ICON, RESET_NAME, appleCost, challengeName, duration, fmt, glyphSvg, prose, shortHtml, shortText, times } from "../format";
import { type View, faint, line, liveTip, section } from "../kit";
import type { Page } from "../tabs";
import type { Warning } from "../warning";


const SVG = "http://www.w3.org/2000/svg";
const PRICE_KEY = 1000;
const LABEL_ROOM = 58;
const TIP_GAP = 14;
const OPENS = ["Opens with a leaf in the layer below", "Opens with the leaf beside it", "Opens with both leaves below"];
function resetText(s: State, reset: Reset): string {
  if (reset === RESET.boost) return runReset(s);
  if (reset === RESET.collapse) return "everything a Collapse resets";
  if (reset === RESET.verse) return "the Incrementyverse ordinal";
  return "the ordinal, OP, and autoclickers";
}
const SHAPE = ["tapple", "tlemma"];

const clockText = (centi: number): string => times(centi / 100, 2);
const speedFactor = (x: number): string => `×${x < 1000 ? Number(x.toPrecision(5)) : shortText(x)}`;
const rootText = (n: number): string => `${n} / ${ROOT.apples.length}`;
const rootTip = (s: State): string => {
  const factor = rootClock(s);
  const next = rootPrice(s) ? ` The next level raises it to ×${factor + 1}.` : "";
  return `${ROOT.text} The speed factor is ×${factor}.${next}`;
};

/** Renders a price in Trophies and Pieces, leaving out a zero part. */
function priceHtml(key: number): string {
  const a = Math.floor(key / PRICE_KEY);
  const l = key % PRICE_KEY;
  return [a > 0 ? appleCost(a) : "", l > 0 ? ICON.lemmas + l : ""].filter(Boolean).join(" ");
}

interface Node {
  r: number;
  k: number;
  guard: Guarded;
  price: HTMLElement;
  x: number;
  y: number;
}

interface Edge {
  path: SVGPathElement;
  lit: (s: State) => boolean;
  d: () => string;
}

/** Creates the root row in the panel: its level and the button that raises it. */
function rootRow(game: Game, parent: HTMLElement): View {
  const more = button("", () => game.raiseRoot());
  const row = line(parent, ROOT.name, more);
  liveTip(row.el, rootTip, undefined, 0);
  const level = row.value;
  return {
    root: row.el,
    update: (s) => {
      const next = rootPrice(s);
      setTextOf(level, s.tree.root, rootText);
      setShown(more, next !== null);
      if (next) setHtmlOf(more, next.apples * PRICE_KEY + next.lemmas, priceHtml);
      setOff(more, !canRaiseRoot(s));
    },
  };
}

/** Returns a route's live state, or nothing while it holds no leaf or has no state beyond its leaves. */
function routeState(s: State, r: number): string {
  if (s.tree.held[r] === 0) return "";
  if (r === ROUTE.recurrence) {
    if (inVerse(s)) return "Peaks ignored in the Incrementyverse";
    if (!belowPeak(s)) return "At or above both peaks";
    const shifts = s.boostUnlocked && s.shifts < peakOf(s, 0);
    return shifts ? `Below the peak: ${s.shifts} / ${peakOf(s, 0)} Factor Shifts` : `Below the peak: ${shortHtml(s.boosts)} / ${shortHtml(peakOf(s, 1))} Factor Boosts`;
  }
  if (r === ROUTE.fixed) {
    const ramp = TREE.fixed.rampMin / (holds(s, ROUTE.fixed, 1) ? 2 : 1);
    return `Rise ${Math.floor(riseShare(s) * ramp)} / ${ramp} min`;
  }
  if (r === ROUTE.induction) return `${fmt(inductionCount(s))} achievements`;
  return "";
}

/** Lists the tax on a price: each currency whose routes multiply its leaves. */
function taxHtml(s: State, r: number, k: number): string {
  const tax = leafTax(s, r, k);
  const parts: string[] = [];
  if (tax.apples > 1) parts.push(prose(`Across ${tax.apples} routes, all Trophy leaf prices include a factor of $${tax.apples}$.`));
  if (tax.lemmas > 1) parts.push(prose(`Across ${tax.lemmas} routes, all Piece leaf prices include a factor of $${tax.lemmas}$.`));
  return parts.join(" ");
}

function leafEffect(s: State, r: number, k: number): string {
  const text = ROUTES[r].leaves[k].text;
  if (r === ROUTE.dilation && (k === 1 || k === 5)) return `${text}${omegaUnlocked(s) ? " and Omega Challenges" : ""}.`;
  if (r === ROUTE.fixed && k === 0) {
    const resets = [];
    if (!holds(s, r, 5)) resets.push("Factor Shifts");
    if (s.boostUnlocked) resets.push("Factor Boosts");
    if (s.collapse.unlocked) resets.push("Collapses");
    if (challengesUnlocked(s) && !holds(s, r, 3)) resets.push("Challenge completions");
    if (singularityUnlocked(s)) resets.push("Singularity level gains");
    if (s.verse.shifts) resets.push("Fractal Shifts");
    return resets.length ? `${text} The rise resets on ${resets.join(", ")}.` : text;
  }
  if (r === ROUTE.induction && k === TOP) {
    const layers = [];
    if (s.collapse.unlocked) layers.push("Collapse");
    if (topLayer(s) === 4) layers.push("Singularity level 2");
    if (omegaUnlocked(s)) layers.push("Omega Challenges");
    if (hadFunction(s, 41)) layers.push("the Portal");
    return layers.length ? `${text} The bonus applies to ${layers.join(", ")}.` : text;
  }
  if (r === ROUTE.dilation && k === TOP) {
    if (!supported(r, s.tree.held[r], k)) return `${text} For $n$ leaves, the speed factor is $${TREE.dilation.perLeaf}^n$.`;
    const n = leafCount(s.tree.held[r] | (1 << k));
    return `${text} With ${n} leaves, the speed factor is $${TREE.dilation.perLeaf}^{${n}}$, or ${speedFactor(TREE.dilation.perLeaf ** n)}.`;
  }
  if (r === ROUTE.induction && k === 3) {
    const rate = holds(s, r, 4) ? TREE.induction.high : TREE.induction.rate;
    const n = inductionCount(s);
    const factor = 1 + rate / 100;
    return `${text} For ${n} achievements, the factor is $${factor}^{${n}}$, or ${speedFactor(factor ** n)}.`;
  }
  return text;
}

function tipHtml(s: State, r: number, k: number): string {
  const status = [];
  if (holds(s, r, k)) {
    const reset = pickReset(s, r, k);
    const cost = reset === RESET.verse ? "resets the Incrementyverse ordinal" : `triggers a ${RESET_NAME[reset]} reset without rewards`;
    status.push(`Removal refunds this leaf and any unsupported leaves, then ${cost}.`);
  } else if (!supported(r, s.tree.held[r], k)) {
    status.push(OPENS[needs(r, k).length]);
  } else {
    const next = { ...s, tree: { ...s.tree, held: s.tree.held.slice() } };
    if (!placeLeaf(next, r, k)) {
      const price = leafPrice(s, r, k);
      const missing = Math.max(0, price.apples - apples(s)) * PRICE_KEY + Math.max(0, price.lemmas - lemmas(s));
      status.push(`This leaf needs ${priceHtml(missing)} more.`);
    } else if (k !== 2) {
      status.push(prose(`The route total after purchase is ${speedFactor(routeClocks(next)[r])}.`));
    }
    const tax = taxHtml(s, r, k);
    if (tax) status.push(tax);
  }
  return `<div class="tip-effect">${prose(leafEffect(s, r, k))}</div><div class="tip-status">${status.join("<br>")}</div>`;
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const completions = (s: State): number => sum(s.completions) + s.nineCompletions;

/** Whether removing leaf k of route r ends the Collapse run behind the warning overlay. */
const warned = (s: State, r: number, k: number): boolean => s.settings.warnTree && holds(s, r, k) && pickReset(s, r, k) === RESET.collapse;

/** Lists what removing leaf k of route r takes, read from the removal run on a copy. */
function lossHtml(s: State, r: number, k: number): string {
  const after = pickPreview(s, r, k);
  const gone = s.tree.held[r] & ~after.tree.held[r];
  const leaves = ROUTES[r].leaves.filter((_, j) => ((gone >> j) & 1) === 1).map((l) => l.name);
  const back = priceHtml((apples(after) - apples(s)) * PRICE_KEY + lemmas(after) - lemmas(s));
  const rows: string[] = [];
  const row = (name: string, from: Amount, to: Amount): void => void rows.push(`<li><span>${name}</span><b>${fmt(from)} → ${fmt(to)}</b></li>`);
  const fall = (name: string, from: number, to: number): void => {
    if (to < from) row(name, from, to);
  };
  fall("Factor Boosts", s.boosts, after.boosts);
  fall("Upgrades", s.upgrades.length, after.upgrades.length);
  fall("Challenge completions", completions(s), completions(after));
  fall("Factor Shifts", s.shifts, after.shifts);
  if (after.incrementy.lt(s.incrementy)) row("Incrementy", s.incrementy, after.incrementy);
  fall("Manifolds", s.manifolds, after.manifolds);
  fall("Incrementy upgrades", sum(s.iups), sum(after.iups));
  fall("Dark upgrades", sum(s.dark.ups), sum(after.dark.ups));
  fall("Dark Manifolds", s.dark.manifolds, after.dark.manifolds);
  fall("OP", s.op, after.op);
  if (s.challenge > 0 && after.challenge === 0) rows.push(`<li><span>${challengeName(s.challenge)}</span><b>left</b></li>`);
  const run = duration((s.playedMs - s.tree.resets[RESET.collapse - 1]) / 1000);
  return (
    `<p class="warn-lead">Collapse reset without Cardinals</p>` +
    `<p>Removes ${leaves.join(", ")} and returns ${back}. Ends the current Collapse run of ${run}.</p>` +
    `<ul class="warn-loss">${rows.join("")}</ul>` +
    `<p class="faint">To turn off this warning, use Options.</p>`
  );
}

const f1 = (x: number): string => x.toFixed(1);

/** Returns a vertical cubic curve between two points. */
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const m = f1((y1 + y2) / 2);
  return `M${f1(x1)} ${f1(y1)}C${f1(x1)} ${m} ${f1(x2)} ${m} ${f1(x2)} ${f1(y2)}`;
}

/** Returns a branch leaving a stem sideways, then turning up into a leaf. */
function branch(x1: number, y1: number, x2: number, y2: number): string {
  return `M${f1(x1)} ${f1(y1)}Q${f1(x2)} ${f1(y1)} ${f1(x2)} ${f1(y2)}`;
}

/** Returns a straight edge from a leaf to the node above. */
function rise(x1: number, y1: number, x2: number, y2: number): string {
  return `M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}`;
}

type Point = { x: number; y: number };

/** Creates the stage, its edge layer, the route labels, and the hover card. */
function treeShell(): { stage: HTMLElement; svg: SVGSVGElement; labels: { el: HTMLElement; factor: HTMLElement }[]; tip: HTMLElement } {
  const stage = h("div", "tree-stage");
  stage.hidden = true;
  const svg = document.createElementNS(SVG, "svg");
  svg.classList.add("tree-edges");
  stage.append(svg);
  const labels = ROUTES.map((spec) => {
    const el = stage.appendChild(h("div", "tree-route"));
    const factor = h("span", "route-factor");
    put(el, h("b", "", spec.name), factor);
    return { el, factor };
  });
  const tip = document.body.appendChild(h("div", "card tree-tip"));
  tip.style.margin = "0";
  tip.hidden = true;
  return { stage, svg, labels, tip };
}

/** Creates the root button on the stage and returns it with its level label. */
function rootButton(game: Game, stage: HTMLElement): { rootNode: HTMLButtonElement; rootLevel: HTMLElement } {
  const rootNode = stage.appendChild(button("", () => game.raiseRoot(), "tnode troot"));
  rootNode.innerHTML = `${glyphSvg(TAB_GLYPHS.tree, "g")}<small class="tnode-price"></small>`;
  rootNode.setAttribute("aria-label", ROOT.name);
  liveTip(rootNode, rootTip, undefined, 0);
  return { rootNode, rootLevel: rootNode.querySelector("small")! };
}

/** Creates a guarded button per leaf; show and hide follow hover and focus. */
function leafNodes(game: Game, confirm: Confirm, warn: Warning, stage: HTMLElement, show: (node: Node) => void, hide: (node: Node) => void): Node[] {
  const nodes: Node[] = [];
  ROUTES.forEach((spec, r) => {
    for (let k = 0; k < LEAVES; k++) {
      const leaf = spec.leaves[k];
      const guard = confirm.button("", {
        name: `Removing ${leaf.name}`,
        act: () => {
          if (!holds(game.s, r, k)) return game.placeLeaf(r, k);
          if (!warned(game.s, r, k)) return game.pickLeaf(r, k);
          warn.show({ title: `Remove ${leaf.name}?`, body: (s) => lossHtml(s, r, k), confirm: "Remove and reset", act: () => game.pickLeaf(r, k), valid: (s) => warned(s, r, k) });
        },
        enabled: (s) => holds(s, r, k) || canPlace(s, r, k),
        cls: `tnode ${k === TOP ? "ttop" : SHAPE[k % 2]}`,
        resets: (s) => (holds(s, r, k) && !warned(s, r, k) ? resetText(s, pickReset(s, r, k)) : ""),
      });
      guard.el.setAttribute("aria-label", leaf.name);
      guard.el.innerHTML = glyphSvg(TREE_GLYPHS[leaf.glyph], "g");
      const price = guard.el.appendChild(h("small", "tnode-price"));
      const node: Node = { r, k, guard, price, x: 0, y: 0 };
      const leave = (): void => hide(node);
      guard.el.addEventListener("pointerenter", () => show(node));
      guard.el.addEventListener("focus", () => {
        if (guard.el.matches(":focus-visible")) show(node);
      });
      guard.el.addEventListener("pointerleave", leave);
      guard.el.addEventListener("blur", leave);
      stage.append(guard.el);
      nodes.push(node);
    }
  });
  return nodes;
}

/** Creates the tree edges: stems through forks, branches to leaves, and rises to tops. */
function treeEdges(svg: SVGSVGElement, at: (r: number, k: number) => Node, forks: Point[][], rootSpot: Point): Edge[] {
  const edges: Edge[] = [];
  const edge = (lit: Edge["lit"], d: Edge["d"]): void => {
    const path = document.createElementNS(SVG, "path");
    svg.append(path);
    edges.push({ path, lit, d });
  };
  ROUTES.forEach((_, r) => {
    const fk = forks[r];
    const any = (s: State, layer: number): boolean => holds(s, r, 2 * layer) || holds(s, r, 2 * layer + 1);
    edge((s) => any(s, 0), () => curve(rootSpot.x, rootSpot.y, fk[0].x, fk[0].y));
    edge((s) => any(s, 1), () => curve(fk[0].x, fk[0].y, fk[1].x, fk[1].y));
    edge((s) => any(s, 2), () => curve(fk[1].x, fk[1].y, fk[2].x, fk[2].y));
    for (let k = 0; k < TOP; k++) edge((s) => holds(s, r, k), () => branch(fk[k >> 1].x, fk[k >> 1].y, at(r, k).x, at(r, k).y));
    for (const k of [TOP - 2, TOP - 1]) edge((s) => holds(s, r, k) && holds(s, r, TOP), () => rise(at(r, k).x, at(r, k).y, at(r, TOP).x, at(r, TOP).y));
  });
  return edges;
}

/** Shows the price, or the held and locked look, of one leaf. */
function updateNode(s: State, n: Node): void {
  const { r, k, guard, price } = n;
  const b = guard.el;
  const held = holds(s, r, k);
  const open = held || supported(r, s.tree.held[r], k);
  setClass(b, "tn-held", held);
  setClass(b, "tn-locked", !open);
  setDescription(b, open ? "" : OPENS[needs(r, k).length]);
  setClass(b, "tn-ready", !held && canPlace(s, r, k));
  setShown(price, !held && open);
  if (held || !open) return;
  const p = leafPrice(s, r, k);
  setHtmlOf(price, p.apples * PRICE_KEY + p.lemmas, priceHtml);
}

/** Creates the Tree tab: the root and live route states beside the staged tree. */
export function treePage(game: Game, confirm: Confirm, warn: Warning, viewport: () => Box): Page {
  const root = h("section", "page");
  const head = section(root, "Tree");
  const rootView = rootRow(game, head.box);
  const routeLines = ROUTES.map((spec) => faint(line(head.box, spec.name)));
  const { stage, svg, labels, tip } = treeShell();
  let hovered: Node | null = null;
  const { rootNode, rootLevel } = rootButton(game, stage);
  const rootSpot = { x: 0, y: 0 };
  const nodes = leafNodes(
    game,
    confirm,
    warn,
    stage,
    (node) => {
      hovered = node;
      placeTip();
    },
    (node) => {
      if (hovered === node) hovered = null;
      tip.hidden = true;
    },
  );
  const at = (r: number, k: number): Node => nodes[r * LEAVES + k];
  const forks = ROUTES.map(() => [0, 1, 2].map(() => ({ x: 0, y: 0 })));
  const edges = treeEdges(svg, at, forks, rootSpot);

  let laid = "";
  /** Places the stage over the viewport, a stem per route, and leaves beside stems. */
  const layout = (): void => {
    const box = viewport();
    const key = `${box.x}|${box.y}|${box.w}|${box.h}`;
    if (key === laid) return;
    laid = key;
    Object.assign(stage.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    tip.style.maxWidth = `${Math.max(0, box.w - 16)}px`;
    svg.setAttribute("viewBox", `0 0 ${box.w} ${box.h}`);
    const size = Math.max(32, Math.min(50, box.w / 19, box.h / 12));
    stage.style.setProperty("--node", `${size}px`);
    const top = LABEL_ROOM + size * 0.8;
    const bottom = box.h - size * 1.5;
    const span = bottom - top;
    const rows = [top + 0.68 * span, top + 0.46 * span, top + 0.24 * span];
    const gap = rows[0] - rows[1];
    const dx = Math.min(box.w / 15, size * 1.15);
    rootSpot.x = box.w / 2;
    rootSpot.y = bottom;
    rootNode.style.left = `${rootSpot.x}px`;
    rootNode.style.top = `${rootSpot.y}px`;
    ROUTES.forEach((_, r) => {
      const cx = (box.w * (r + 0.5)) / ROUTES.length;
      labels[r].el.style.left = `${cx}px`;
      for (let layer = 0; layer < 3; layer++) {
        forks[r][layer].x = cx;
        forks[r][layer].y = rows[layer] + gap * 0.34;
        for (const side of [0, 1]) {
          const n = at(r, 2 * layer + side);
          n.x = cx + (side === 0 ? -dx : dx);
          n.y = rows[layer];
        }
      }
      const t = at(r, TOP);
      t.x = cx;
      t.y = top;
    });
    for (const n of nodes) {
      n.guard.el.style.left = `${n.x}px`;
      n.guard.el.style.top = `${n.y}px`;
    }
    for (const e of edges) e.path.setAttribute("d", e.d());
  };

  /** Sets the hover card beside the hovered leaf, flipping at the stage edge. */
  const placeTip = (): void => {
    if (!hovered) return;
    if (stage.hidden) {
      tip.hidden = true;
      setHtml(tip, "");
      return;
    }
    setHtml(tip, tipHtml(game.s, hovered.r, hovered.k));
    tip.hidden = false;
    const box = stage.getBoundingClientRect();
    const reach = TIP_GAP + hovered.guard.el.offsetWidth / 2;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const leftward = hovered.k !== TOP && hovered.k % 2 === 0;
    let left = leftward ? hovered.x - reach - width : hovered.x + reach;
    if (left < 8) left = hovered.x + reach;
    if (left + width > box.width - 8) left = hovered.x - reach - width;
    let top = Math.max(8, Math.min(box.height - height - 8, hovered.y - 30));
    if (left < 8) {
      left = Math.max(8, Math.min(box.width - width - 8, hovered.x - width / 2));
      const y = box.top + hovered.y;
      top = y + reach + height <= window.innerHeight - 8 ? hovered.y + reach : hovered.y - reach - height;
    }
    tip.style.left = `${box.left + left}px`;
    tip.style.top = `${Math.max(8, Math.min(box.top + top, window.innerHeight - height - 8))}px`;
  };

  return {
    root,
    stage: true,
    shown: (open) => {
      if (open && !stage.isConnected) document.body.insertBefore(stage, document.getElementById("app"));
      setShown(stage, open);
      if (open) return;
      hovered = null;
      tip.hidden = true;
    },
    update: (s) => {
      rootView.update(s);
      routeLines.forEach((row, r) => {
        const state = routeState(s, r);
        setShown(row.el, state !== "");
        if (state) setHtml(row.value, state);
      });
      if (stage.hidden) return;
      layout();
      const clocks = routeClocks(s);
      labels.forEach((l, r) => setTextOf(l.factor, Math.round(clocks[r] * 100), clockText));
      setText(rootLevel, rootText(s.tree.root));
      setClass(rootNode, "tn-held", s.tree.root > 0);
      setClass(rootNode, "tn-ready", canRaiseRoot(s));
      for (const n of nodes) updateNode(s, n);
      for (const e of edges) setClass(e.path, "lit", e.lit(s));
      if (hovered) placeTip();
    },
  };
}
