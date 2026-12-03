import { DARK_UPGRADES } from "../../config";
import { darkManifoldEffect } from "../../game/rules";
import { canBuyDark, canGetDarkManifolds, darkCost, darkManifoldNeed } from "../../game/singularity";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff } from "../dom";
import { ICON, boldHtml, fmt, powerHtml, times } from "../format";
import { type View, glyphed, grid, line, setLevel, setToggle, tags, toggle, upgrade } from "../kit";

const EXACT_EXPONENT = 6;
const decrementyHtml = (exponent: number): string => `<b>${exponent < EXACT_EXPONENT ? fmt(10 ** exponent) : powerHtml(exponent)}</b>`;
const thresholdHtml = (exponent: number): string => `≥ ${ICON.decrementy}${powerHtml(exponent)}`;
const needHtml = (exponent: number): string => `&gt; ${ICON.decrementy}${powerHtml(exponent)}`;
const effectText = (x: number): string => `Dynamic Factor cap ${times(x, 3)}`;

/** Creates the Dark Upgrades view: decrementy, Dark Upgrades, and Dark Manifolds. */
export function darkView(game: Game): View {
  const root = h("div", "wide-names");
  const decrementy = glyphed(line(root, "Decrementy"), ICON.decrementy);
  const cells = grid(root, 3);
  const ups = DARK_UPGRADES.map((spec, i) => upgrade(cells, spec.text, () => game.buyDark(i)));
  const box = h("div", "sec");
  root.append(box);
  const get = button("", () => game.getDarkManifolds(), "gold");
  const manifolds = glyphed(line(box, "Dark Manifolds", get), ICON.darkManifolds);
  const [effect] = tags(box, 1);
  const max = toggle(() => game.toggle("darkMax"));
  line(box, "Max Mode", max);

  return {
    root,
    update: (s) => {
      setHtmlOf(decrementy.value, s.decrementy, decrementyHtml);
      for (let i = 0; i < ups.length; i++) {
        setHtmlOf(ups[i].cost, darkCost(s, i), thresholdHtml);
        setLevel(ups[i], s.dark.ups[i]);
        setOff(ups[i].el, !canBuyDark(s, i));
      }
      setHtmlOf(manifolds.value, s.dark.manifolds, boldHtml);
      setHtmlOf(effect, darkManifoldEffect(s), effectText);
      setHtmlOf(get, darkManifoldNeed(s), needHtml);
      setOff(get, !canGetDarkManifolds(s));
      setToggle(max, s.dark.max);
    },
  };
}
