import { CLOCK_BASE, CORE, REPLAYS, ROOT, ROUTES } from "../config";
import { canComplete } from "../game/actions";
import { applesEarned, hasPerk, laurels, laurelsEarned } from "../game/arena";
import { base, canMarkup, clockLifted, clockSpeed, inChal, inOracle, inVerse, markupGain, markupMult, ordCap, psiStepRate, rootClock, routeClocks, tier2Owned, opCapped, decrementyRate } from "../game/rules";
import { oracleTerm as oracleTermOf, replayGoal } from "../game/oracle";
import { html as xhtml } from "../math/extended";
import type { State } from "../game/state";
import { lemmasEarned } from "../game/lemmas";
import { apples, lemmas } from "../game/tree";
import type { OmegaNum } from "../math/hyper";
import { numText } from "../math/magnitude";
import { toHtml } from "../math/ordinal";
import { reducedMotion } from "../view/anim";
import { h, holdWidth, put, replay, setClass, setHtml, setHtmlOf, setShown, setText, setTitle } from "./dom";
import { DECREMENTY_HINT, ICON, appleCost, challengeName, challengeSvg, checkHtml, decrementyRateHtml, decrementyText, duration, fmt, laurelCost, lemmaCost, omegaChallengeSvg, opCapText, shortHtml, speedHtml, times } from "./format";
import { CHALLENGE_MET_HINT, MET_HINT, type Shown, begun, counterHtml, eta, nextGoal, progress, slowCounter, targetHtml } from "./status";
import { LOOP_TAGS, type Steady } from "./steady";
import { TAB } from "./tabs";
import { texHtml } from "./tex";

const MIN_FIT = 0.4;
const FIT_STEP = 0.002;
const SHORT_FIT = 0.7;
const LONG_ROOM = 0.9;
const TEXT_MS = 250;
const PSI_TEXT_MS = 1000;
const ORACLE_HARDY = 10;
/** Milliseconds the rate tag fades before it hides. */
const TAG_FADE_MS = 400;

export interface Hud {
  readonly root: HTMLElement;
  /** Returns the box that collected OP flies to. */
  opRect(): DOMRect;
  /** Bounces the OP box as collected OP arrives. */
  pulse(): void;
  /** Refreshes from the state; shown is the ordinal the hydra shows, steadied through fast resets, and loop the fast reset loop. */
  update(s: State, shown: Shown, loop: Steady): void;
}

const CAP_HINT = "Ordinal at its cap: BHO × Singularity level";
/** Hints of the count expression under Hardy H and slow-growing G. */
const COUNT_HINTS = ["Counter at which this hydra dies, starting from the base", "Root heads cut when every cut regrows as many copies as the base"];

const challengeChipHtml = (c: number): string => `${challengeSvg(c)}${challengeName(c)}`;
const opChipHtml = (op: number): string => `${ICON.op}${fmt(op)} OP${opCapped(op) ? " cap" : ""}`;
const decrementyChipHtml = (exponent: number): string => `${ICON.decrementy}${decrementyText(exponent)} decrementy`;
const BOUNCE = 1.05;
const verseChipHtml = (x: OmegaNum): string => ICON.incrementy + fmt(x);
const cyclesChipHtml = (x: number): string => `${ICON.cycles}${fmt(x)}`;
const replayChipHtml = (r: number, s: State): string => {
  const goal = replayGoal(s, r);
  return `${REPLAYS[r - 1].name} replay${goal ? ` → ${toHtml(goal)}` : ""}`;
};
const etaText = (sec: number): string => `≈ ${duration(sec)}`;
const meterHtml = (rate: number): string => `${fmt(rate)} OP/s`;
const bestHtml = (best: number): string => `best ${fmt(best)}`;
/** Formats a loop rate with two figures below ten, so its width holds steady. */
const loopRateHtml = (x: number): string => `${x < 10 ? x.toFixed(1) : shortHtml(Math.round(x))}/s`;

/** Lists the game speed's factors other than 1, for the game speed chip's hint. */
function clockHint(s: State): string {
  const parts = [`start ${times(CLOCK_BASE, 2)}`];
  if (s.tree.root > 0) parts.push(`${ROOT.name} ${times(rootClock(s), 2)}`);
  routeClocks(s).forEach((m, r) => {
    if (m !== 1) parts.push(`${ROUTES[r].name} ${times(m, 2)}`);
  });
  return `Game speed ${times(clockSpeed(s), 2)} = ${parts.join(" × ")}`;
}

/** Creates the count expression line, scaled to fit and abbreviated when very long. */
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
    const tall = box.offsetHeight;
    const wide = natural > room ? (0.98 * room) / natural : 1;
    const next = Math.max(MIN_FIT, Math.min(wide, tall > root.clientHeight ? (0.98 * root.clientHeight) / tall : 1));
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

const EQ = /^(.*?)( <span class="eq">)(.*)(<\/span>)$/s;

/** Typesets a count expression and its trailing value as TeX. */
function hardyTex(html: string): string {
  const m = EQ.exec(html);
  return m ? `${texHtml(m[1]!, false)}${m[2]}${texHtml(m[3]!, false)}${m[4]}` : texHtml(html, false);
}

/** Makes a chip open a tab on a click or on Enter and Space. */
function linkChip(chip: HTMLElement, tab: number, open: (tab: number) => void): void {
  pressChip(chip, () => open(tab));
}

/** Makes a chip act as a button. */
function pressChip(chip: HTMLElement, act: () => void): void {
  chip.classList.add("link");
  chip.setAttribute("role", "button");
  chip.tabIndex = 0;
  chip.addEventListener("click", act);
  chip.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    act();
  });
}

/** Creates the count expression line and its writer for the shown ordinal. */
function hardyText(): { root: HTMLElement; update(s: State, shown: Shown): void; updateRate(s: State, shown: Shown, loop: Steady, now: number): void } {
  const hardy = hardyLine();
  let ord = NaN;
  let over = NaN;
  let hardyBase = NaN;
  let slow = false;

  /** Writes the count expression of the shown ordinal, steady through fast changes. */
  const updateHardy = (s: State, shown: Shown): void => {
    if (inOracle(s)) {
      ord = NaN;
      const cur = xhtml(oracleTermOf(s.oracle), 2);
      return hardy.show(`H<sub>${cur}</sub>(${ORACLE_HARDY})`, `H<sub>${cur}</sub>(${ORACLE_HARDY})`);
    }
    const verse = inVerse(s);
    const g = slowCounter(s);
    if (!verse && shown.ord === ord && shown.over === over && shown.base === hardyBase && g === slow) return;
    ord = verse ? NaN : shown.ord;
    over = shown.over;
    hardyBase = shown.base;
    slow = g;
    setTitle(hardy.root, COUNT_HINTS[g ? 1 : 0]!);
    const [full, short] = counterHtml(s, shown);
    hardy.show(hardyTex(full), hardyTex(short));
  };

  let shownRate = "";
  let kind = "";
  let fadeAt = -1;
  /** Shows a fast loop's rate, else Markups per real second or the cap; fades out when none applies. */
  const updateRate = (s: State, shown: Shown, loop: Steady, now: number): void => {
    const psi = shown.psi && !inVerse(s) && !inOracle(s);
    const capped = psi && shown.ord >= ordCap(s);
    const steps = psi && !capped ? psiStepRate(s) * clockSpeed(s) : 0;
    let html = "";
    let next = "";
    if (loop.tag) {
      const tag = LOOP_TAGS[loop.tag];
      next = loop.tag;
      setTitle(hardy.rate, tag.hint);
      html = `${tag.name} · ${loopRateHtml(loop.rate)}`;
    } else if (capped) {
      next = "cap";
      setTitle(hardy.rate, CAP_HINT);
      html = "cap";
    } else if (steps > 0) {
      next = "psi";
      const tier = tier2Owned(s) ? "Tier 2" : "Tier 1";
      html = `${tier} · ${speedHtml(steps)}`;
      setTitle(hardy.rate, `Markups per second: ${tier} ×${numText(psiStepRate(s))} × game speed ×${numText(clockSpeed(s))}`);
    }
    if (!html) {
      if (hardy.rate.hidden) return;
      if (fadeAt < 0) {
        fadeAt = now;
        setClass(hardy.rate, "out", true);
      }
      if (now - fadeAt < TAG_FADE_MS && !reducedMotion()) return;
      setShown(hardy.rate, false);
    } else {
      setShown(hardy.rate, true);
      setHtml(hardy.rate, html);
    }
    fadeAt = -1;
    setClass(hardy.rate, "out", false);
    if (next !== kind) {
      kind = next;
      holdWidth(hardy.rate, false);
    }
    if (html === shownRate) return;
    shownRate = html;
    if (html) holdWidth(hardy.rate, true);
    hardy.refit();
  };

  return {
    root: hardy.root,
    update: updateHardy,
    updateRate,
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
  const met = h("span", "boost-met");
  const target = h("span", "label strong");
  const until = h("span");
  const bar = h("div", "bar");
  const fill = h("i");
  const meter = h("div", "line note");
  const rate = h("span");
  const best = h("span", "faint");
  put(goalLine, goalName, met, target, until);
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
    setHtml(target, texHtml(targetHtml(s, cost)));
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
      setShown(met, !!goal?.met);
      if (goal) {
        setText(goalName, goal.name);
        if (goal.met) {
          setHtmlOf(met, goal.met, checkHtml);
          setTitle(met, s.challenge > 0 ? CHALLENGE_MET_HINT : MET_HINT);
        }
        if (showTarget) updateTarget(s, goal.cost);
        if (timed || reached) setHtml(until, timed ? etaText(Math.ceil(time)) : "✓");
        if (showBar) setFill(progress(s, goal.cost, goal.start));
      }
      const metered = !inOracle(s) && hasPerk(s, "markupMeter") && s.op < CORE.overflowOp;
      const live = metered && s.run.ms > 1000;
      setShown(meter, metered);
      setClass(meter, "blank", !live);
      if (!live) return;
      setHtmlOf(rate, markupGain(s) / (s.run.ms / 1000), meterHtml);
      setHtmlOf(best, s.run.bestRate, bestHtml);
    },
  };
}

/** Creates the header: count expression, chips that open their tabs, and goal metrics. */
export function buildHud(open: (tab: number) => void, replayCard: () => void): Hud {
  const root = h("header", "hud");
  const hardy = hardyText();
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  let textAt = -Infinity;
  let slow = false;
  const clock = clockChip();
  const verseChip = h("span", "chip");
  const cyclesChip = h("span", "chip");
  verseChip.title = "Incrementy";
  const laurelChip = h("span", "chip");
  laurelChip.title = "Shields";
  const appleChip = h("span", "chip");
  appleChip.title = "Trophies";
  const pieceChip = h("span", "chip");
  pieceChip.title = "Pieces";
  const challengeChip = h("span", "chip");
  const decrementyChip = h("span", "chip");
  decrementyChip.title = DECREMENTY_HINT;
  const decrementyAmount = decrementyChip.appendChild(h("span"));
  const decrementyRise = decrementyChip.appendChild(h("span", "rate"));
  const replayChip = h("span", "chip replay-chip");
  const omega = omegaChip();
  const metric = goalMetric();
  put(chips, opChip, clock.el, verseChip, cyclesChip, laurelChip, appleChip, pieceChip, challengeChip, decrementyChip, replayChip, omega.el);
  put(root, hardy.root, chips, metric.root);
  linkChip(opChip, TAB.markup, open);
  linkChip(verseChip, TAB.verse, open);
  linkChip(cyclesChip, TAB.oracle, open);
  linkChip(laurelChip, TAB.arena, open);
  linkChip(appleChip, TAB.tree, open);
  linkChip(pieceChip, TAB.tree, open);
  linkChip(challengeChip, TAB.challenges, open);
  linkChip(decrementyChip, TAB.challenges, open);
  pressChip(replayChip, replayCard);
  linkChip(omega.el, TAB.challenges, open);

  return {
    root,
    opRect: () => (opChip.hidden ? hardy.root : opChip).getBoundingClientRect(),
    pulse: () => replay(opChip, "pulse"),
    update: (s, shown, loop) => {
      const now = performance.now();
      const frozen = inVerse(s);
      const oracle = inOracle(s);
      setShown(opChip, !frozen && !oracle && (begun(s) || canMarkup(s)));
      if (now - textAt >= (shown.psi && !oracle ? PSI_TEXT_MS : TEXT_MS) || slowCounter(s) !== slow) {
        textAt = now;
        slow = slowCounter(s);
        hardy.update(s, shown);
        setHtmlOf(opChip, s.op, opChipHtml);
        setTitle(opChip, opCapped(s.op) ? opCapText(base(s)) : "");
        holdWidth(opChip, loop.looping && !opChip.hidden);
      }
      hardy.updateRate(s, shown, loop, now);
      setShown(verseChip, frozen);
      if (frozen) setHtmlOf(verseChip, s.verse.incrementy, verseChipHtml);
      setShown(cyclesChip, oracle);
      if (oracle) {
        setHtmlOf(cyclesChip, s.oracle.cycles, cyclesChipHtml);
      }
      const replaying = s.oracle.replay > 0;
      setShown(laurelChip, !replaying && laurelsEarned(s) > 0);
      setHtmlOf(laurelChip, laurels(s), laurelCost);
      setShown(appleChip, !oracle && !replaying && applesEarned(s) > 0);
      if (!oracle) setHtmlOf(appleChip, apples(s), appleCost);
      setShown(pieceChip, !oracle && !replaying && lemmasEarned(s) > 0);
      if (!oracle) setHtmlOf(pieceChip, Math.max(0, lemmas(s)), lemmaCost);
      setShown(challengeChip, !oracle && s.challenge > 0);
      if (!oracle) {
        setHtmlOf(challengeChip, s.challenge, challengeChipHtml);
        setClass(challengeChip, "ready", canComplete(s));
      }
      const eight = !oracle && inChal(s, 8);
      setShown(decrementyChip, eight);
      if (eight) {
        setHtmlOf(decrementyAmount, s.decrementy, decrementyChipHtml);
        setHtmlOf(decrementyRise, decrementyRate(s, base(s)) * 1000, decrementyRateHtml);
      }
      setShown(replayChip, replaying);
      if (replaying) setHtmlOf(replayChip, s.oracle.replay * 16 + s.oracle.replays[s.oracle.replay - 1], () => replayChipHtml(s.oracle.replay, s));
      clock.update(s);
      omega.update(s);
      metric.update(s);
    },
  };
}
