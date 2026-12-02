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
/** Pixels the room around the foot may change before the terms are fitted again. */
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
  let half = 0;
  let right = 0;
  let scale = 1;
  let alpha = "";
  return {
    root,
    update: () => {
      const spot = game.dummySpot();
      setShown(label, spot !== null);
      if (!spot) return;
      moveTo(label, spot.x, spot.y);
      const info = game.dummyInfo();
      const around = Math.max(1, Math.min(spot.x - spot.left, spot.left + spot.room - spot.x) - EDGE);
      if (info.term !== term || Math.abs(around - half) > REFIT) {
        term = info.term;
        half = around;
        right = Math.max(1, spot.left + spot.room - EDGE - spot.x);
        scale = fit(now, term, "", 2 * half);
        label.style.transform = scale === 1 ? "translateX(-50%)" : `translateX(-50%) scale(${scale.toFixed(3)})`;
        result = null;
      }
      if (info.next !== result) {
        result = info.next;
        const space = right / scale - now.offsetWidth / 2 - ARROW_GAP;
        next.classList.remove("below");
        let k = result[0] ? fit(next, result, "→ ", Math.max(1, space)) : 1;
        const below = k < BESIDE;
        if (below) {
          next.classList.add("below");
          k = fit(next, result, "→ ", (2 * half) / scale);
        }
        next.style.transform = below ? `translateX(-50%) scale(${k.toFixed(3)})` : k === 1 ? "" : `scale(${k.toFixed(3)})`;
      }
      const a = (info.level * NEXT_ALPHA).toFixed(2);
      if (a !== alpha) next.style.opacity = alpha = a;
    },
  };
}
