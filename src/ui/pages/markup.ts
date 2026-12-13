import { CORE, ROUTE, ROUTES } from "../../config";
import { autoCost, challengesUnlocked, double, dynamicCap, dynamicDrain, dynamicPower, dynamicRise, dynamicValue, factorCost, factorLevelMult, factorMult, has, hasAleph, inChal, incrementyExtended, manifoldEffect, mutualBoost, rawDynamicCap, psiDriftRate, quadrupler, shiftAllowed, shiftCost, tier1Mult, treeTierMult } from "../../game/rules";
import { darkUnlocked } from "../../game/singularity";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { fmt, liveTimesHtml, opCost, shortText, speedHtml, times, timesHtml } from "../format";
import { hint } from "../keys";
import { type View, amountRate, faint, line, liveTip, section, tags } from "../kit";
import { tabbedPage } from "../subtabs";
import { resetBy } from "../steady";
import { type Page, TAB, type Tabs } from "../tabs";
import { darkView } from "./dark";
import { RESET } from "../../game/tree";

const MAXED = -1;

const autoPriceHtml = (cost: number): string => (cost === MAXED ? "Max" : opCost(cost));
const factorPriceHtml = (cost: number): string => (Number.isFinite(cost) ? opCost(cost) : "✓");
const shiftPriceHtml = (cost: number): string => (Number.isFinite(cost) ? opCost(cost) : "∞");
const levelHtml = (x: number): string => `<b>${times(x)}</b>`;
const quadText = (x: number): string => `Quadrupler ${times(x)}`;
const dynamicText = (s: State): string => `Dynamic Factor ${times(dynamicValue(s), 3)}, cap ${times(dynamicCap(s), 3)}`;

function dynamicHint(s: State): string {
  const drain = dynamicDrain(s);
  const squared = dynamicPower(s) === 2;
  const bonus = incrementyExtended(s) ? ` Manifolds multiply the base cap of ${shortText(rawDynamicCap(s))} by ${shortText(manifoldEffect(s))}.` : "";
  const rate = `Growth is ${shortText(dynamicRise(s))}/s${drain ? ` with a drain of ${shortText(drain)}/s` : ""}.`;
  return `${rate}${bonus}${squared ? " This Challenge squares the resulting factor and cap." : ""} Markup resets the base factor to $1$ when it resets the ordinal.`;
}

const tierText = (x: number): string => `${ROUTES[ROUTE.dilation].leaves[2].name} ${times(x, 2)}`;
const driftHtml = (x: number): string => `${x.toFixed(2)}/s until Tier 2`;
function shiftHint(s: State): string {
  if (!shiftAllowed(s)) return "Challenge 5 limits each run to two shifts.";
  if (s.shifts === 7) return `Press ${hint("shift")} to gain the first Factor Boost. The run resets, including all Factor Shifts.`;
  const effect = inChal(s, 4) ? "The base stays fixed." : "The base falls by one before modifiers.";
  return `Press ${hint("shift")} to unlock Factor ${s.shifts + 1}. ${effect} The ordinal, OP, Tier 1 autoclickers and Factor levels reset.`;
}

/** Creates the Factors view: Tier 1 autoclickers, Factors, and Factor Shift. */
function factorsView(game: Game): View {
  const root = h("div");
  const maxAutos = button("Max All", () => game.maxAutos(), "small primary");
  liveTip(maxAutos, (s) => `Buy one of each type, then spend remaining OP on Successor first. Press ${hint("maxAll")} to buy autoclickers${s.factors.length ? " and Factors" : ""}.`);
  const tier1 = section(root, "Tier 1 autoclickers", maxAutos);
  const autoSpecs = [
    { key: "succAuto", other: "limAuto", name: "Successor", act: () => game.buySucc() },
    { key: "limAuto", other: "succAuto", name: "Maximize", act: () => game.buyLim() },
  ] as const;
  const autos = autoSpecs.map(({ key, other, name, act }) => {
    const buy = button("", act);
    const row = line(tier1.box, name, buy);
    const [owned, speed] = amountRate(row);
    liveTip(row.el, (s) => {
      if (inChal(s, 1)) return "Challenge 1 limits each type to one autoclicker.";
      if (s.op > CORE.overflowOp) return "Match the autoclicker count to current OP at no cost.";
      const bonus = mutualBoost(s, s[other]);
      const source = hasAleph(s, 2) ? ` The other type contributes a factor of ${shortText(bonus)}.` : "";
      return `Each autoclicker adds ${shortText(tier1Mult(s) * bonus)}/s to the rate.${source}\nWith $n$ owned, the next costs $${CORE.autoCost} \\times 2^n$ OP.`;
    });
    return { key, other, buy, owned, speed };
  });
  const psiRow = faint(line(tier1.box, "Markup"));
  const maxFactors = button("Max All", () => game.maxFactors(), "small primary", `Buy levels in Factor order, starting with Factor 1. The ${hint("maxAll")} key also buys autoclickers.`);
  const factors = section(root, "Factors", maxFactors, "Multiply the bonuses together to get the Tier 1 speed multiplier.");
  const rows = CORE.factorMax.map((_, i) => {
    const buy = button("", () => game.buyFactor(i));
    liveTip(buy, (s) => {
      if (inChal(s, 2)) return "Challenge 2 blocks Factor purchases.";
      const n = s.factors[i];
      if (!Number.isFinite(factorCost(i, n))) return `The maximum paid level is ${n}.`;
      const step = has(s, 1) ? shortText(double(s)) : "1";
      return `Each level adds ${step} to this multiplier. At paid level $n=${n}$, the next costs $10^{${i + 1} \\cdot ${CORE.factorCostExp[i]}^n}$ OP.`;
    });
    return { buy, row: line(factors.box, `Factor ${i + 1}`, buy) };
  });
  const [quadTag, dynamicTag, tierTag] = tags(root, 3);
  liveTip(dynamicTag, dynamicHint);
  const extras = quadTag.parentElement!;
  const shiftBox = h("div", "sec");
  root.append(shiftBox);
  const shiftButton = button("", () => game.shift(), "gold");
  const shift = line(shiftBox, "Factor Shift", shiftButton);
  liveTip(shift.el, shiftHint);
  liveTip(quadTag, (s) => `Both Tier 1 autoclickers gain this bonus.${challengesUnlocked(s) ? " Challenges 6–8 disable it." : ""}`);
  resetBy(tier1.box, RESET.shift);
  resetBy(factors.box, RESET.shift);
  resetBy(shiftBox, RESET.boost);

  const updateTier1 = (s: State): void => {
    const mult = tier1Mult(s);
    const overflow = s.op > CORE.overflowOp && !inChal(s, 1);
    setHtmlOf(tier1.value, mult, liveTimesHtml);
    for (const auto of autos) {
      const owned = s[auto.key];
      const cost = autoCost(s, owned);
      setHtmlOf(auto.owned, owned, fmt);
      setHtmlOf(auto.speed, owned >= CORE.overflowOp ? Infinity : owned * mult * mutualBoost(s, s[auto.other]), speedHtml);
      setHtmlOf(auto.buy, overflow ? MAXED : cost, autoPriceHtml);
      setOff(auto.buy, overflow ? owned >= s.op : s.op < cost);
    }
    const drift = psiDriftRate(s);
    setShown(psiRow.el, drift > 0);
    if (drift > 0) setHtmlOf(psiRow.value, Math.round(drift * 100) / 100, driftHtml);
  };

  const updateFactors = (s: State): void => {
    setShown(factors.box, s.factors.length > 0);
    setHtmlOf(factors.value, factorMult(s), timesHtml);
    for (let i = 0; i < rows.length; i++) {
      const { buy, row } = rows[i];
      const owned = i < s.factors.length;
      setShown(row.el, owned);
      if (!owned) continue;
      const cost = factorCost(i, s.factors[i]);
      setHtmlOf(row.value, factorLevelMult(s, i), levelHtml);
      setHtmlOf(buy, cost, factorPriceHtml);
      setClass(buy, "maxed", !Number.isFinite(cost));
      setOff(buy, s.op < cost || inChal(s, 2));
    }
    setOff(maxFactors, rows.every((r) => r.row.el.hidden || r.buy.disabled));
  };

  const updateTags = (s: State): void => {
    const quad = s.boostUnlocked || s.shifts === 7;
    setShown(quadTag, quad);
    setHtmlOf(quadTag, quadrupler(s), quadText);
    setShown(dynamicTag, s.dynamicUnlocked);
    if (s.dynamicUnlocked) setHtml(dynamicTag, dynamicText(s));
    const tiers = treeTierMult(s) > 1;
    setShown(tierTag, tiers);
    setHtmlOf(tierTag, treeTierMult(s), tierText);
    setShown(extras, quad || s.dynamicUnlocked || tiers);
  };

  const updateShift = (s: State): void => {
    const cost = shiftCost(s);
    const allowed = shiftAllowed(s);
    setShown(shiftBox, !(s.boostUnlocked && s.shifts >= 7));
    setTextOf(shift.value, s.shifts, String);
    setHtmlOf(shiftButton, allowed ? cost : Infinity, shiftPriceHtml);
    setOff(shiftButton, s.op < cost || !allowed);
  };

  return {
    root,
    update: (s) => {
      updateTier1(s);
      updateFactors(s);
      updateTags(s);
      updateShift(s);
      setOff(maxAutos, autos.every((a) => a.buy.disabled));
    },
  };
}

/** Creates the Markup tab: Factors, and Dark Upgrades once revealed. */
export function markupPage(game: Game, tabs: Tabs): Page {
  return tabbedPage(tabs, TAB.markup, [
    { name: "Factors", view: factorsView(game) },
    { name: "Dark Upgrades", view: darkView(game), visible: darkUnlocked },
  ]);
}
