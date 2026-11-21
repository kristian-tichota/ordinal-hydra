import { CORE } from "../config";
import { canMaximize } from "../game/actions";
import { austere, canMarkup, inVerse, markupGain, markupNumber } from "../game/rules";
import type { State } from "../game/state";
import type { Game } from "./contract";
import { button, h, put, setHtmlOf, setOff, setShown } from "./dom";
import { fmt } from "./format";
import { hint } from "./keys";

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
  const successor = button("Successor", () => game.successor(), "big", hint("successor"));
  const maximize = button("Maximize", () => game.maximize(), "big", hint("maximize"));
  const markup = button("Markup", () => game.markup(), "big primary", hint("markup"));
  successor.dataset["mood"] = maximize.dataset["mood"] = "grow";
  markup.dataset["mood"] = "dread";
  successor.append(clicks);
  markup.append(gain);
  put(root, successor, maximize, markup);

  return {
    root,
    successor,
    maximize,
    update: (s) => {
      setShown(root, !inVerse(s));
      const limited = austere(s);
      setShown(clicks, limited);
      if (limited) setHtmlOf(clicks, Math.max(0, Math.round(s.clicksLeft)), fmt);
      setOff(successor, s.clicksLeft < 0.5);
      setOff(maximize, !canMaximize(s));
      const can = canMarkup(s);
      setOff(markup, !can);
      setHtmlOf(gain, can ? pendingGain(s) : -markupNumber(s), gainHtml);
    },
  };
}
