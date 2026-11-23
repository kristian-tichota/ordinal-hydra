import Decimal from "break_eternity.js";
import { CORE } from "../config";
import { canComplete } from "../game/actions";
import { apples, applesEarned, hasPerk, laurels, laurelsEarned } from "../game/arena";
import { base, canMarkup, clockParts, clockSpeed, inVerse, markupGain, markupMult, psiMode } from "../game/rules";
import type { State } from "../game/state";
import { hardy as hardyCount, strengthHtml } from "../math/battle";
import type { OmegaNum } from "../math/hyper";
import { add, fromInt, nat, toHtml } from "../math/ordinal";
import { psiHtml, realLog } from "../math/psi";
import { h, put, replay, setClass, setHtml, setHtmlOf, setShown, setText } from "./dom";
import { ICON, challengeName, challengeSvg, duration, fmt, omegaChallengeSvg, times } from "./format";
import { begun, eta, nextGoal, progress, targetHtml } from "./status";
import { TAB } from "./tabs";

const MIN_FIT = 0.4;
const FIT_STEP = 0.002;
const SHORT_FIT = 0.7;
const LONG_ROOM = 0.9;
const TEXT_MS = 250;
const PSI_TEXT_MS = 1000;
const GROWTH_WINDOW = 4;
const GROWTH_HOLD = 2.5;
const SAMPLES = 96;
/** Growth tiers in decades per second: slow below the first, brisk below the second, fast above. */
const BRISK_RATE = 0.02;
const FAST_RATE = 0.4;

export interface Hud {
  readonly root: HTMLElement;
  /** Returns the box that collected OP flies to. */
  opRect(): DOMRect;
  /** Bounces the OP box as collected OP arrives. */
  pulse(): void;
  /** Refreshes from the state; shown is the ordinal the hydra shows, steadied through fast resets. */
  update(s: State, shown: number): void;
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

/** Tracks a log magnitude over time and grades its growth, holding the peak through fast resets. */
class Growth {
  private readonly at = new Float64Array(SAMPLES);
  private readonly value = new Float64Array(SAMPLES);
  private head = 0;
  private count = 0;

  /** Records x at time t in seconds and returns the tier: 0 still, 1 slow, 2 brisk, 3 fast. */
  tier(t: number, x: number): number {
    this.at[this.head] = t;
    this.value[this.head] = x;
    this.head = (this.head + 1) % SAMPLES;
    this.count = Math.min(SAMPLES, this.count + 1);
    let now = -Infinity;
    let then = -Infinity;
    for (let i = 0; i < this.count; i++) {
      const age = t - this.at[i];
      if (age <= GROWTH_HOLD) now = Math.max(now, this.value[i]);
      else if (age >= GROWTH_WINDOW && age <= GROWTH_WINDOW + GROWTH_HOLD) then = Math.max(then, this.value[i]);
    }
    const rate = (now - then) / GROWTH_WINDOW;
    return !(rate > 0) || now === -Infinity ? 0 : rate < BRISK_RATE ? 1 : rate < FAST_RATE ? 2 : 3;
  }
}

/** Creates rising chevrons that show a value grows; their count and pace follow the tier. */
function chevrons(): HTMLElement {
  const el = h("span", "grow");
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = "<i></i><i></i><i></i>";
  return el;
}

function setTier(el: HTMLElement, tier: number): void {
  for (let k = 0; k <= 3; k++) setClass(el, `t${k}`, k === tier);
}

/** Creates the Hardy expression and its chevrons, scaled down to fit its line; a very long ordinal switches to an abbreviated form. */
function hardyLine(): { root: HTMLElement; grow: HTMLElement; show(full: string, short: string): void } {
  const root = h("div", "hardy");
  const box = root.appendChild(h("span", "hardy-fit"));
  const expr = box.appendChild(h("span"));
  const grow = box.appendChild(chevrons());
  let fit = 1;
  let full = "";
  let short = "";
  let abbreviated = false;
  let fullWidth = 0;
  const refit = (): void => {
    const natural = box.offsetWidth;
    const room = root.clientWidth;
    if (!abbreviated && short !== full && natural * SHORT_FIT > room) {
      fullWidth = natural;
      abbreviated = true;
      expr.innerHTML = short;
      return;
    }
    if (abbreviated && fullWidth * SHORT_FIT <= room * LONG_ROOM) {
      abbreviated = false;
      expr.innerHTML = full;
      return;
    }
    const next = natural > room ? Math.max(MIN_FIT, (0.98 * room) / natural) : 1;
    if (Math.abs(next - fit) < FIT_STEP) return;
    fit = next;
    box.style.transform = fit === 1 ? "" : `scale(${fit.toFixed(3)})`;
  };
  const observer = new ResizeObserver(refit);
  observer.observe(root);
  observer.observe(box);
  return {
    root,
    grow,
    show: (f, s) => {
      if (f === full && s === short) return;
      full = f;
      short = s;
      abbreviated = false;
      expr.innerHTML = f;
      refit();
    },
  };
}

/** Creates the header: Hardy expression, OP, Laurel, and Challenge chips, and goal metrics; a chip opens the tab it belongs to. */
export function buildHud(open: (tab: number) => void): Hud {
  const root = h("header", "hud");
  const hardy = hardyLine();
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  const opText = opChip.appendChild(h("span"));
  const opGrow = opChip.appendChild(chevrons());
  const ordGrowth = new Growth();
  const opGrowth = new Growth();
  let textAt = -Infinity;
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
  const link = (chip: HTMLElement, tab: number): void => {
    chip.classList.add("link");
    chip.setAttribute("role", "button");
    chip.tabIndex = 0;
    chip.addEventListener("click", () => open(tab));
    chip.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      open(tab);
    });
  };
  link(opChip, TAB.markup);
  link(verseChip, TAB.verse);
  link(laurelChip, TAB.arena);
  link(appleChip, TAB.arena);
  link(challengeChip, TAB.challenges);
  link(omegaChip, TAB.challenges);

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

  /** Writes the Hardy expression of the shown ordinal, so fast resets and fast growth do not make it flicker. */
  const updateHardy = (s: State, shown: number): void => {
    const b = base(s);
    if (shown === ord && s.over === over && b === hardyBase) return;
    ord = shown;
    over = s.over;
    hardyBase = b;
    if (psiMode(s)) return hardy.show(`H<sub>${psiHtml(shown, 1)}</sub>(${b})`, `H<sub>${psiHtml(shown, 0)}</sub>(${b})`);
    const ordinal = add(fromInt(shown, b), nat(s.over));
    const count = strengthHtml(hardyCount(ordinal, new Decimal(b)));
    const number = count === `H<sub>${toHtml(ordinal, 2)}</sub>(${b})` ? "" : ` <span class="eq">= ${count}</span>`;
    hardy.show(`H<sub>${toHtml(ordinal, 4)}</sub>(${b})${number}`, `H<sub>${toHtml(ordinal, 2, 2)}</sub>(${b})${number}`);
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
    update: (s, shown) => {
      const now = performance.now();
      const t = now / 1000;
      const psi = psiMode(s);
      setTier(hardy.grow, ordGrowth.tier(t, psi ? realLog(shown) : s.ord > 0 ? Math.log10(s.ord) : -Infinity));
      setTier(opGrow, opGrowth.tier(t, s.op > 0 ? Math.log10(s.op) : -Infinity));
      const frozen = inVerse(s);
      setShown(opChip, !frozen && (begun(s) || canMarkup(s)));
      if (now - textAt >= (psi ? PSI_TEXT_MS : TEXT_MS)) {
        textAt = now;
        updateHardy(s, shown);
        setHtmlOf(opText, s.op, opChipHtml);
      }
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
