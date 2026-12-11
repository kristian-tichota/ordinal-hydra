import Decimal from "break_eternity.js";
import { alephPowerLog, canAssign } from "../../game/collapse";
import { hasAleph } from "../../game/rules";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setText, setTitle } from "../dom";
import { fmt, gainHtml, liveTimesHtml, shortHtml } from "../format";
import { type View, line } from "../kit";

const ALEPHS = [
  { name: "ℵ₀", target: "Tier 1", aleph: 0, boosted: "" },
  { name: "ℵ₁", target: "Tier 2", aleph: 6, boosted: "Tier 2 · Dynamic Factor cap" },
  { name: "ℵ₂", target: "OP", aleph: 5, boosted: "OP · Incrementy" },
];

const POWER_HINT = "The rate comes from the assigned ℵ. Power also rises by 1 every 3 s, up to 1,200.";
const FIRST_HINT = "The first Cardinal goes to ℵ₁";
const LONG_RATE = 300;

const powerHtml = (x: Decimal): string => `Power ${shortHtml(x)}`;
const rateHtml = (lg: number): string => (lg === -Infinity ? "+0/s" : gainHtml(lg < LONG_RATE ? Math.pow(10, lg) : Decimal.pow10(lg)));

/** Creates the Aleph Power view: one row per ℵ with its Cardinals, multiplier, and power. */
export function cardinalsView(game: Game): View {
  const root = h("div", "alephs");
  const rows = ALEPHS.map((spec, i) => {
    const one = button("Assign 1", () => game.assign(i, false), "small");
    const all = button("Assign all", () => game.assign(i, true), "small");
    const row = line(root, spec.name, one, all);
    const count = h("b");
    const power = h("span", "faint");
    const rate = h("span", "faint");
    power.title = rate.title = POWER_HINT;
    const mult = h("b");
    const target = h("span");
    row.value.append(put(h("div"), count, power, rate), put(h("div", "note"), mult, target));
    return { spec, count, mult, target, power, rate, one, all };
  });

  return {
    root,
    update: (s) => {
      const col = s.collapse;
      for (let i = 0; i < rows.length; i++) {
        const { spec, count, mult, target, power, rate, one, all } = rows[i];
        const p = log10Of(col.points[i]);
        setHtmlOf(count, col.points[i], fmt);
        setHtmlOf(mult, col.mult[i], liveTimesHtml);
        setText(target, spec.aleph && hasAleph(s, spec.aleph) ? spec.boosted : spec.target);
        setHtmlOf(power, col.power[i], powerHtml);
        setHtmlOf(rate, p >= 0 ? alephPowerLog(p) : -Infinity, rateHtml);
        const blocked = !col.assigned && i !== 1;
        const off = !canAssign(s, i);
        setOff(one, off);
        setOff(all, off);
        setTitle(one, blocked ? FIRST_HINT : "");
        setTitle(all, blocked ? FIRST_HINT : "");
      }
    },
  };
}
