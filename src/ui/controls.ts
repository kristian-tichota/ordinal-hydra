import { CORE } from "../config";
import { canMaximize } from "../game/actions";
import { austere, canMarkup, inChal, inOracle, inVerse, markupGain, markupNumber, ordCap, ordPoints, psiMode } from "../game/rules";
import type { State } from "../game/state";
import { psiHtml } from "../math/psi";
import type { Game } from "./contract";
import { button, h, put, setHtml, setHtmlOf, setOff, setShown, setText } from "./dom";
import { fmt, psiOpHtml } from "./format";
import { hint } from "./keys";

export interface Controls {
  readonly root: HTMLElement;
  readonly successor: HTMLButtonElement;
  readonly maximize: HTMLButtonElement;
  readonly markup: HTMLButtonElement;
  update(s: State): void;
}

const gainHtml = (key: number): string => (key < 0 ? fmt(-key) : `+${fmt(key)}<span class="unit"> OP</span>`);

function pendingGain(s: State): number {
  const gain = Math.min(markupGain(s), ordCap(s));
  return Math.max(0, s.op >= CORE.overflowOp ? gain - s.op : gain);
}

const SHOWN_DEPTH = 1;

function diagHtml(s: State, cap: number): string {
  if (s.op >= cap) return psiOpHtml(cap, SHOWN_DEPTH);
  const next = Math.min(ordPoints(s.ord, 3, 0), cap);
  return psiHtml(next) !== psiHtml(s.ord) ? `→ ${psiHtml(next, SHOWN_DEPTH)}` : gainHtml(pendingGain(s));
}

/** Creates the Successor, Maximize, and Markup buttons. */
export function buildControls(game: Game): Controls {
  const root = h("div", "actions");
  const clicks = h("small");
  const markupLabel = h("span", "", "Markup");
  const gain = h("small");
  const successor = button("Successor", () => game.successor(), "big", hint("successor"));
  const maximize = button("Maximize", () => game.maximize(), "big", hint("maximize"));
  const markup = button("", () => game.markup(), "big primary", hint("markup"));
  successor.dataset["mood"] = maximize.dataset["mood"] = "grow";
  markup.dataset["mood"] = "dread";
  successor.append(clicks);
  put(markup, markupLabel, gain);
  put(root, successor, maximize, markup);

  let diagOrd = NaN;
  let diagCap = NaN;
  let diagOp = NaN;
  let lastKey = NaN;

  return {
    root,
    successor,
    maximize,
    markup,
    update: (s) => {
      setShown(root, !inVerse(s) && !inOracle(s));
      const psi = psiMode(s);
      const diag = psi && !inChal(s, 1);
      const limited = austere(s);
      setShown(clicks, limited);
      if (limited) setHtmlOf(clicks, Math.max(0, Math.round(s.clicksLeft)), fmt);
      setOff(successor, s.clicksLeft < 0.5 || psi);
      setOff(maximize, !canMaximize(s) || psi);
      const can = canMarkup(s);
      const cap = ordCap(s);
      setOff(markup, !can || (diag && s.op >= cap));
      setText(markupLabel, diag ? "Diagonalize" : "Markup");
      markup.dataset["mood"] = diag ? "grow" : "dread";
      if (can && diag) {
        lastKey = NaN;
        if (s.ord !== diagOrd || cap !== diagCap || s.op !== diagOp) {
          diagOrd = s.ord;
          diagCap = cap;
          diagOp = s.op;
          setHtml(gain, diagHtml(s, cap));
        }
      } else {
        diagOrd = NaN;
        const key = can ? pendingGain(s) : -markupNumber(s);
        if (!Object.is(key, lastKey)) {
          lastKey = key;
          setHtml(gain, gainHtml(key));
        }
      }
    },
  };
}
