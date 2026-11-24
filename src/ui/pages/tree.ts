import { LEAVES, ROOT, ROUTE, ROUTES, TAB_GLYPHS, TOP, TREE, TREE_GLYPHS } from "../../config";
import { belowPeak, clockSpeed, holds, inductionCount, leafCount, peakOf, riseShare, routeClocks } from "../../game/rules";
import type { State } from "../../game/state";
import { RESET, type Reset, apples, canPlace, leafPrice, leafTax, lemmas, needs, pickReset, supported } from "../../game/tree";
import { type Confirm, type Guarded, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, appleCost, duration, fmt, glyphSvg, prose, times } from "../format";
import { type View, faint, line, section } from "../kit";
import type { Page } from "../tabs";

type Box = { x: number; y: number; w: number; h: number };

const SVG = "http://www.w3.org/2000/svg";
const PRICE_KEY = 1000;
const LABEL_ROOM = 58;
const TIP_GAP = 14;
const TIP_W = 250;
const LAYER_NAMES = ["Layer 1", "Layer 2", "Layer 3", "Top"];
const RESET_TEXT: Record<Reset, string> = { [RESET.shift]: "the ordinal, OP, and autoclickers", [RESET.boost]: RUN_RESET, [RESET.collapse]: "everything a Collapse resets" };
const RESET_NAME: Record<Reset, string> = { [RESET.shift]: "Factor Shift", [RESET.boost]: "Factor Boost", [RESET.collapse]: "Collapse" };
const SHAPE = ["tapple", "tlemma"];

const clockText = (centi: number): string => times(centi / 100, 2);
const purseHtml = (key: number): string => `${appleCost(Math.floor(key / PRICE_KEY))} ${ICON.lemmas}${key % PRICE_KEY}`;
const factorText = (centi: number): string => times(centi / 100, 2);
const rootText = (n: number): string => `${n}/${ROOT.costs.length}`;

/** Renders a price in Golden Apples and Lemmas, leaving out a zero part. */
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

/** Creates the root row in the panel: Golden Apples held in a clock factor. */
function rootRow(game: Game, parent: HTMLElement): View {
  const more = button("", () => game.raiseRoot());
  const el = h("div", "row stack");
  const body = h("div", "grow");
  const level = h("b");
  const text = h("div", "note");
  text.innerHTML = prose(ROOT.text);
  put(body, put(h("div", "stack-head"), h("span", "name", ROOT.name), level), text);
  put(el, body, more);
  parent.append(el);
  return {
    root: el,
    update: (s) => {
      const n = s.tree.root;
      const next = ROOT.costs[n];
      setTextOf(level, n, rootText);
      setShown(more, next !== undefined);
      if (next !== undefined) setHtmlOf(more, next, appleCost);
      setOff(more, next === undefined || apples(s) < next);
    },
  };
}

/** Returns a route's live state for the panel, or its description while it holds no leaf. */
function routeState(s: State, r: number): string {
  if (s.tree.held[r] === 0) return ROUTES[r].text;
  if (r === ROUTE.recurrence) {
    if (!belowPeak(s)) return "at the peak";
    const shifts = s.boostUnlocked && s.shifts < peakOf(s, 0);
    return shifts ? `below the peak: ${s.shifts}/${peakOf(s, 0)} Factor Shifts` : `below the peak: ${fmt(s.boosts)}/${fmt(peakOf(s, 1))} Factor Boosts`;
  }
  if (r === ROUTE.fixed) {
    const ramp = TREE.fixed.rampMin / (holds(s, ROUTE.fixed, 1) ? 2 : 1);
    return `rise ${Math.floor(riseShare(s) * ramp)}/${ramp} min`;
  }
  if (r === ROUTE.induction) return `count ${fmt(inductionCount(s))}`;
  return `${leafCount(s.tree.held[r])}/${LEAVES} leaves`;
}

/** Lists the tax on a price: each currency whose routes multiply its leaves. */
function taxHtml(s: State, r: number, k: number): string {
  const tax = leafTax(s, r, k);
  const parts: string[] = [];
  if (tax.apples > 1) parts.push(`${ICON.apples}×${tax.apples} for ${tax.apples} routes`);
  if (tax.lemmas > 1) parts.push(`${ICON.lemmas}×${tax.lemmas} for ${tax.lemmas} routes`);
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}

/** Fills the hover card for leaf k of route r: name, place in the tree, effect, and price or removal reset. */
function tipHtml(s: State, r: number, k: number): string {
  const spec = ROUTES[r].leaves[k];
  let status: string;
  if (holds(s, r, k)) {
    const kind = pickReset(s, r, k);
    status = `Removing: ${RESET_NAME[kind]} reset · last one ${duration((s.playedMs - s.tree.resets[kind - 1]) / 1000)} ago`;
  } else {
    const price = leafPrice(s, r, k);
    status = priceHtml(price.apples * PRICE_KEY + price.lemmas) + taxHtml(s, r, k);
    if (!supported(r, s.tree.held[r], k)) {
      const list = needs(r, k).map((j) => ROUTES[r].leaves[j].name);
      status += `<br>Opens with ${list.length ? list.join(" and ") : `a leaf in ${LAYER_NAMES[(k >> 1) - 1]}`}`;
    } else if (!canPlace(s, r, k)) status += " · not enough";
  }
  return `<div class="title"><span>${glyphSvg(TREE_GLYPHS[spec.glyph], "g")}${spec.name}</span></div><div class="faint">${ROUTES[r].name} · ${LAYER_NAMES[k >> 1]}</div><div class="tip-effect">${prose(spec.text)}</div><div class="tip-status">${status}</div>`;
}

const f1 = (x: number): string => x.toFixed(1);
const ROOT_HALF = 0.65;
const TOP_HALF = 0.673;

/** Returns path data for a straight segment. */
function seg(x1: number, y1: number, x2: number, y2: number): string {
  return `M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}`;
}

/** Returns a trunk from the root's top that rises with vertical ends into a stem base, then straight up to a row. */
function trunk(x1: number, y1: number, x2: number, base: number, row: number): string {
  const m = f1((y1 + base) / 2);
  return `M${f1(x1)} ${f1(y1)}C${f1(x1)} ${m} ${f1(x2)} ${m} ${f1(x2)} ${f1(base)}L${f1(x2)} ${f1(row)}`;
}

/** Creates the Tree tab: the panel holds the purse, clock, root, and route states; the stage shows the skill tree with a card on hover. */
export function treePage(game: Game, confirm: Confirm, viewport: () => Box): Page {
  const root = h("section", "page");
  const head = section(root, "Tree");
  const clock = faint(line(head.box, "Clock"));
  const rootView = rootRow(game, head.box);
  const routeLines = ROUTES.map((spec) => faint(line(head.box, spec.name)).value);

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
  const tip = stage.appendChild(h("div", "card tree-tip"));
  tip.hidden = true;
  let hovered: Node | null = null;

  const rootNode = stage.appendChild(button("", () => game.raiseRoot(), "tnode troot"));
  rootNode.innerHTML = `${glyphSvg(TAB_GLYPHS.tree, "g")}<small class="tnode-price"></small>`;
  rootNode.setAttribute("aria-label", ROOT.name);
  rootNode.title = `${ROOT.name} · ${ROOT.text}`;
  const rootLevel = rootNode.querySelector("small")!;
  const rootSpot = { x: 0, y: 0 };

  const nodes: Node[] = [];
  ROUTES.forEach((spec, r) => {
    for (let k = 0; k < LEAVES; k++) {
      const leaf = spec.leaves[k];
      const guard = confirm.button("", {
        name: `Removing ${leaf.name}`,
        act: () => (holds(game.s, r, k) ? game.pickLeaf(r, k) : game.placeLeaf(r, k)),
        enabled: (s) => holds(s, r, k) || canPlace(s, r, k),
        cls: `tnode ${k === TOP ? "ttop" : SHAPE[k % 2]}`,
        resets: (s) => (holds(s, r, k) ? RESET_TEXT[pickReset(s, r, k)] : ""),
      });
      guard.el.setAttribute("aria-label", leaf.name);
      guard.el.innerHTML = glyphSvg(TREE_GLYPHS[leaf.glyph], "g");
      const price = guard.el.appendChild(h("small", "tnode-price"));
      const node: Node = { r, k, guard, price, x: 0, y: 0 };
      const show = (): void => {
        hovered = node;
        placeTip();
      };
      const hide = (): void => {
        if (hovered === node) hovered = null;
        tip.hidden = true;
      };
      guard.el.addEventListener("pointerenter", show);
      guard.el.addEventListener("focus", show);
      guard.el.addEventListener("pointerleave", hide);
      guard.el.addEventListener("blur", hide);
      stage.append(guard.el);
      nodes.push(node);
    }
  });
  const at = (r: number, k: number): Node => nodes[r * LEAVES + k];
  const geo = { size: 0, base: 0, rows: [0, 0, 0] };
  const stemX = (r: number): number => at(r, TOP).x;

  const edges: Edge[] = [];
  const edge = (lit: Edge["lit"], d: Edge["d"]): void => {
    const path = document.createElementNS(SVG, "path");
    svg.append(path);
    edges.push({ path, lit, d });
  };
  ROUTES.forEach((_, r) => {
    const any = (s: State, layer: number): boolean => holds(s, r, 2 * layer) || holds(s, r, 2 * layer + 1);
    edge((s) => any(s, 0), () => trunk(rootSpot.x, rootSpot.y - ROOT_HALF * geo.size, stemX(r), geo.base, geo.rows[0]));
    edge((s) => any(s, 1), () => seg(stemX(r), geo.rows[0], stemX(r), geo.rows[1]));
    edge((s) => any(s, 2), () => seg(stemX(r), geo.rows[1], stemX(r), geo.rows[2]));
    for (let k = 0; k < TOP; k++) {
      const side = k % 2 === 0 ? -1 : 1;
      edge((s) => holds(s, r, k), () => seg(stemX(r), at(r, k).y, at(r, k).x - side * (geo.size / 2), at(r, k).y));
    }
    for (const k of [TOP - 2, TOP - 1]) {
      const side = k % 2 === 0 ? -1 : 1;
      edge((s) => holds(s, r, k) && holds(s, r, TOP), () => seg(at(r, k).x, at(r, k).y - geo.size / 2, at(r, TOP).x + side * TOP_HALF * geo.size, at(r, TOP).y));
    }
  });

  let laid = "";
  /** Places the stage over the viewport, a stem per route, and the leaves beside their stems; runs only when the viewport changes. */
  const layout = (): void => {
    const box = viewport();
    const key = `${box.x}|${box.y}|${box.w}|${box.h}`;
    if (key === laid) return;
    laid = key;
    Object.assign(stage.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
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
    geo.size = size;
    geo.rows = rows;
    geo.base = rows[0] + gap * 0.5;
    ROUTES.forEach((_, r) => {
      const cx = (box.w * (r + 0.5)) / ROUTES.length;
      labels[r].el.style.left = `${cx}px`;
      for (let layer = 0; layer < 3; layer++) {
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

  /** Sets the hover card beside the hovered leaf, away from its stem, flipping when it would leave the stage. */
  const placeTip = (): void => {
    if (!hovered) return;
    setHtml(tip, tipHtml(game.s, hovered.r, hovered.k));
    tip.hidden = false;
    const reach = TIP_GAP + hovered.guard.el.offsetWidth / 2;
    const leftward = hovered.k !== TOP && hovered.k % 2 === 0;
    let left = leftward ? hovered.x - reach - TIP_W : hovered.x + reach;
    if (left < 8) left = hovered.x + reach;
    if (left + TIP_W > stage.clientWidth - 8) left = hovered.x - reach - TIP_W;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, Math.min(stage.clientHeight - tip.offsetHeight - 8, hovered.y - 30))}px`;
  };

  const updateNode = (s: State, n: Node): void => {
    const { r, k, guard, price } = n;
    const b = guard.el;
    const held = holds(s, r, k);
    const open = held || supported(r, s.tree.held[r], k);
    setClass(b, "tn-held", held);
    setClass(b, "tn-locked", !open);
    setClass(b, "tn-ready", !held && canPlace(s, r, k));
    setShown(price, !held && open);
    if (held || !open) return;
    const p = leafPrice(s, r, k);
    setHtmlOf(price, p.apples * PRICE_KEY + p.lemmas, priceHtml);
  };

  return {
    root,
    shown: (open) => {
      if (open && !stage.isConnected) document.body.insertBefore(stage, document.getElementById("app"));
      setShown(stage, open);
      if (open) return;
      hovered = null;
      tip.hidden = true;
    },
    update: (s) => {
      setHtmlOf(head.value, Math.max(0, apples(s)) * PRICE_KEY + Math.max(0, lemmas(s)), purseHtml);
      setTextOf(clock.value, Math.round(clockSpeed(s) * 100), clockText);
      rootView.update(s);
      routeLines.forEach((el, r) => setText(el, routeState(s, r)));
      if (stage.hidden) return;
      layout();
      const clocks = routeClocks(s);
      labels.forEach((l, r) => setTextOf(l.factor, Math.round(clocks[r] * 100), factorText));
      setText(rootLevel, rootText(s.tree.root));
      setClass(rootNode, "tn-held", s.tree.root > 0);
      const next = ROOT.costs[s.tree.root];
      setClass(rootNode, "tn-ready", next !== undefined && apples(s) >= next);
      for (const n of nodes) updateNode(s, n);
      for (const e of edges) setClass(e.path, "lit", e.lit(s));
      if (hovered) placeTip();
    },
  };
}
