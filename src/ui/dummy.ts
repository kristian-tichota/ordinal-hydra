import { CURRENCY_GLYPHS } from "../config";
import type { DummyAction } from "../game/dummy";
import type { Game } from "./contract";
import { h, setClass, setShown } from "./dom";
import { emblemSvg, glyphSvg } from "./format";

const SHORT_FIT = 0.7;
const TALL = 3;
const MIN_FIT = 0.4;
const EDGE = 16;
const MENU_EDGE = 10;
const MENU_GAP = 6;
const ARROW_GAP = 8;
const NEXT_ALPHA = 0.62;
const BESIDE = 0.8;
const REFIT = 4;

const ACTIONS: readonly { action: DummyAction; html: string; tip: string }[] = [
  { action: "cut", html: `${emblemSvg("club", "g")}Cut`, tip: "Cut: cuts this head under the current regrowth" },
  { action: "grow", html: `${glyphSvg(CURRENCY_GLYPHS.incrementy, "g")}Add`, tip: "Add: adds a head to this node" },
  { action: "label", html: "<b>Ω</b>Label", tip: "Label: raises this label by one, then back to plain" },
  { action: "prune", html: `${glyphSvg(CURRENCY_GLYPHS.decrementy, "g")}Prune`, tip: "Prune: removes this node and everything above it" },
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
  el.innerHTML = prefix + term[0];
  if (term[1] !== term[0] && (el.offsetWidth * SHORT_FIT > space || tower(term[0]) > TALL)) el.innerHTML = prefix + term[1];
  const w = el.offsetWidth;
  return w > space ? Math.max(MIN_FIT, (0.98 * space) / w) : 1;
}

function setActionState(b: HTMLButtonElement, enabled: boolean, aimed: boolean): void {
  setClass(b, "off", !enabled);
  setClass(b, "aim", aimed);
  const disabled = enabled ? "false" : "true";
  if (b.getAttribute("aria-disabled") !== disabled) b.setAttribute("aria-disabled", disabled);
}

/** Creates the dummy stage overlay: ordinal label under the post and per-node hover menu. */
export function dummyStage(game: Game): { root: HTMLElement; update(): void } {
  const root = h("div", "dm-stage");
  root.hidden = true;
  document.body.append(root);
  const label = root.appendChild(h("div", "dm-term"));
  const now = label.appendChild(h("b"));
  const next = label.appendChild(h("span", "dm-next"));
  const menu = root.appendChild(h("div", "dm-menu"));
  menu.hidden = true;
  const [cutBtn, growBtn, labelBtn, pruneBtn] = ACTIONS.map(({ action, html, tip }) => {
    const b = h("button");
    b.type = "button";
    b.innerHTML = html;
    b.title = tip;
    b.setAttribute("aria-disabled", "false");
    b.addEventListener("pointerenter", () => game.dummyAim(action));
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      game.dummyAct(action);
    });
    menu.append(b);
    return b;
  }) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  menu.addEventListener("pointerleave", () => game.dummyAim(null));
  const drop = (): void => {
    if (!root.hidden) game.dummyLeave();
  };
  document.documentElement.addEventListener("pointerleave", drop);
  window.addEventListener("blur", drop);

  let shownId = -1;
  let prevHasCut = false;
  let curLeft = 0;
  let curTop = 0;
  const syncMenu = (): void => {
    const m = game.dummyMenu();
    if (root.hidden || m.id < 0) {
      setShown(menu, false);
      game.dummyMenuRect(0, 0, 0, 0, false);
      shownId = -1;
      prevHasCut = false;
      return;
    }
    const sameNode = m.id === shownId;
    const addLeft = sameNode && prevHasCut && !m.hasCut ? growBtn.getBoundingClientRect().left : Number.NaN;
    setShown(cutBtn, m.hasCut);
    setShown(growBtn, m.hasGrow);
    setShown(labelBtn, m.hasLabel);
    setShown(pruneBtn, m.hasPrune);
    setActionState(cutBtn, m.canCut, m.aim === "cut");
    setActionState(growBtn, m.canGrow, m.aim === "grow");
    setActionState(labelBtn, m.canLabel, m.aim === "label");
    setActionState(pruneBtn, true, m.aim === "prune");
    setShown(menu, true);
    const w = menu.offsetWidth;
    const bh = menu.offsetHeight;
    const minX = m.left + MENU_EDGE;
    const maxX = Math.max(minX, m.left + m.room - MENU_EDGE - w);
    if (!Number.isNaN(addLeft)) {
      curLeft = Math.min(maxX, Math.max(minX, curLeft + addLeft - growBtn.getBoundingClientRect().left));
    } else if (!(m.pinned && sameNode)) {
      curLeft = Math.min(maxX, Math.max(minX, m.x - w / 2));
      const below = m.y + m.r + MENU_GAP;
      const above = m.y - m.r - MENU_GAP - bh;
      const avoidFoot = m.isBody && below + bh + 4 > m.foot;
      const avoidBottom = below + bh > m.top + m.height - MENU_EDGE;
      curTop = (avoidFoot || avoidBottom) && above >= m.top + MENU_EDGE ? above : below;
    }
    moveTo(menu, curLeft, curTop);
    const rx = Math.round(curLeft);
    const ry = Math.round(curTop);
    game.dummyMenuRect(rx, ry, rx + w, ry + bh, true);
    shownId = m.id;
    prevHasCut = m.hasCut;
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
