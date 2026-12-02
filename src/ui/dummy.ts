import type { Game } from "./contract";
import { h, setShown } from "./dom";

const SHORT_FIT = 0.7;
/** Deepest exponent nesting a full term may show; a taller tower shows abbreviated. */
const TALL = 3;
const MIN_FIT = 0.4;
const EDGE = 16;
const ARROW_GAP = 8;
const NEXT_ALPHA = 0.62;
/** Smallest scale of the previewed term beside the current one; below it the preview moves under the term. */
const BESIDE = 0.8;
/** Pixels the label may move before the previewed term is fitted again. */
const REFIT = 4;

/** Returns the deepest nesting of superscripts in html. */
function tower(html: string): number {
  let depth = 0;
  let most = 0;
  for (let at = html.indexOf("<"); at >= 0; at = html.indexOf("<", at + 1)) {
    if (html.startsWith("<sup>", at)) most = Math.max(most, ++depth);
    else if (html.startsWith("</sup>", at)) depth--;
  }
  return most;
}

/** Moves a fixed element to a screen point, writing only on change. */
function moveTo(el: HTMLElement, x: number, y: number): void {
  const left = `${Math.round(x)}px`;
  const top = `${Math.round(y)}px`;
  if (el.style.left !== left) el.style.left = left;
  if (el.style.top !== top) el.style.top = top;
}

/** Writes a term, abbreviated when it is far too wide or tall, and returns the scale that fits it into space. */
function fit(el: HTMLElement, term: readonly [string, string], prefix: string, space: number): number {
  el.innerHTML = prefix + term[0];
  if (term[1] !== term[0] && (el.offsetWidth * SHORT_FIT > space || tower(term[0]) > TALL)) el.innerHTML = prefix + term[1];
  const w = el.offsetWidth;
  return w > space ? Math.max(MIN_FIT, (0.98 * space) / w) : 1;
}

/** The ordinal of the dummy under its post, and the hovered action's result after an arrow. */
export function dummyTermLabel(game: Game): { root: HTMLElement; update(): void } {
  const root = h("div", "dm-stage");
  root.hidden = true;
  document.body.append(root);
  const label = root.appendChild(h("div", "dm-term"));
  const now = label.appendChild(h("b"));
  const next = label.appendChild(h("span", "dm-next"));
  let term: readonly [string, string] | null = null;
  let result: readonly [string, string] | null = null;
  let room = 0;
  let halfWidth = 0;
  let x = 0;
  let scale = 1;
  let alpha = "";
  /** Whether the previewed term reads exactly as the current one, so the preview stays hidden. */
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
