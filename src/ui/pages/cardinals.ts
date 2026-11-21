import type Decimal from "break_eternity.js";
import { hasAleph } from "../../game/rules";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setText } from "../dom";
import { fmt } from "../format";
import type { View } from "../kit";

const ALEPHS = [
  { name: "ℵ<sub>0</sub>", target: "Tier 1", aleph: 0, boosted: "" },
  { name: "ℵ<sub>1</sub>", target: "Tier 2", aleph: 6, boosted: "Tier 2 · Dynamic Factor cap" },
  { name: "ℵ<sub>2</sub>", target: "OP", aleph: 5, boosted: "OP · Incrementy" },
];

const multHtml = (x: number): string => `×${fmt(x)}`;
const powerHtml = (x: Decimal): string => `Power ${fmt(x)}`;

/** Creates the Aleph Power view: one column per assigned Cardinal. */
export function cardinalsView(game: Game): View {
  const root = h("div", "grid3");
  const columns = ALEPHS.map((spec, i) => {
    const card = h("div", "card aleph");
    const title = h("div", "title");
    const name = h("span");
    name.innerHTML = spec.name;
    const points = h("span");
    put(title, name, points);
    const effect = h("div", "effect");
    const mult = h("b");
    const target = h("span", "faint");
    put(effect, mult, target);
    const power = h("div", "faint");
    const assignRow = h("div", "row");
    const one = button("+1", () => game.assign(i, false), "small");
    const all = button("All", () => game.assign(i, true), "small");
    put(assignRow, one, all);
    put(card, title, effect, power, assignRow);
    root.append(card);
    return { spec, points, mult, target, power, one, all };
  });

  return {
    root,
    update: (s) => {
      const c = s.collapse;
      const empty = log10Of(c.cardinals) < 0;
      for (let i = 0; i < columns.length; i++) {
        const { spec, points, mult, target, power, one, all } = columns[i];
        setHtmlOf(points, c.points[i], fmt);
        setHtmlOf(mult, c.mult[i], multHtml);
        setText(target, spec.aleph && hasAleph(s, spec.aleph) ? spec.boosted : spec.target);
        setHtmlOf(power, c.power[i], powerHtml);
        setOff(one, empty);
        setOff(all, empty);
      }
    },
  };
}
