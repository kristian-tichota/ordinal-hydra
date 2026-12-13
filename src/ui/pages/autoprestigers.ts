import { BASELESS, COLLAPSE } from "../../config";
import { singularityUnlocked } from "../../game/singularity";
import { boostRate } from "../../game/collapse";
import { baselessLevel, milestone } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { AutoLimit, Game } from "../contract";
import { bindHtml, button, h, put, setHtmlOf, setOff, setShown, setTitle, setValue } from "../dom";
import { ICON, challengeProse, fmt, omegaCost, shortText, speedHtml } from "../format";
import { type View, faint, line, liveTip, numberInput, section, setToggle, toggle } from "../kit";

const TIER_3_UPGRADES = 10;
const AUTOBUYERS = 1.5;
const ADVANCED_SHIFT = 3;
const LOG_AUTO_COST = Math.log10(COLLAPSE.autoCost);
const LOG_BULK_COST = Math.log10(COLLAPSE.autoBulkCost);

const boostsRateHtml = (x: number): string => (x >= 1 ? `${fmt(x)} Factor Boosts/s` : "");

const PRESTIGERS = [
  { kind: "shiftAuto", toggle: "autoShift", name: "Factor Shift", hint: "Each level adds one attempt per second. Failed attempts do not accumulate." },
  { kind: "boostAuto", toggle: "autoBoost", name: "Factor Boost", hint: "Automatic boosts require at least the BHO in OP and more boosts than the next Sluggish Milestone allows. Challenges suspend them." },
] as const;

/** Creates the Autoprestigers view: Tier 3 automation and milestone autobuyers. */
export function autoprestigersView(game: Game): View {
  const root = h("div");
  const max = button("Spend 50%", () => game.maxAutoprestigers(), "small primary");
  liveTip(max, (s) => {
    const pairs = s.collapse.omega.div(COLLAPSE.autoBulkCost).floor();
    return `Both autoprestigers gain $\\lfloor\\aleph_\\omega / ${COLLAPSE.autoBulkCost}\\rfloor$ levels each. This buys ${shortText(pairs)} pairs for ${shortText(pairs.mul(COLLAPSE.autoBulkSpend))} ℵω in total.`;
  });
  const tier3 = section(root, "Tier 3", max, "Tier 3 works offline.");
  liveTip(tier3.value, (s) => `The estimate includes both autoprestigers${singularityUnlocked(s) ? " and the Singularity multiplier" : ""}. The best rate is ${shortText(s.collapse.bestFbps)} Factor Boosts per second.`);
  const prestigers = PRESTIGERS.map((spec) => {
    const buy = button("", () => game.buyAutoprestiger(spec.kind));
    buy.innerHTML = `+1 · ${omegaCost(COLLAPSE.autoCost)}`;
    const sw = toggle(() => game.toggle(spec.toggle));
    const row = faint(line(tier3.box, spec.name, buy, sw));
    setTitle(row.el, spec.hint);
    return { spec, buy, sw, row };
  });
  const advancedSwitch = toggle(() => game.toggle("advancedShift"));
  const advanced = faint(line(tier3.box, "Advanced Autoshift", advancedSwitch));
  bindHtml(advanced.value, () => challengeProse(`Stops at ${fmt(BASELESS.advancedShifts)} Factor Shifts in Challenge 8`));

  const auto = section(root, "Autobuyers");
  const limit = (key: AutoLimit, max: number, label: string): HTMLInputElement => numberInput(0, max, (v) => game.setAutoLimit(key, v), label);
  const buySwitch = toggle(() => game.toggle("autoBuy"));
  const tenSwitch = toggle(() => game.toggle("ignoreTen"));
  const eightSwitch = toggle(() => game.toggle("ignoreEight"));
  const completeSwitch = toggle(() => game.toggle("autoComplete"));
  const collapseSwitch = toggle(() => game.toggle("autoCollapse"));
  const completeAt = limit("completeAt", 3, "Challenges 1–7");
  const eightAt = limit("eightAt", Infinity, "Challenge 8");
  const collapseAfter = limit("collapseAfter", Infinity, "Collapse after seconds");
  const target = (label: string): HTMLElement => {
    const el = h("span", "faint");
    el.innerHTML = `${label} ${ICON.check}`;
    return el;
  };
  setTitle(line(auto.box, "Booster Upgrades", buySwitch).el, "Purchases follow row order. Entering or leaving a Challenge refunds paid upgrades. Challenge 8 keeps both Tier 2 autobuyers on entry.");
  setTitle(line(auto.box, "Skip Base 5", tenSwitch).el, "Challenges 4, 6 and 7 still allow automatic purchases of the Base 5 upgrade.");
  setTitle(line(auto.box, "Skip in Challenge 8", eightSwitch).el, "This also skips free upgrades. They remain available for manual purchase.");
  const challenges = line(auto.box, "Challenges", completeSwitch);
  setTitle(challenges.el, "Set the number of completions to claim before leaving. Zero disables automatic completion for Challenges 1–7. In Challenge 8, zero claims the next available completion.");
  put(challenges.value, target("1–7"), completeAt, target("8"), eightAt);
  const collapseRow = line(auto.box, "Collapse", collapseSwitch);
  setTitle(collapseRow.el, "The timer sets the minimum run length in seconds. Collapse still requires a qualifying run and cannot trigger automatically offline.");
  put(collapseRow.value, collapseAfter, h("span", "faint", "s"));

  const updateTier3 = (s: State): void => {
    const c = s.collapse;
    const upgrades = milestone(s, TIER_3_UPGRADES);
    const omega = log10Of(c.omega);
    setHtmlOf(tier3.value, boostRate(s), boostsRateHtml);
    setShown(max, upgrades);
    setOff(max, omega < LOG_BULK_COST);
    for (const { spec, buy, sw, row } of prestigers) {
      const on = c[spec.toggle];
      setHtmlOf(row.value, on ? c[spec.kind] : 0, speedHtml);
      setShown(buy, upgrades);
      setOff(buy, omega < LOG_AUTO_COST);
      setToggle(sw, on);
    }
    setShown(advanced.el, baselessLevel(s) >= ADVANCED_SHIFT);
    setToggle(advancedSwitch, s.baseless.advancedShift);
  };

  const updateAutobuyers = (s: State): void => {
    const q = s.collapse.qol;
    setShown(auto.box, milestone(s, AUTOBUYERS));
    setToggle(buySwitch, q.autoBuy);
    setToggle(tenSwitch, q.ignoreTen);
    setToggle(eightSwitch, q.ignoreEight);
    setToggle(completeSwitch, q.autoComplete);
    setToggle(collapseSwitch, q.autoCollapse);
    setValue(completeAt, q.completeAt);
    setValue(eightAt, q.eightAt);
    setValue(collapseAfter, q.collapseAfter);
  };

  return {
    root,
    update: (s) => {
      updateTier3(s);
      updateAutobuyers(s);
    },
  };
}
