import { CORE } from "../config";
import { canComplete } from "../game/actions";
import { apples, applesEarned, hasPerk, hydraNumber, hydraOrd, laurels, laurelsEarned } from "../game/arena";
import { base, canMarkup, clockParts, clockSpeed, inVerse, markupGain, markupMult, psiMode } from "../game/rules";
import type { State } from "../game/state";
import { strengthHtml } from "../math/battle";
import type { OmegaNum } from "../math/hyper";
import { toHtml } from "../math/ordinal";
import { psiHtml } from "../math/psi";
import { h, put, replay, setClass, setHtml, setHtmlOf, setShown, setText } from "./dom";
import { ICON, challengeName, challengeSvg, duration, fmt, omegaChallengeSvg, times } from "./format";
import { begun, eta, nextGoal, progress, targetHtml } from "./status";

const MIN_FIT = 0.4;
const FIT_STEP = 0.002;

export interface Hud {
  readonly root: HTMLElement;
  /** Returns the box that collected OP flies to. */
  opRect(): DOMRect;
  /** Bounces the OP box as collected OP arrives. */
  pulse(): void;
  update(s: State): void;
}

const challengeChipHtml = (c: number): string => `${challengeSvg(c)}${challengeName(c)}`;
const opChipHtml = (op: number): string => `${ICON.op}${fmt(op)} OP`;
const laurelHtml = (n: number): string => ICON.laurels + n;
const appleHtml = (n: number): string => ICON.apples + n;
const verseChipHtml = (x: OmegaNum): string => ICON.incrementy + fmt(x);
const etaText = (sec: number): string => `≈ ${duration(sec)}`;
const meterHtml = (rate: number): string => `${fmt(rate)} OP/s`;
const bestHtml = (best: number): string => `best ${fmt(best)}`;

/** Lists the clock's factors other than 1, for the clock chip's hint. */
function clockHint(s: State): string {
  const p = clockParts(s);
  const parts = [`Game speed ${times(clockSpeed(s), 2)}`, `base ${times(p.base, 2)}`];
  if (p.arena !== 1) parts.push(`Arena ${times(p.arena, 2)}`);
  if (p.puzzles !== 1) parts.push(`Theorems ${times(p.puzzles, 2)}`);
  if (p.challenge !== 1) parts.push(`Challenge ${times(p.challenge, 2)}`);
  return parts.join(" · ");
}

/** Creates the Hardy expression, scaled down to fit its line once layout settles. */
function hardyLine(): { root: HTMLElement; expr: HTMLElement } {
  const root = h("div", "hardy");
  const expr = root.appendChild(h("span"));
  let fit = 1;
  const refit = (): void => {
    const natural = expr.offsetWidth;
    const room = root.clientWidth;
    const next = natural > room ? Math.max(MIN_FIT, (0.98 * room) / natural) : 1;
    if (Math.abs(next - fit) < FIT_STEP) return;
    fit = next;
    expr.style.transform = fit === 1 ? "" : `scale(${fit.toFixed(3)})`;
  };
  const observer = new ResizeObserver(refit);
  observer.observe(root);
  observer.observe(expr);
  return { root, expr };
}

/** Creates the header: Hardy expression, OP, Laurel, and Challenge chips, and goal metrics. */
export function buildHud(): Hud {
  const root = h("header", "hud");
  const hardy = hardyLine();
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  const clockChip = h("span", "chip clock");
  const verseChip = h("span", "chip");
  const laurelChip = h("span", "chip");
  const appleChip = h("span", "chip");
  const challengeChip = h("span", "chip warn");
  const omegaChip = h("span", "chip warn");
  const metric = h("div", "metric");
  const goalLine = h("div", "line");
  const goalName = h("span");
  const target = h("span", "label strong");
  const until = h("span");
  const bar = h("div", "bar");
  const fill = h("i");
  const meter = h("div", "line note");
  const rate = h("span");
  const best = h("span", "faint");
  put(goalLine, goalName, target, until);
  put(bar, fill);
  put(meter, rate, best);
  put(metric, goalLine, bar, meter);
  put(chips, opChip, clockChip, verseChip, laurelChip, appleChip, challengeChip, omegaChip);
  put(root, hardy.root, chips, metric);

  let ord = NaN;
  let over = NaN;
  let hardyBase = NaN;
  let filled = NaN;
  let omega = -1;
  let pairA = -1;
  let pairB = -1;
  let goalCost = NaN;
  let goalOp = NaN;
  let goalMult = NaN;
  let goalBase = NaN;
  let speed = -1;

  const setFill = (p: number): void => {
    if (p === filled) return;
    filled = p;
    fill.style.width = `${(p * 100).toFixed(1)}%`;
  };

  const updateHardy = (s: State): void => {
    const b = base(s);
    if (s.ord === ord && s.over === over && b === hardyBase) return;
    ord = s.ord;
    over = s.over;
    hardyBase = b;
    const psi = psiMode(s);
    const label = psi ? psiHtml(s.ord) : toHtml(hydraOrd(s), 4);
    const number = psi ? "" : ` <span class="eq">= ${strengthHtml(hydraNumber(s))}</span>`;
    setHtml(hardy.expr, `H<sub>${label}</sub>(${b})${number}`);
  };

  /** Shows the game speed; it rings gold while a Challenge raises it and bounces when it rises. */
  const updateClock = (s: State): void => {
    setShown(clockChip, begun(s) && !inVerse(s));
    const centi = Math.round(clockSpeed(s) * 100);
    setClass(clockChip, "boost", clockParts(s).challenge > 1);
    if (centi === speed) return;
    if (speed >= 0 && centi > speed) replay(clockChip, "rise");
    speed = centi;
    setHtml(clockChip, `${ICON.clock}${times(centi / 100, 2)}`);
    clockChip.title = clockHint(s);
  };

  const updateOmega = (s: State): void => {
    const o = s.omega;
    setShown(omegaChip, o.active > 0);
    if (o.active === omega && o.pair[0] === pairA && o.pair[1] === pairB) return;
    omega = o.active;
    pairA = o.pair[0];
    pairB = o.pair[1];
    setHtml(
      omegaChip,
      pairA > 0
        ? `${omegaChallengeSvg(omega)}Omega Challenge ${omega} · ${challengeSvg(pairA)}${pairA} + ${challengeSvg(pairB)}${pairB}`
        : `${omegaChallengeSvg(omega)}Omega Challenge ${omega}`,
    );
  };

  const updateTarget = (s: State, cost: number): void => {
    const mult = markupMult(s);
    const b = base(s);
    if (cost === goalCost && s.op === goalOp && mult === goalMult && b === goalBase) return;
    goalCost = cost;
    goalOp = s.op;
    goalMult = mult;
    goalBase = b;
    setHtml(target, targetHtml(s, cost));
  };

  const updateMetric = (s: State): void => {
    const goal = nextGoal(s);
    const showTarget = !!goal && hasPerk(s, s.challenge > 0 ? "challengeTarget" : "target");
    const showBar = !!goal && hasPerk(s, "bar");
    const showEta = !!goal && hasPerk(s, "eta");
    setShown(goalLine, showTarget || showEta);
    setShown(target, showTarget);
    setShown(until, showEta);
    setShown(bar, showBar);
    if (goal) {
      setText(goalName, goal.name);
      if (showTarget) updateTarget(s, goal.cost);
      if (showEta) setHtmlOf(until, Math.ceil(eta(s, goal.cost)), etaText);
      if (showBar) setFill(progress(s, goal.cost));
    }
    const metered = hasPerk(s, "markupMeter") && s.op < CORE.overflowOp && s.run.ms > 1000;
    setShown(meter, metered);
    if (!metered) return;
    setHtmlOf(rate, markupGain(s) / (s.run.ms / 1000), meterHtml);
    setHtmlOf(best, s.run.bestRate, bestHtml);
  };

  return {
    root,
    opRect: () => (opChip.hidden ? hardy.root : opChip).getBoundingClientRect(),
    pulse: () => replay(opChip, "pulse"),
    update: (s) => {
      updateHardy(s);
      const frozen = inVerse(s);
      setShown(opChip, !frozen && (begun(s) || canMarkup(s)));
      setHtmlOf(opChip, s.op, opChipHtml);
      setShown(verseChip, frozen);
      if (frozen) setHtmlOf(verseChip, s.verse.incrementy, verseChipHtml);
      setShown(laurelChip, laurelsEarned(s) > 0);
      setHtmlOf(laurelChip, laurels(s), laurelHtml);
      setShown(appleChip, applesEarned(s) > 0);
      setHtmlOf(appleChip, apples(s), appleHtml);
      setShown(challengeChip, s.challenge > 0);
      setHtmlOf(challengeChip, s.challenge, challengeChipHtml);
      setClass(challengeChip, "ready", canComplete(s));
      updateClock(s);
      updateOmega(s);
      updateMetric(s);
    },
  };
}
