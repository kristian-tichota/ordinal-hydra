import type Decimal from "break_eternity.js";
import { hasAleph } from "../../game/rules";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setText } from "../dom";
import { fmt, timesHtml } from "../format";
import { type View, card } from "../kit";

const ALEPHS = [
  { name: "ℵ<sub>0</sub>", target: "Tier 1", aleph: 0, boosted: "" },
  { name: "ℵ<sub>1</sub>", target: "Tier 2", aleph: 6, boosted: "Tier 2 · Dynamic Factor cap" },
  { name: "ℵ<sub>2</sub>", target: "OP", aleph: 5, boosted: "OP · Incrementy" },
];

const powerHtml = (x: Decimal): string => `Power ${fmt(x)}`;

/** Creates the Aleph Power view: one card per assigned Cardinal. */
export function cardinalsView(game: Game): View {
  const root = h("div", "grid");
  root.style.setProperty("--cols", String(ALEPHS.length));
  const columns = ALEPHS.map((spec, i) => {
    const c = card(root, spec.name, "aleph");
    const mult = h("b");
    const target = h("span", "faint");
    const power = h("div", "faint");
    const one = button("+1", () => game.assign(i, false), "small");
    const all = button("All", () => game.assign(i, true), "small");
    put(c.el, put(h("div", "effect"), mult, target), power, put(h("div", "row"), one, all));
    return { spec, c, mult, target, power, one, all };
  });

  return {
    root,
    update: (s) => {
      const col = s.collapse;
      const empty = log10Of(col.cardinals) < 0;
      for (let i = 0; i < columns.length; i++) {
        const { spec, c, mult, target, power, one, all } = columns[i];
        setHtmlOf(c.side, col.points[i], fmt);
        setHtmlOf(mult, col.mult[i], timesHtml);
        setText(target, spec.aleph && hasAleph(s, spec.aleph) ? spec.boosted : spec.target);
        setHtmlOf(power, col.power[i], powerHtml);
        setOff(one, empty);
        setOff(all, empty);
      }
    },
  };
}
