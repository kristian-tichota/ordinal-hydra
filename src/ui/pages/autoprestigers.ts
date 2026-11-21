import { COLLAPSE } from "../../config";
import { boostRate } from "../../game/collapse";
import { baselessLevel, milestone } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { AutoLimit, Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown, setValue } from "../dom";
import { fmt, omegaHtml } from "../format";
import { type View, line, numberInput, section, setToggle } from "../kit";

const TIER_3_UPGRADES = 10;
const AUTOBUYERS = 1.5;
const ADVANCED_SHIFT = 3;
const LOG_AUTO_COST = Math.log10(COLLAPSE.autoCost);
const LOG_BULK_COST = Math.log10(COLLAPSE.autoBulkCost);

const rateHtml = (x: number): string => `<span class="faint">${fmt(x)}/s</span>`;
const boostsRateHtml = (x: number): string => (x >= 1 ? `${fmt(x)} Factor Boosts/s` : "");

const PRESTIGERS = [
  { kind: "shiftAuto", toggle: "autoShift", name: "Factor Shift" },
  { kind: "boostAuto", toggle: "autoBoost", name: "Factor Boost" },
] as const;

/** Creates the Autoprestigers view: Tier 3 automation and milestone autobuyers. */
export function autoprestigersView(game: Game): View {
  const root = h("div");
  const max = button("Max", () => game.maxAutoprestigers(), "small green");
  const tier3 = section(root, "Tier 3", max);
  const prestigers = PRESTIGERS.map((spec) => {
    const buy = button("", () => game.buyAutoprestiger(spec.kind));
    buy.innerHTML = `+1 · ${omegaHtml(COLLAPSE.autoCost)}`;
    const toggle = button("", () => game.toggleAuto(spec.toggle), "toggle");
    return { spec, buy, toggle, row: line(tier3.box, spec.name, buy, toggle) };
  });
  const advancedSwitch = button("", () => game.toggleAuto("advancedShift"), "toggle");
  const advanced = line(tier3.box, "Advanced Autoshift", advancedSwitch);

  const auto = section(root, "Autobuyers");
  const limit = (key: AutoLimit, max: number): HTMLInputElement => numberInput(0, max, (v) => game.setAutoLimit(key, v));
  const buySwitch = button("", () => game.toggleAuto("autoBuy"), "toggle");
  const completeSwitch = button("", () => game.toggleAuto("autoComplete"), "toggle");
  const collapseSwitch = button("", () => game.toggleAuto("autoCollapse"), "toggle");
  const completeAt = limit("completeAt", 3);
  const eightAt = limit("eightAt", Infinity);
  const collapseAfter = limit("collapseAfter", Infinity);
  line(auto.box, "Booster Upgrades", buySwitch);
  put(line(auto.box, "Challenges", completeSwitch).value, h("span", "faint", "1–7"), completeAt, h("span", "faint", "8"), eightAt);
  put(line(auto.box, "Collapse", collapseSwitch).value, collapseAfter, h("span", "faint", "s"));

  const updateTier3 = (s: State): void => {
    const c = s.collapse;
    const upgrades = milestone(s, TIER_3_UPGRADES);
    const omega = log10Of(c.omega);
    setHtmlOf(tier3.value, boostRate(s), boostsRateHtml);
    setShown(max, upgrades);
    setOff(max, omega < LOG_BULK_COST);
    for (const { spec, buy, toggle, row } of prestigers) {
      const on = c[spec.toggle];
      setHtmlOf(row.value, on ? c[spec.kind] : 0, rateHtml);
      setShown(buy, upgrades);
      setOff(buy, omega < LOG_AUTO_COST);
      setToggle(toggle, on);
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
