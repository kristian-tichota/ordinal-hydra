import type Decimal from "break_eternity.js";
import { hasAleph } from "../../game/rules";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setText } from "../dom";
import { fmt, liveTimesHtml } from "../format";
import { type View, line } from "../kit";

const ALEPHS = [
  { name: "ℵ₀", target: "Tier 1", aleph: 0, boosted: "" },
  { name: "ℵ₁", target: "Tier 2", aleph: 6, boosted: "Tier 2 · Dynamic Factor cap" },
  { name: "ℵ₂", target: "OP", aleph: 5, boosted: "OP · Incrementy" },
];

const powerHtml = (x: Decimal): string => `Power ${fmt(x)}`;

/** Creates the Aleph Power view: one row per ℵ with its Cardinals, multiplier, and power. */
export function cardinalsView(game: Game): View {
  const root = h("div", "alephs");
  const rows = ALEPHS.map((spec, i) => {
    const one = button("Assign 1", () => game.assign(i, false), "small");
    const all = button("Assign all", () => game.assign(i, true), "small");
    const row = line(root, spec.name, one, all);
    const count = h("b");
    const power = h("span", "faint");
    const mult = h("b");
    const target = h("span");
    row.value.append(put(h("div"), count, power), put(h("div", "note"), mult, target));
    return { spec, count, mult, target, power, one, all };
  });

  return {
    root,
    update: (s) => {
      const col = s.collapse;
      const empty = log10Of(col.cardinals) < 0;
      for (let i = 0; i < rows.length; i++) {
        const { spec, count, mult, target, power, one, all } = rows[i];
        setHtmlOf(count, col.points[i], fmt);
        setHtmlOf(mult, col.mult[i], liveTimesHtml);
        setText(target, spec.aleph && hasAleph(s, spec.aleph) ? spec.boosted : spec.target);
        setHtmlOf(power, col.power[i], powerHtml);
        setOff(one, empty);
        setOff(all, empty);
      }
    },
  };
}
