import Decimal from "break_eternity.js";
import { CLOCK_BASE, CORE, ROOT, ROUTES } from "../config";
import { canComplete } from "../game/actions";
import { applesEarned, hasPerk, laurels, laurelsEarned } from "../game/arena";
import { base, canMarkup, clockLifted, clockSpeed, inOracle, inVerse, markupGain, markupMult, ordCap, psiMode, psiStepRate, rootClock, routeClocks, tier2Owned } from "../game/rules";
import { oracleBase, oracleOrdHtml, oracleTerm as oracleTermOf } from "../game/oracle";
import type { State } from "../game/state";
import { apples } from "../game/tree";
import { hardy as hardyCount, strengthHtml } from "../math/battle";
import type { OmegaNum } from "../math/hyper";
import { add, fromInt, nat, toHtml } from "../math/ordinal";
import { type B, termHtml } from "../math/buchholz";
import { psiHtml, verseTerm } from "../math/psi";
import { numText } from "../math/magnitude";
import { h, put, replay, setClass, setHtml, setHtmlOf, setShown, setText, setTitle } from "./dom";
import { ICON, appleCost, challengeName, challengeSvg, duration, fmt, laurelCost, omegaChallengeSvg, speedHtml, times } from "./format";
import { begun, eta, nextGoal, progress, targetHtml } from "./status";
import { TAB } from "./tabs";

const MIN_FIT = 0.4;
const FIT_STEP = 0.002;
const SHORT_FIT = 0.7;
const LONG_ROOM = 0.9;
const TEXT_MS = 250;
const PSI_TEXT_MS = 1000;

export interface Hud {
  readonly root: HTMLElement;
  /** Returns the box that collected OP flies to. */
  opRect(): DOMRect;
  /** Bounces the OP box as collected OP arrives. */
  pulse(): void;
  /** Refreshes from the state; shown is the ordinal the hydra shows, steadied through fast resets. */
  update(s: State, shown: number, oracleTerm?: B | null): void;
}

const challengeChipHtml = (c: number): string => `${challengeSvg(c)}${challengeName(c)}`;
const opChipHtml = (op: number): string => `${ICON.op}${fmt(op)} OP`;
const BOUNCE = 1.05;
const verseChipHtml = (x: OmegaNum): string => ICON.incrementy + fmt(x);
const cyclesChipHtml = (x: number): string => `${ICON.cycles}${fmt(x)}`;
const witnessesChipHtml = (x: number): string => `${ICON.witnesses}${fmt(x)}`;
const etaText = (sec: number): string => `≈ ${duration(sec)}`;
const meterHtml = (rate: number): string => `${fmt(rate)} OP/s`;
const bestHtml = (best: number): string => `best ${fmt(best)}`;

/** Lists the clock's factors other than 1, for the clock chip's hint. */
function clockHint(s: State): string {
  const parts = [`Game speed ${times(clockSpeed(s), 2)}`, `base ${times(CLOCK_BASE, 2)}`];
  if (s.tree.root > 0) parts.push(`${ROOT.name} ${times(rootClock(s), 2)}`);
  routeClocks(s).forEach((m, r) => {
    if (m !== 1) parts.push(`${ROUTES[r].name} ${times(m, 2)}`);
  });
  return parts.join(" · ");
}

/** Creates the Hardy expression line, scaled to fit and abbreviated when very long. */
function hardyLine(): { root: HTMLElement; rate: HTMLElement; refit(): void; show(full: string, short: string): void } {
  const root = h("div", "hardy");
  const box = root.appendChild(h("span", "hardy-fit"));
  const expr = box.appendChild(h("span"));
  const rate = root.appendChild(h("span", "psi-rate"));
  let fit = 1;
  let full = "";
  let short = "";
  let abbreviated = false;
  let fullWidth = 0;
  const refit = (): void => {
    const natural = box.offsetWidth;
    const room = root.clientWidth - (rate.hidden ? 0 : rate.offsetWidth);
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
    box.style.marginRight = fit === 1 ? "" : `${(-(1 - fit) * natural).toFixed(1)}px`;
  };
  const observer = new ResizeObserver(refit);
  observer.observe(root);
  observer.observe(box);
  observer.observe(rate);
  return {
    root,
    rate,
    refit,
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

/** Makes a chip open a tab on a click or on Enter and Space. */
function linkChip(chip: HTMLElement, tab: number, open: (tab: number) => void): void {
  chip.classList.add("link");
  chip.setAttribute("role", "button");
  chip.tabIndex = 0;
  chip.addEventListener("click", () => open(tab));
  chip.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    open(tab);
  });
}

/** Creates the Hardy expression line and its writer for the shown ordinal. */
function hardyText(): { root: HTMLElement; update(s: State, shown: number, oracleTerm?: B | null): void } {
  const hardy = hardyLine();
  let ord = NaN;
  let over = NaN;
  let hardyBase = NaN;

  const shortOracleHtml = (term: B): string => {
    if (term.length <= 1) return termHtml(term, 2);
    return `${termHtml([term[0]], 2)}+…`;
  };

  /** Writes the Hardy expression of the shown ordinal, steady through fast changes. */
  const updateHardy = (s: State, shown: number, oracleTerm?: B | null): void => {
    if (inOracle(s)) {
      ord = NaN;
      const ob = oracleBase(s.oracle);
      const t = oracleTerm;
      if (t) return hardy.show(`H<sub>${termHtml(t, 2)}</sub>(${ob})`, `H<sub>${shortOracleHtml(t)}</sub>(${ob})`);
      if (s.oracle.folded) return hardy.show(`H<sub>${oracleOrdHtml(s.oracle, 2)}</sub>(${ob})`, `H<sub>${oracleOrdHtml(s.oracle, 2)}</sub>(${ob})`);
      const cur = oracleTermOf(s.oracle);
      return hardy.show(`H<sub>${termHtml(cur, 2)}</sub>(${ob})`, `H<sub>${shortOracleHtml(cur)}</sub>(${ob})`);
    }
    if (inVerse(s)) {
      ord = NaN;
      const t = verseTerm(s.verse.ord);
      return hardy.show(`H<sub>${termHtml(t)}</sub>(3)`, `H<sub>${termHtml(t, 3)}</sub>(3)`);
    }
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

  let shownRate = "";
  /** Shows the ψ steps per real second, or the cap that stops them, and refits the line when the tag changes. */
  const updateRate = (s: State): void => {
    const psi = psiMode(s) && !inVerse(s) && !inOracle(s);
    const capped = psi && s.ord >= ordCap(s);
    const steps = psi && !capped ? psiStepRate(s) * clockSpeed(s) : 0;
    setShown(hardy.rate, capped || steps > 0);
    let html = "";
    if (capped) {
      setTitle(hardy.rate, "");
      html = "cap";
    } else if (steps > 0) {
      const tier = tier2Owned(s) ? "Tier 2" : "Tier 1";
      html = `${tier} · ${speedHtml(steps)}`;
      setTitle(hardy.rate, `ψ steps per second: ${tier} ×${numText(psiStepRate(s))} × game speed ×${numText(clockSpeed(s))}`);
    }
    if (html) setHtml(hardy.rate, html);
    if (html === shownRate) return;
    shownRate = html;
    hardy.refit();
  };

  return {
    root: hardy.root,
    update: (s, shown, oracleTerm) => {
      updateHardy(s, shown, oracleTerm);
      updateRate(s);
    },
  };
}

/** Creates the game speed chip, gold while a leaf raises it, bouncing on a rise. */
function clockChip(): { el: HTMLElement; update(s: State): void } {
  const el = h("span", "chip clock");
  let speed = -1;
  let bounced = -1;
  return {
    el,
    update: (s) => {
      setShown(el, begun(s) && !inVerse(s) && !inOracle(s));
      const centi = Math.round(clockSpeed(s) * 100);
      setClass(el, "boost", clockLifted(s));
      if (centi === speed) return;
      if (bounced >= 0 && centi >= bounced * BOUNCE) replay(el, "rise");
      if (bounced < 0 || centi >= bounced * BOUNCE || centi < bounced) bounced = centi;
      speed = centi;
      setHtml(el, `${ICON.clock}${times(centi / 100, 2)}`);
      el.title = clockHint(s);
    },
  };
}

/** Creates the chip of the active Omega Challenge and its pair. */
function omegaChip(): { el: HTMLElement; update(s: State): void } {
  const el = h("span", "chip");
  let omega = -1;
  let pairA = -1;
  let pairB = -1;
  return {
    el,
    update: (s) => {
      const o = s.omega;
      setShown(el, o.active > 0 && !inOracle(s));
      if (o.active === omega && o.pair[0] === pairA && o.pair[1] === pairB) return;
      omega = o.active;
      pairA = o.pair[0];
      pairB = o.pair[1];
      setHtml(
        el,
        pairA > 0
          ? `${omegaChallengeSvg(omega)}Omega Challenge ${omega} · ${challengeSvg(pairA)}${pairA} + ${challengeSvg(pairB)}${pairB}`
          : `${omegaChallengeSvg(omega)}Omega Challenge ${omega}`,
      );
    },
  };
}

/** Creates the goal line, progress bar, and Markup meter under the chips. */
function goalMetric(): { root: HTMLElement; update(s: State): void } {
  const root = h("div", "metric");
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
  put(root, goalLine, bar, meter);
  let filled = NaN;
  let goalCost = NaN;
  let goalOp = NaN;
  let goalMult = NaN;
  let goalBase = NaN;

  const setFill = (p: number): void => {
    if (p === filled) return;
    filled = p;
    fill.style.width = `${(p * 100).toFixed(1)}%`;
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

  return {
    root,
    update: (s) => {
      const goal = nextGoal(s);
      const showTarget = !!goal && hasPerk(s, s.challenge > 0 ? "challengeTarget" : "target");
      const showBar = !!goal && hasPerk(s, "bar");
      const showEta = !!goal && hasPerk(s, "eta");
      const time = showEta ? eta(s, goal.cost) : NaN;
      const timed = time > 0 && Number.isFinite(time);
      const reached = showEta && !showTarget && time === 0;
      setShown(goalLine, showTarget || showEta || showBar);
      setClass(goalLine, "blank", !showTarget && !timed && !reached && !showBar);
      setShown(target, showTarget);
      setShown(until, timed || reached);
      setShown(bar, showBar);
      if (goal) {
        setText(goalName, goal.name);
        if (showTarget) updateTarget(s, goal.cost);
        if (timed || reached) setHtml(until, timed ? etaText(Math.ceil(time)) : "✓");
        if (showBar) setFill(progress(s, goal.cost));
      }
      const metered = !inOracle(s) && hasPerk(s, "markupMeter") && s.op < CORE.overflowOp && s.run.ms > 1000;
      setShown(meter, metered);
      if (!metered) return;
      setHtmlOf(rate, markupGain(s) / (s.run.ms / 1000), meterHtml);
      setHtmlOf(best, s.run.bestRate, bestHtml);
    },
  };
}

/** Creates the header: Hardy expression, chips that open their tabs, and goal metrics. */
export function buildHud(open: (tab: number) => void): Hud {
  const root = h("header", "hud");
  const hardy = hardyText();
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  let textAt = -Infinity;
  const clock = clockChip();
  const verseChip = h("span", "chip");
  const cyclesChip = h("span", "chip");
  const witnessesChip = h("span", "chip");
  const laurelChip = h("span", "chip");
  const appleChip = h("span", "chip");
  const challengeChip = h("span", "chip");
  const omega = omegaChip();
  const metric = goalMetric();
  put(chips, opChip, clock.el, verseChip, cyclesChip, witnessesChip, laurelChip, appleChip, challengeChip, omega.el);
  put(root, hardy.root, chips, metric.root);
  linkChip(opChip, TAB.markup, open);
  linkChip(verseChip, TAB.verse, open);
  linkChip(cyclesChip, TAB.oracle, open);
  linkChip(witnessesChip, TAB.oracle, open);
  linkChip(laurelChip, TAB.arena, open);
  linkChip(appleChip, TAB.tree, open);
  linkChip(challengeChip, TAB.challenges, open);
  linkChip(omega.el, TAB.challenges, open);

  return {
    root,
    opRect: () => (opChip.hidden ? hardy.root : opChip).getBoundingClientRect(),
    pulse: () => replay(opChip, "pulse"),
    update: (s, shown, oracleTerm) => {
      const now = performance.now();
      const psi = psiMode(s);
      const frozen = inVerse(s);
      const oracle = inOracle(s);
      setShown(opChip, !frozen && !oracle && (begun(s) || canMarkup(s)));
      if (oracleTerm || now - textAt >= (psi && !oracle ? PSI_TEXT_MS : TEXT_MS)) {
        textAt = now;
        hardy.update(s, shown, oracleTerm);
        setHtmlOf(opChip, s.op, opChipHtml);
      }
      setShown(verseChip, frozen);
      if (frozen) setHtmlOf(verseChip, s.verse.incrementy, verseChipHtml);
      setShown(cyclesChip, oracle);
      setShown(witnessesChip, oracle);
      if (oracle) {
        setHtmlOf(cyclesChip, s.oracle.cycles, cyclesChipHtml);
        setHtmlOf(witnessesChip, s.oracle.witnesses, witnessesChipHtml);
      }
      setShown(laurelChip, laurelsEarned(s) > 0);
      setHtmlOf(laurelChip, laurels(s), laurelCost);
      setShown(appleChip, !oracle && applesEarned(s) > 0);
      if (!oracle) setHtmlOf(appleChip, apples(s), appleCost);
      setShown(challengeChip, !oracle && s.challenge > 0);
      if (!oracle) {
        setHtmlOf(challengeChip, s.challenge, challengeChipHtml);
        setClass(challengeChip, "ready", canComplete(s));
      }
      clock.update(s);
      omega.update(s);
      metric.update(s);
    },
  };
}
