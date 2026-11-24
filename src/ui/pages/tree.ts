import { LEAVES, ROOT, ROUTES, TAB_GLYPHS, TOP, TREE_GLYPHS } from "../../config";
import { clockSpeed, holds, routeClocks } from "../../game/rules";
import type { State } from "../../game/state";
import { RESET, type Reset, apples, canPlace, leafPrice, lemmas, pickReset, supported } from "../../game/tree";
import { type Confirm, type Guarded, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, appleCost, glyphSvg, prose, times } from "../format";
import { type View, faint, line, section } from "../kit";
import type { Page } from "../tabs";

type Box = { x: number; y: number; w: number; h: number };

const SVG = "http://www.w3.org/2000/svg";
const PRICE_KEY = 1000;
const LABEL_ROOM = 54;
const TIP_GAP = 14;
const TIP_W = 250;
const LAYER_NAMES = ["Layer 1", "Layer 2", "Layer 3", "Top"];
const RESET_TEXT: Record<Reset, string> = { [RESET.shift]: "the ordinal, OP, and autoclickers", [RESET.boost]: RUN_RESET, [RESET.collapse]: "everything a Collapse resets" };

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
  ends: () => [number, number, number, number];
}

/** Creates the root row in the panel: Golden Apples held in a clock factor. */
function rootRow(game: Game, parent: HTMLElement): View {
  const less = button("−", () => game.lowerRoot(), "small");
  less.title = `Resets ${RESET_TEXT[RESET.shift]}`;
  const more = button("", () => game.raiseRoot());
  const el = h("div", "row stack");
  const body = h("div", "grow");
  const level = h("b");
  const text = h("div", "note");
  text.innerHTML = prose(ROOT.text);
  put(body, put(h("div", "stack-head"), h("span", "name", ROOT.name), level), text);
  put(el, body, less, more);
  parent.append(el);
  return {
    root: el,
    update: (s) => {
      const n = s.tree.root;
      const next = ROOT.costs[n];
      setTextOf(level, n, rootText);
      setOff(less, n === 0);
      setShown(more, next !== undefined);
      if (next !== undefined) setHtmlOf(more, next, appleCost);
      setOff(more, next === undefined || apples(s) < next);
    },
  };
}

/** Fills the hover card for leaf k of route r: name, place in the tree, effect, and price or removal reset. */
function tipHtml(s: State, r: number, k: number): string {
  const spec = ROUTES[r].leaves[k];
  const price = leafPrice(s, r, k);
  let status: string;
  if (holds(s, r, k)) status = `Held · removing resets ${RESET_TEXT[pickReset(s, r, k)]}`;
  else if (!supported(s.tree.held[r], k)) status = k === TOP ? "Opens with both leaves below" : "Opens with a leaf in the layer below";
  else status = `${priceHtml(price.apples * PRICE_KEY + price.lemmas)}${canPlace(s, r, k) ? "" : " · not enough"}`;
  return `<div class="title"><span>${glyphSvg(TREE_GLYPHS[spec.glyph], "g")}${spec.name}</span></div><div class="faint">${ROUTES[r].name} · ${LAYER_NAMES[k >> 1]}</div><div class="tip-effect">${prose(spec.text)}</div><div class="tip-status">${status}</div>`;
}

/** Returns a vertical cubic curve between two points. */
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const m = ((y1 + y2) / 2).toFixed(1);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}C${x1.toFixed(1)} ${m} ${x2.toFixed(1)} ${m} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/** Creates the Tree tab: the panel holds the purse, clock, root, and routes; the stage shows the skill tree with a card on hover. */
export function treePage(game: Game, confirm: Confirm, viewport: () => Box): Page {
  const root = h("section", "page");
  const head = section(root, "Tree");
  const clock = faint(line(head.box, "Clock"));
  const rootView = rootRow(game, head.box);
  const routeLines = ROUTES.map((spec) => {
    const l = faint(line(head.box, spec.name));
    l.value.textContent = spec.text;
    return l.el.appendChild(h("b", "route-factor"));
  });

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
        cls: k === TOP ? "tnode ttop" : "tnode",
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
  const knots = ROUTES.map(() => [0, 1, 2].map(() => ({ x: 0, y: 0 })));

  const edges: Edge[] = [];
  const edge = (lit: Edge["lit"], ends: Edge["ends"]): void => {
    const path = document.createElementNS(SVG, "path");
    svg.append(path);
    edges.push({ path, lit, ends });
  };
  ROUTES.forEach((_, r) => {
    const kn = knots[r];
    const any = (s: State, layer: number): boolean => holds(s, r, 2 * layer) || holds(s, r, 2 * layer + 1);
    edge((s) => any(s, 0), () => [rootSpot.x, rootSpot.y, kn[0].x, kn[0].y]);
    for (let layer = 0; layer < 3; layer++) {
      for (const side of [0, 1]) {
        const k = 2 * layer + side;
        edge((s) => holds(s, r, k), () => [kn[layer].x, kn[layer].y, at(r, k).x, at(r, k).y]);
        if (layer < 2) edge((s) => holds(s, r, k) && any(s, layer + 1), () => [at(r, k).x, at(r, k).y, kn[layer + 1].x, kn[layer + 1].y]);
        else edge((s) => holds(s, r, k) && holds(s, r, TOP), () => [at(r, k).x, at(r, k).y, at(r, TOP).x, at(r, TOP).y]);
      }
    }
  });
  const knotDots = knots.flat().map(() => {
    const c = document.createElementNS(SVG, "circle");
    c.classList.add("tree-knot");
    svg.append(c);
    return c;
  });

  let laid = "";
  /** Places the stage over the viewport and the nodes on their layers; runs only when the viewport changes. */
  const layout = (): void => {
    const box = viewport();
    const key = `${box.x}|${box.y}|${box.w}|${box.h}`;
    if (key === laid) return;
    laid = key;
    Object.assign(stage.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    svg.setAttribute("viewBox", `0 0 ${box.w} ${box.h}`);
    const size = Math.max(34, Math.min(52, box.w / 18, box.h / 11));
    stage.style.setProperty("--node", `${size}px`);
    const top = LABEL_ROOM + size * 0.7;
    const bottom = box.h - size * 0.9;
    const span = bottom - top;
    const rows = [top + 0.7 * span, top + 0.47 * span, top + 0.24 * span];
    const dx = Math.min(box.w / 16, size * 1.05);
    rootSpot.x = box.w / 2;
    rootSpot.y = bottom;
    rootNode.style.left = `${rootSpot.x}px`;
    rootNode.style.top = `${rootSpot.y}px`;
    ROUTES.forEach((_, r) => {
      const cx = (box.w * (r + 0.5)) / ROUTES.length;
      labels[r].el.style.left = `${cx}px`;
      for (let layer = 0; layer < 3; layer++) {
        knots[r][layer].x = cx;
        knots[r][layer].y = layer === 0 ? top + 0.86 * span : (rows[layer] + rows[layer - 1]) / 2;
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
    knots.flat().forEach((p, i) => {
      knotDots[i].setAttribute("cx", p.x.toFixed(1));
      knotDots[i].setAttribute("cy", p.y.toFixed(1));
      knotDots[i].setAttribute("r", (size * 0.09).toFixed(1));
    });
    for (const e of edges) e.path.setAttribute("d", curve(...e.ends()));
  };

  /** Sets the hover card beside the hovered node, on the side with room. */
  const placeTip = (): void => {
    if (!hovered) return;
    setHtml(tip, tipHtml(game.s, hovered.r, hovered.k));
    tip.hidden = false;
    const reach = TIP_GAP + hovered.guard.el.offsetWidth / 2;
    const left = hovered.x < stage.clientWidth / 2 ? hovered.x + reach : hovered.x - reach - TIP_W;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, Math.min(stage.clientHeight - tip.offsetHeight - 8, hovered.y - 30))}px`;
  };

  const updateNode = (s: State, n: Node): void => {
    const { r, k, guard, price } = n;
    const b = guard.el;
    const held = holds(s, r, k);
    const open = held || supported(s.tree.held[r], k);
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
      const clocks = routeClocks(s);
      routeLines.forEach((f, r) => setTextOf(f, Math.round(clocks[r] * 100), factorText));
      if (stage.hidden) return;
      layout();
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
