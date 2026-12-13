import { CORE } from "../config";
import { canMaximize } from "../game/actions";
import { austere, base, canMarkup, inChal, inVerse, markupGain, markupNumber, opCapped, ordCap, ordPoints, psiMode, psiStepRate } from "../game/rules";
import type { State } from "../game/state";
import { PSI_START, PSI_UNIT, psiHtml } from "../math/psi";
import type { Game } from "./contract";
import { button, h, put, setHtml, setHtmlOf, setOff, setShown, setTitle } from "./dom";
import { fmt, opCapText, psiOpHtml } from "./format";
import { hint } from "./keys";
import { liveTip } from "./kit";
import { resetBy } from "./steady";
import { texHtml } from "./tex";
import { RESET } from "../game/tree";

export interface Controls {
  readonly root: HTMLElement;
  readonly successor: HTMLButtonElement;
  readonly maximize: HTMLButtonElement;
  readonly markup: HTMLButtonElement;
  update(s: State): void;
}

const gainHtml = (key: number): string => (key < 0 ? fmt(-key) : `+${fmt(key)}<span class="unit"> OP</span>${opCapped(key) ? " cap" : ""}`);

function pendingGain(s: State): number {
  const gain = Math.min(markupGain(s), ordCap(s));
  return Math.max(0, s.op >= CORE.overflowOp ? gain - s.op : gain);
}

const SHOWN_DEPTH = 1;
const MANUAL_STEPS = 2;

/** The first ordinal at which one ψ Markup leaves the shown ordinal unchanged. */
const STILL_FROM = ((): number => {
  let x = PSI_START;
  while (psiHtml(x, SHOWN_DEPTH) !== psiHtml(x + PSI_UNIT, SHOWN_DEPTH)) x += PSI_UNIT;
  return x;
})();

/** Returns the ordinal one ψ Markup reaches; empty past STILL_FROM or under fast automation. */
export function diagHtml(s: State, cap: number): string {
  if (s.op >= cap) return psiOpHtml(cap, SHOWN_DEPTH);
  if (s.ord >= STILL_FROM || psiStepRate(s) >= MANUAL_STEPS) return "";
  return `→ ${psiHtml(Math.min(ordPoints(s.ord, 3, 0), cap), SHOWN_DEPTH)}`;
}

/** Creates the Successor, Maximize, and Markup buttons. */
export function buildControls(game: Game): Controls {
  const root = h("div", "actions");
  const clicks = h("small");
  clicks.title = "Manual clicks left this Markup";
  const markupLabel = h("span", "", "Markup");
  const gain = h("small");
  const successor = button("Successor", () => game.successor(), "big", `Add one to the ordinal. Shortcut ${hint("successor")}.`);
  const maximize = button("Maximize", () => game.maximize(), "big", `Carry a full digit into the next place while keeping the Hardy number. Shortcut ${hint("maximize")}.`);
  const markup = button("", () => game.markup(), "big primary");
  liveTip(markup, (s) => {
    const overflow = ordPoints(s.ord, base(s), s.over) >= CORE.overflowOp;
    const rule = overflow ? (inChal(s, 1) ? "Keep the higher OP amount and reset the ordinal." : "Raise OP to the higher amount, then raise the ordinal and both autoclicker counts to at least that amount.")
      : `Gain OP and reset the ordinal${s.dynamicUnlocked ? " and Dynamic Factor" : ""}.${austere(s) ? " This replaces existing OP." : ""}`;
    return `${rule} Shortcut ${hint("markup")}.`;
  }, (s) => s.markupUnlocked || canMarkup(s));
  successor.dataset["mood"] = maximize.dataset["mood"] = "grow";
  markup.dataset["mood"] = "dread";
  successor.append(clicks);
  put(markup, markupLabel, gain);
  put(root, successor, maximize, markup);
  resetBy(root, RESET.shift);

  let diagOrd = NaN;
  let diagCap = NaN;
  let diagOp = NaN;
  let diagAuto = false;
  let lastKey = NaN;

  return {
    root,
    successor,
    maximize,
    markup,
    update: (s) => {
      setShown(root, !inVerse(s));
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
      markup.dataset["mood"] = diag ? "grow" : "dread";
      if (can && diag) {
        lastKey = NaN;
        setTitle(gain, "");
        const auto = psiStepRate(s) >= MANUAL_STEPS;
        if (s.ord !== diagOrd || cap !== diagCap || s.op !== diagOp || auto !== diagAuto) {
          diagOrd = s.ord;
          diagCap = cap;
          diagOp = s.op;
          diagAuto = auto;
          setHtml(gain, texHtml(diagHtml(s, cap)));
        }
      } else {
        diagOrd = NaN;
        const key = can ? pendingGain(s) : -markupNumber(s);
        if (!Object.is(key, lastKey)) {
          lastKey = key;
          setHtml(gain, gainHtml(key));
        }
        setTitle(gain, opCapped(key) ? opCapText(base(s)) : "");
      }
    },
  };
}
