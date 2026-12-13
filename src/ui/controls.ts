import { CORE, VIEW } from "../config";
import { canMaximize } from "../game/actions";
import { hasPerk } from "../game/arena";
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
const repeatHint = (s: State): string => hasPerk(s, "holdRepeat") ? ` Hold the button to repeat at ${1000 / VIEW.holdRepeatMs}/s.` : "";
const psiHint = (s: State): string => inChal(s, 1)
  ? "At the $\\psi$ scale in Challenge 1, Markup keeps the higher OP amount and resets the ordinal."
  : "At the $\\psi$ scale, Markup advances the ordinal.";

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
  setTitle(clicks, "Markup restores the manual click limit. Autoclickers do not use these clicks.");
  const markupLabel = h("span", "", "Markup");
  const gain = h("small");
  const successor = button("Successor", () => game.successor(), "big");
  liveTip(successor, (s) => {
    if (psiMode(s)) return psiHint(s);
    const carry = hasPerk(s, "smartMax") ? " A full last digit carries automatically." : "";
    return `Press ${hint("successor")} to add $1$ to the ordinal.${carry}${repeatHint(s)}`;
  });
  const maximize = button("Maximize", () => game.maximize(), "big");
  liveTip(maximize, (s) => {
    if (psiMode(s)) return psiHint(s);
    const b = base(s);
    return `Press ${hint("maximize")} to carry a full digit without changing the Hardy value. In base ${b}, the first carry is $${b} \\to \\omega$.${repeatHint(s)}`;
  });
  const markup = button("", () => game.markup(), "big primary");
  liveTip(markup, (s) => {
    const overflow = ordPoints(s.ord, base(s), s.over) >= CORE.overflowOp;
    const reset = `Reset the ordinal${s.dynamicUnlocked ? " and Dynamic Factor" : ""}.`;
    const rule = overflow ? `Keep the larger of current and pending OP. ${inChal(s, 1) ? reset : "Raise the ordinal and both autoclicker counts to at least that amount."}`
      : `Read the ordinal in base 10 before applying OP multipliers.${austere(s) ? " The gain replaces current OP." : ""} ${reset}`;
    return `${rule} Press ${hint("markup")} to collect OP.${psiMode(s) && !inChal(s, 1) ? repeatHint(s) : ""}`;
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
