import { CURRENCY_GLYPHS, DUMMY_MENU as MENU } from "../config";
import type { DummyAction, DummyMenu } from "../game/dummy";
import type { Game } from "./contract";
import { h, setClass, setShown, setTitle } from "./dom";
import { glyphSvg } from "./format";
import { texHtml } from "./tex";

const SHORT_FIT = 0.7;
const TALL = 3;
const MIN_FIT = 0.4;
const EDGE = 16;
const ARROW_GAP = 8;
const NEXT_ALPHA = 0.62;
const BESIDE = 0.8;
const REFIT = 4;

const ACTIONS: readonly { action: DummyAction; html: string; name: string; tip(m: DummyMenu): string; has(m: DummyMenu): boolean; can(m: DummyMenu): boolean }[] = [
  { action: "grow", html: glyphSvg(CURRENCY_GLYPHS.incrementy, "g"), name: "Add", tip: (m) => m.canGrow ? "Add a head to this node." : "Adding a head would exceed the node, depth or ordinal limit.", has: (m) => m.hasGrow, can: (m) => m.canGrow },
  { action: "label", html: "<b>Ω</b>", name: "Label", tip: (m) => !m.canLabel ? "Raising the label would exceed the ordinal limit." : m.nextLabel ? `Raise the label to ${m.nextLabel}.` : "Return to a plain node at the label or ordinal limit.", has: (m) => m.hasLabel, can: (m) => m.canLabel },
  { action: "prune", html: glyphSvg(CURRENCY_GLYPHS.decrementy, "g"), name: "Prune", tip: () => "Prune this node and everything above it without regrowth.", has: (m) => m.hasPrune, can: () => true },
];

function tower(html: string): number {
  let depth = 0;
  let most = 0;
  for (let at = html.indexOf("<"); at >= 0; at = html.indexOf("<", at + 1)) {
    if (html.startsWith("<sup>", at)) most = Math.max(most, ++depth);
    else if (html.startsWith("</sup>", at)) depth--;
  }
  return most;
}

function moveTo(el: HTMLElement, x: number, y: number): void {
  const left = `${Math.round(x)}px`;
  const top = `${Math.round(y)}px`;
  if (el.style.left !== left) el.style.left = left;
  if (el.style.top !== top) el.style.top = top;
}

function fit(el: HTMLElement, term: readonly [string, string], prefix: string, space: number): number {
  el.innerHTML = prefix + texHtml(term[0]);
  if (term[1] !== term[0] && (el.offsetWidth * SHORT_FIT > space || tower(term[0]) > TALL)) el.innerHTML = prefix + texHtml(term[1]);
  const w = el.offsetWidth;
  return w > space ? Math.max(MIN_FIT, (0.98 * space) / w) : 1;
}

function setActionState(b: HTMLButtonElement, enabled: boolean, aimed: boolean): void {
  setClass(b, "off", !enabled);
  setClass(b, "aim", aimed);
  const disabled = enabled ? "false" : "true";
  if (b.getAttribute("aria-disabled") !== disabled) b.setAttribute("aria-disabled", disabled);
}

/** Creates the dummy stage overlay: the ordinal label and the hover arc. */
export function dummyStage(game: Game): { root: HTMLElement; update(): void } {
  const root = h("div", "dm-stage");
  root.hidden = true;
  document.body.append(root);
  const label = root.appendChild(h("div", "dm-term"));
  const now = label.appendChild(h("b"));
  const next = label.appendChild(h("span", "dm-next"));
  const arc = root.appendChild(h("div", "dm-arc"));
  arc.hidden = true;
  const buttons = ACTIONS.map(({ action, html, name }) => {
    const b = h("button");
    b.type = "button";
    b.innerHTML = html;
    b.tabIndex = -1;
    b.style.width = b.style.height = `${MENU.size}px`;
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-disabled", "false");
    b.addEventListener("pointerenter", () => game.dummyAim(action));
    b.addEventListener("pointerleave", () => game.dummyAim(null));
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      game.dummyAct(action);
    });
    arc.append(b);
    return b;
  });
  document.documentElement.addEventListener("pointerleave", (e) => {
    if (!root.hidden && e.pointerType === "mouse") game.dummyLeave();
  });

  const shownX = ACTIONS.map(() => Number.NaN);
  const shownY = ACTIONS.map(() => Number.NaN);
  const syncMenu = (): void => {
    const m = game.dummyMenu();
    if (root.hidden || m.id < 0) return setShown(arc, false);
    for (let k = 0; k < ACTIONS.length; k++) {
      const a = ACTIONS[k]!;
      const b = buttons[k]!;
      setShown(b, a.has(m));
      if (!a.has(m)) continue;
      setTitle(b, a.tip(m));
      setActionState(b, a.can(m), m.aim === a.action);
      const x = Math.round(m.x[k]! - MENU.size / 2);
      const y = Math.round(m.y[k]! - MENU.size / 2);
      if (x === shownX[k] && y === shownY[k]) continue;
      shownX[k] = x;
      shownY[k] = y;
      moveTo(b, x, y);
    }
    setShown(arc, true);
  };
  game.dummyMenuWatch(syncMenu);

  let term: readonly [string, string] | null = null;
  let result: readonly [string, string] | null = null;
  let room = 0;
  let halfWidth = 0;
  let x = 0;
  let scale = 1;
  let alpha = "";
  let same = false;
  return {
    root,
    update: () => {
      const spot = game.dummySpot();
      setShown(label, spot !== null);
      if (!spot) return;
      const info = game.dummyInfo();
      if (info.term !== term || spot.room !== room) {
        term = info.term;
        room = spot.room;
        scale = fit(now, term, "", room - 2 * EDGE);
        label.style.transform = scale === 1 ? "translateX(-50%)" : `translateX(-50%) scale(${scale.toFixed(3)})`;
        halfWidth = (now.offsetWidth * scale) / 2;
        result = null;
      }
      const lo = spot.left + EDGE + halfWidth;
      const hi = spot.left + room - EDGE - halfWidth;
      const cx = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, spot.x));
      moveTo(label, cx, spot.y);
      if (info.next !== result || Math.abs(cx - x) > REFIT) {
        result = info.next;
        x = cx;
        const space = (spot.left + room - EDGE - cx - halfWidth) / scale - ARROW_GAP;
        next.classList.remove("below");
        let k = result[0] ? fit(next, result, "→ ", Math.max(1, space)) : 1;
        const below = k < BESIDE;
        if (below) {
          next.classList.add("below");
          k = fit(next, result, "→ ", Math.max(1, (2 * Math.min(cx - spot.left, spot.left + room - cx) - 2 * EDGE) / scale));
        }
        next.style.transform = below ? `translateX(-50%) scale(${k.toFixed(3)})` : k === 1 ? "" : `scale(${k.toFixed(3)})`;
        same = result[0] !== "" && next.innerHTML === `→ ${now.innerHTML}`;
      }
      const a = (same ? 0 : info.level * NEXT_ALPHA).toFixed(2);
      if (a !== alpha) next.style.opacity = alpha = a;
    },
  };
}
