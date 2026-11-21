import { CORE } from "../config";
import { canMaximize } from "../game/actions";
import { austere, canMarkup, inVerse, markupGain, markupNumber } from "../game/rules";
import type { State } from "../game/state";
import { numText } from "../math/magnitude";
import type { Game } from "./contract";
import { button, h, put, setHtmlOf, setOff, setShown, setTextOf } from "./dom";
import { fmt } from "./format";

export interface Controls {
  readonly root: HTMLElement;
  readonly successor: HTMLButtonElement;
  readonly maximize: HTMLButtonElement;
  update(s: State): void;
}

const gainHtml = (key: number): string => (key < 0 ? fmt(-key) : `+${fmt(key)}<span class="unit"> OP</span>`);

function pendingGain(s: State): number {
  const gain = markupGain(s);
  return Math.max(0, s.op >= CORE.overflowOp ? gain - s.op : gain);
}

/** Creates the Successor, Maximize, and Markup buttons. */
export function buildControls(game: Game): Controls {
  const root = h("div", "actions");
  const clicks = h("small");
  const gain = h("small");
  const successor = button("Successor", () => game.successor(), "big", "Space");
  const maximize = button("Maximize", () => game.maximize(), "big", "F");
  const markup = button("Markup", () => game.markup(), "big primary", "Enter");
  successor.append(clicks);
  markup.append(gain);
  put(root, successor, maximize, markup);

  return {
    root,
    successor,
    maximize,
    update: (s) => {
      const limited = austere(s);
      setShown(clicks, limited);
      if (limited) setTextOf(clicks, Math.max(0, Math.round(s.clicksLeft)), numText);
      setOff(successor, s.clicksLeft < 0.5 || inVerse(s));
      setOff(maximize, !canMaximize(s));
      const can = canMarkup(s);
      setOff(markup, !can);
      setHtmlOf(gain, can ? pendingGain(s) : -markupNumber(s), gainHtml);
    },
  };
}
