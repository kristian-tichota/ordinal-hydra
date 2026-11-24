import { LEAVES, ROOT, ROUTES, TOP } from "../../config";
import { clockSpeed, holds, routeClocks } from "../../game/rules";
import type { State } from "../../game/state";
import { RESET, type Reset, apples, canPlace, leafPrice, lemmas, pickReset, supported } from "../../game/tree";
import { type Confirm, type Guarded, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, appleCost, prose, times } from "../format";
import { type View, faint, line, section } from "../kit";
import type { Page } from "../tabs";

const PRICE_KEY = 1000;
const clockText = (centi: number): string => times(centi / 100, 2);
const purseHtml = (key: number): string => `${appleCost(Math.floor(key / PRICE_KEY))} ${ICON.lemmas}${key % PRICE_KEY}`;
const factorText = (centi: number): string => (centi === 100 ? "" : times(centi / 100, 2));

/** Renders a price in Golden Apples and Lemmas, leaving out a zero part. */
function priceHtml(key: number): string {
  const a = Math.floor(key / PRICE_KEY);
  const l = key % PRICE_KEY;
  return [a > 0 ? appleCost(a) : "", l > 0 ? ICON.lemmas + l : ""].filter(Boolean).join(" ");
}

const RESET_TEXT: Record<Reset, string> = { [RESET.shift]: "the ordinal, OP, and autoclickers", [RESET.boost]: RUN_RESET, [RESET.collapse]: "everything a Collapse resets" };

interface Leaf {
  r: number;
  k: number;
  guard: Guarded;
  cost: HTMLElement;
}

/** Creates the root row: Golden Apples held in a clock factor. */
function rootRow(game: Game, parent: HTMLElement): View {
  const less = button("−", () => game.lowerRoot(), "small");
  const more = button("", () => game.raiseRoot());
  const el = h("div", "row stack");
  const body = h("div", "grow");
  const level = h("b");
  const text = h("div", "note");
  text.innerHTML = prose(ROOT.text);
  put(body, put(h("div", "stack-head"), h("span", "name", ROOT.name), level), text);
  put(el, body, less, more);
  parent.append(el);
  const levelText = (n: number): string => `${n}/${ROOT.costs.length}`;
  return {
    root: el,
    update: (s) => {
      const n = s.tree.root;
      const next = ROOT.costs[n];
      setTextOf(level, n, levelText);
      setOff(less, n === 0);
      setShown(more, next !== undefined);
      if (next !== undefined) setHtmlOf(more, next, appleCost);
      setOff(more, next === undefined || apples(s) < next);
    },
  };
}

/** Creates one leaf button: an open leaf is placed on press; a held one is removed, which resets the run by its depth. */
function leafButton(game: Game, confirm: Confirm, r: number, k: number): Leaf {
  const spec = ROUTES[r].leaves[k];
  const guard = confirm.button("", {
    name: `Removing ${ROUTES[r].name}`,
    act: () => (holds(game.s, r, k) ? game.pickLeaf(r, k) : game.placeLeaf(r, k)),
    enabled: (s) => holds(s, r, k) || canPlace(s, r, k),
    cls: k === TOP ? "leaf leaf-top" : "leaf",
    resets: (s) => (holds(s, r, k) ? RESET_TEXT[pickReset(s, r, k)] : ""),
  });
  const text = h("span", "leaf-text");
  text.innerHTML = prose(spec.text);
  const cost = h("small", "leaf-cost");
  put(guard.el, text, cost);
  return { r, k, guard, cost };
}

const resetHint = (kind: number): string => (kind > 0 ? `Removing resets ${RESET_TEXT[kind as Reset]}` : "");

function updateLeaf(s: State, leaf: Leaf): void {
  const { r, k, guard, cost } = leaf;
  const b = guard.el;
  const held = holds(s, r, k);
  setClass(b, "held", held);
  setClass(b, "locked", !held && !supported(s.tree.held[r], k));
  setShown(cost, !held);
  guard.update(s);
  const kind = String(held ? pickReset(s, r, k) : 0);
  if (b.dataset["reset"] !== kind) {
    b.dataset["reset"] = kind;
    b.title = resetHint(Number(kind));
  }
  if (held) return;
  const price = leafPrice(s, r, k);
  setHtmlOf(cost, price.apples * PRICE_KEY + price.lemmas, priceHtml);
}

/** Creates the Tree tab: one root and four routes whose leaves Golden Apples and Lemmas buy. */
export function treePage(game: Game, confirm: Confirm): Page {
  const root = h("section", "page");
  const head = section(root, "Tree");
  const clock = faint(line(head.box, "Clock"));
  const rootView = rootRow(game, head.box);
  const grid = head.box.appendChild(h("div", "tree-routes"));
  const routes = ROUTES.map((spec, r) => {
    const box = grid.appendChild(h("div", "route"));
    const title = put(h("div", "route-head"), h("span", "name", spec.name), h("span", "note", spec.text));
    const factor = title.appendChild(h("b", "route-factor"));
    const leaves = h("div", "leaves");
    const list = Array.from({ length: LEAVES }, (_, k) => leafButton(game, confirm, r, k));
    put(leaves, ...list.map((l) => l.guard.el));
    put(box, title, leaves);
    return { factor, list };
  });
  return {
    root,
    update: (s) => {
      setHtmlOf(head.value, Math.max(0, apples(s)) * PRICE_KEY + Math.max(0, lemmas(s)), purseHtml);
      setTextOf(clock.value, Math.round(clockSpeed(s) * 100), clockText);
      rootView.update(s);
      const clocks = routeClocks(s);
      routes.forEach(({ factor, list }, r) => {
        setTextOf(factor, Math.round(clocks[r] * 100), factorText);
        for (const leaf of list) updateLeaf(s, leaf);
      });
    },
  };
}
