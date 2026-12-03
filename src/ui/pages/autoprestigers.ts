import { COLLAPSE } from "../../config";
import { boostRate } from "../../game/collapse";
import { baselessLevel, milestone } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { AutoLimit, Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown, setValue } from "../dom";
import { ICON, fmt, omegaCost, speedHtml } from "../format";
import { type View, faint, line, numberInput, section, setToggle, toggle } from "../kit";

const TIER_3_UPGRADES = 10;
const AUTOBUYERS = 1.5;
const ADVANCED_SHIFT = 3;
const LOG_AUTO_COST = Math.log10(COLLAPSE.autoCost);
const LOG_BULK_COST = Math.log10(COLLAPSE.autoBulkCost);

const boostsRateHtml = (x: number): string => (x >= 1 ? `${fmt(x)} Factor Boosts/s` : "");

const PRESTIGERS = [
  { kind: "shiftAuto", toggle: "autoShift", name: "Factor Shift" },
  { kind: "boostAuto", toggle: "autoBoost", name: "Factor Boost" },
] as const;

/** Creates the Autoprestigers view: Tier 3 automation and milestone autobuyers. */
export function autoprestigersView(game: Game): View {
  const root = h("div");
  const max = button("Max", () => game.maxAutoprestigers(), "small primary");
  const tier3 = section(root, "Tier 3", max);
  const prestigers = PRESTIGERS.map((spec) => {
    const buy = button("", () => game.buyAutoprestiger(spec.kind));
    buy.innerHTML = `+1 · ${omegaCost(COLLAPSE.autoCost)}`;
    const sw = toggle(() => game.toggle(spec.toggle));
    const row = faint(line(tier3.box, spec.name, buy, sw));
    return { spec, buy, sw, row };
  });
  const advancedSwitch = toggle(() => game.toggle("advancedShift"));
  const advanced = line(tier3.box, "Advanced Autoshift", advancedSwitch);

  const auto = section(root, "Autobuyers");
  const limit = (key: AutoLimit, max: number, label: string): HTMLInputElement => numberInput(0, max, (v) => game.setAutoLimit(key, v), label);
  const buySwitch = toggle(() => game.toggle("autoBuy"));
  const completeSwitch = toggle(() => game.toggle("autoComplete"));
  const collapseSwitch = toggle(() => game.toggle("autoCollapse"));
  const completeAt = limit("completeAt", 3, "Challenges 1–7");
  const eightAt = limit("eightAt", Infinity, "Challenge 8");
  const collapseAfter = limit("collapseAfter", Infinity, "Collapse after seconds");
  line(auto.box, "Booster Upgrades", buySwitch);
  const target = (label: string): HTMLElement => {
    const el = h("span", "faint");
    el.innerHTML = `${label} ${ICON.check}`;
    return el;
  };
  put(line(auto.box, "Challenges", completeSwitch).value, target("1–7"), completeAt, target("8"), eightAt);
  put(line(auto.box, "Collapse", collapseSwitch).value, collapseAfter, h("span", "faint", "s"));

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
