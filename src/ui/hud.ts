import { CORE } from "../config";
import { canComplete } from "../game/actions";
import { hasPerk, hydraNumber, hydraOrd, laurels, laurelsEarned } from "../game/arena";
import { base, canMarkup, inVerse, markupGain, psiMode } from "../game/rules";
import type { State } from "../game/state";
import { strengthHtml } from "../math/battle";
import type { OmegaNum } from "../math/hyper";
import { toHtml } from "../math/ordinal";
import { psiHtml } from "../math/psi";
import { h, put, setClass, setHtml, setHtmlOf, setShown, setText, setTextOf } from "./dom";
import { ICON, challengeName, duration, fmt, opHtml } from "./format";
import { begun, eta, nextGoal, progress, targetHtml } from "./status";

const MIN_FIT = 0.4;

export interface Hud {
  readonly root: HTMLElement;
  /** Returns the box that collected OP flies to. */
  opRect(): DOMRect;
  update(s: State): void;
}

const opChipHtml = (op: number): string => ICON.op + opHtml(op);
const laurelHtml = (n: number): string => `${ICON.laurel}${n}`;
const verseChipHtml = (x: OmegaNum): string => ICON.incrementy + fmt(x);

/** Creates the header: Hardy expression, OP, Laurel, and Challenge chips, and goal metrics. */
export function buildHud(): Hud {
  const root = h("header", "hud");
  const hardy = h("div", "hardy");
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  const verseChip = h("span", "chip");
  const laurelChip = h("span", "chip");
  const challengeChip = h("span", "chip warn");
  const omegaChip = h("span", "chip warn");
  const metric = h("div", "metric");
  const metricText = h("div");
  const bar = h("div", "bar");
  const fill = h("i");
  const meter = h("div", "note");
  put(bar, fill);
  put(metric, metricText, bar, meter);
  put(chips, opChip, verseChip, laurelChip, challengeChip, omegaChip);
  put(root, hardy, chips, metric);

  let ord = NaN;
  let over = NaN;
  let hardyBase = NaN;
  let fitWidth = 0;
  let filled = NaN;
  let omega = -1;
  let pairA = -1;
  let pairB = -1;

  const fitHardy = (): void => {
    hardy.style.setProperty("--fit", "1");
    const ratio = hardy.scrollWidth / Math.max(1, hardy.clientWidth);
    if (ratio > 1.001) hardy.style.setProperty("--fit", Math.max(MIN_FIT, 0.98 / ratio).toFixed(3));
  };

  const setFill = (p: number): void => {
    if (p === filled) return;
    filled = p;
    fill.style.width = `${(p * 100).toFixed(1)}%`;
  };

  const updateHardy = (s: State): void => {
    const b = base(s);
    const changed = s.ord !== ord || s.over !== over || b !== hardyBase;
    if (changed) {
      ord = s.ord;
      over = s.over;
      hardyBase = b;
      const psi = psiMode(s);
      const label = psi ? psiHtml(s.ord) : toHtml(hydraOrd(s), 4);
      const number = psi ? "" : ` <span class="eq">= ${strengthHtml(hydraNumber(s))}</span>`;
      setHtml(hardy, `H<sub>${label}</sub>(${b})${number}`);
    }
    if (changed || hardy.clientWidth !== fitWidth) {
      fitHardy();
      fitWidth = hardy.clientWidth;
    }
  };

  const updateOmega = (s: State): void => {
    const o = s.omega;
    setShown(omegaChip, o.active > 0);
    if (o.active === omega && o.pair[0] === pairA && o.pair[1] === pairB) return;
    omega = o.active;
    pairA = o.pair[0];
    pairB = o.pair[1];
    setText(omegaChip, pairA > 0 ? `Omega Challenge ${omega} · ${pairA} + ${pairB}` : `Omega Challenge ${omega}`);
  };

  const updateMetric = (s: State): void => {
    const goal = nextGoal(s);
    const showTarget = !!goal && hasPerk(s, s.challenge > 0 ? "challengeTarget" : "target");
    const showBar = !!goal && hasPerk(s, "bar");
    const showEta = !!goal && hasPerk(s, "eta");
    setShown(metricText, showTarget || showEta);
    setShown(bar, showBar);
    if (goal) {
      let text = showTarget ? `${goal.name} <span class="label strong">${targetHtml(s, goal.cost)}</span>` : "";
      if (showEta) text += `${showTarget ? " · " : `${goal.name} `}≈ ${duration(eta(s, goal.cost))}`;
      setHtml(metricText, text);
      if (showBar) setFill(progress(s, goal.cost));
    }
    const metered = hasPerk(s, "markupMeter") && s.op < CORE.overflowOp && s.run.ms > 1000;
    setShown(meter, metered);
    if (metered) setHtml(meter, `${fmt(markupGain(s) / (s.run.ms / 1000))} OP/s · best ${fmt(s.run.bestRate)}`);
  };

  return {
    root,
    opRect: () => (opChip.hidden ? hardy : opChip).getBoundingClientRect(),
    update: (s) => {
      updateHardy(s);
      const frozen = inVerse(s);
      setShown(opChip, !frozen && (begun(s) || canMarkup(s)));
      setHtmlOf(opChip, s.op, opChipHtml);
      setShown(verseChip, frozen);
      if (frozen) setHtmlOf(verseChip, s.verse.incrementy, verseChipHtml);
      setShown(laurelChip, laurelsEarned(s) > 0);
      setHtmlOf(laurelChip, laurels(s), laurelHtml);
      setShown(challengeChip, s.challenge > 0);
      setTextOf(challengeChip, s.challenge, challengeName);
      setClass(challengeChip, "ready", canComplete(s));
      updateOmega(s);
      updateMetric(s);
    },
  };
}
