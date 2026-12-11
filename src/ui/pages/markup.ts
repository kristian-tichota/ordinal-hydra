import { CORE, ROUTE, ROUTES } from "../../config";
import { autoCost, dynamicCap, dynamicDrain, dynamicRise, dynamicValue, factorCost, factorLevelMult, factorMult, inChal, mutualBoost, psiDriftRate, quadrupler, shiftAllowed, shiftCost, tier1Mult, treeTierMult } from "../../game/rules";
import { darkUnlocked } from "../../game/singularity";
import type { State } from "../../game/state";
import { numText } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf, setTitle } from "../dom";
import { fmt, liveTimesHtml, opCost, speedHtml, times, timesHtml } from "../format";
import { hint } from "../keys";
import { type View, amountRate, faint, line, section, tags } from "../kit";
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
const perSecond = (x: number): string => `${x < 1e3 ? x.toFixed(3) : numText(x)} per second`;
const riseText = (rise: number, drain: number): string =>
  `${Number.isNaN(rise) ? "Rises" : `Rises ${perSecond(rise)}`} to its cap.${Number.isNaN(drain) ? " Drops." : drain > 0 ? ` Drops ${perSecond(drain)}.` : ""} Resets on Markup.`;
const tierText = (x: number): string => `${ROUTES[ROUTE.dilation].leaves[2].name} ${times(x, 2)}`;
const driftHtml = (x: number): string => `${x.toFixed(2)}/s until Tier 2`;
const SHIFT_RULE = "Each Factor Shift adds a Factor and lowers the base by 1.";

/** Creates the Factors view: Tier 1 autoclickers, Factors, and Factor Shift. */
function factorsView(game: Game): View {
  const root = h("div");
  const maxAutos = button("Max All", () => game.maxAutos(), "small primary", hint("maxAll"));
  const tier1 = section(root, "Tier 1", maxAutos);
  const autoSpecs = [
    { key: "succAuto", other: "limAuto", name: "Successor", act: () => game.buySucc() },
    { key: "limAuto", other: "succAuto", name: "Maximize", act: () => game.buyLim() },
  ] as const;
  const autos = autoSpecs.map(({ key, other, name, act }) => {
    const buy = button("", act);
    const [owned, speed] = amountRate(line(tier1.box, name, buy));
    return { key, other, buy, owned, speed };
  });
  const psiRow = faint(line(tier1.box, "Markup"));
  const maxFactors = button("Max All", () => game.maxFactors(), "small primary", hint("maxAll"));
  const factors = section(root, "Factors", maxFactors);
  const rows = CORE.factorMax.map((_, i) => {
    const buy = button("", () => game.buyFactor(i));
    return { buy, row: line(factors.box, `Factor ${i + 1}`, buy) };
  });
  const [quadTag, dynamicTag, tierTag] = tags(root, 3);
  const extras = quadTag.parentElement!;
  const shiftBox = h("div", "sec");
  root.append(shiftBox);
  const shiftButton = button("", () => game.shift(), "gold", hint("shift"));
  const shift = line(shiftBox, "Factor Shift", shiftButton);
  shift.el.title = SHIFT_RULE;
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
    if (s.dynamicUnlocked) {
      setHtml(dynamicTag, dynamicText(s));
      setTitle(dynamicTag, riseText(dynamicRise(s), dynamicDrain(s)));
    }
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
