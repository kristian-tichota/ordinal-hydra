import { DARK_UPGRADES } from "../../config";
import { darkManifoldEffect } from "../../game/rules";
import { canBuyDark, canGetDarkManifolds, darkCost, darkManifoldNeed } from "../../game/singularity";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { amountHtml, powerHtml, prose } from "../format";
import { type View, line, setToggle, tags } from "../kit";

const decrementyHtml = (exponent: number): string => `<b>${powerHtml(exponent)}</b>`;
const thresholdHtml = (exponent: number): string => `≥ ${powerHtml(exponent)}`;
const needHtml = (exponent: number): string => `&gt; ${powerHtml(exponent)}`;
const effectText = (x: number): string => `Dynamic Factor cap ×${x.toFixed(3)}`;

/** Creates the Dark Upgrades view: decrementy, Dark Upgrades, and Dark Manifolds. */
export function darkView(game: Game): View {
  const root = h("div");
  const decrementy = line(root, "Decrementy");
  const grid = h("div", "grid3");
  const cells = DARK_UPGRADES.map((spec, i) => {
    const b = button("", () => game.buyDark(i), "up");
    const text = h("span");
    text.innerHTML = prose(spec.text);
    const cost = h("b");
    const level = h("span", "lv");
    put(b, text, cost, level);
    grid.append(b);
    return { b, cost, level };
  });
  root.append(grid);
  const box = h("div", "sec");
  const get = button("", () => game.getDarkManifolds(), "gold");
  const manifolds = line(box, "Dark Manifolds", get);
  const [effect] = tags(box, 1).items;
  const max = button("", () => game.toggleDarkMax(), "toggle");
  line(box, "Max Mode", max);
  root.append(box);

  return {
    root,
    update: (s) => {
      setHtmlOf(decrementy.value, s.decrementy, decrementyHtml);
      for (let i = 0; i < cells.length; i++) {
        const { b, cost, level } = cells[i];
        const bought = s.dark.ups[i];
        setHtmlOf(cost, darkCost(s, i), thresholdHtml);
        setShown(level, bought > 0);
        setTextOf(level, bought, String);
        setOff(b, !canBuyDark(s, i));
      }
      setHtmlOf(manifolds.value, s.dark.manifolds, amountHtml);
      setTextOf(effect, darkManifoldEffect(s), effectText);
      setHtmlOf(get, darkManifoldNeed(s), needHtml);
      setOff(get, !canGetDarkManifolds(s));
      setToggle(max, s.dark.max);
    },
  };
}
