import { CORE, DARK, DARK_UPGRADES } from "../../config";
import { base, darkManifoldEffect, decrementyRate, double, hasFunction, inChal } from "../../game/rules";
import { canBuyDark, canGetDarkManifolds, darkBase, darkCost, darkHeld, darkManifoldNeed, mostDarkManifolds } from "../../game/singularity";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { DECREMENTY_HINT, ICON, boldHtml, decrementyRateHtml, decrementyText, prose, shortHtml, shortText, times } from "../format";
import { type View, amountRate, glyphed, grid, line, liveTip, setLevel, setToggle, tags, toggle, upgrade } from "../kit";

const powerHtml = (exponent: number): string => `10<sup>${shortHtml(exponent)}</sup>`;
const thresholdHtml = (exponent: number): string => `≥ ${ICON.decrementy}${powerHtml(exponent)}`;
const moreHtml = (exponent: number): string => `&gt; ${ICON.decrementy}${powerHtml(exponent)}`;
const effectText = (x: number): string => `Dynamic Factor cap ${times(x, 3)}`;
const growth = (x: number): string => prose(`Decrementy growth ÷${shortText(x)} below ω^(ω3), ×${shortText(x)} otherwise`);

/** Creates the Dark Upgrades view: decrementy, Dark Upgrades, and Dark Manifolds. */
export function darkView(game: Game): View {
  const root = h("div", "wide-names");
  const decrementy = glyphed(line(root, "Decrementy"), ICON.decrementy);
  liveTip(decrementy.el, (s) => {
    const rate = inChal(s, 8) ? decrementyRate(s, base(s)) * 1000 : 0;
    return `${DECREMENTY_HINT}\nCurrent growth of log₁₀(decrementy) = ${shortText(rate)}/s.`;
  });
  const [amount, rate] = amountRate(decrementy);
  const cells = grid(root, 3);
  const ups = DARK_UPGRADES.map((spec, i) => {
    const u = upgrade(cells, spec.text, () => game.buyDark(i));
    liveTip(u.el, (s) => {
      const n = s.dark.ups[i];
      const effect = i === 0 ? `Tier 1 divides by decrementy raised to ${DARK.potency}^${n} = ${shortText(DARK.potency ** n)}.`
        : i === 1 ? `Factor = ${shortText(double(s))}^${n} = ${shortText(double(s) ** n)}. Divide growth by this factor below ${shortText(CORE.challengeEightCapOp)} pending OP and multiply at or above it.`
        : `Both tiers multiply by ${DARK.tierMult}^${n} = ${shortText(DARK.tierMult ** n)}.`;
      return `${effect}\nThe next level requires 10^(${DARK.costBases[i]}^${n + 1}) decrementy and spends none.`;
    });
    return u;
  });
  const box = h("div", "sec");
  root.append(box);
  const get = button("", () => game.getDarkManifolds(), "gold");
  const manifolds = glyphed(line(box, "Dark Manifolds", get), ICON.darkManifolds);
  const [effect] = tags(box, 1);
  const max = toggle(() => game.toggle("darkMax"), "When on, one click raises Dark Manifolds to the highest available count. When off, each click gains one.");
  line(box, "Gain maximum", max);
  liveTip(effect, (s) => `Cap multiplier = (1 + ${shortText(Math.max(0, darkHeld(s)))} available Dark Manifolds)^${DARK.manifoldPower}${hasFunction(s, 31) ? " × " + DARK.manifoldBoost : ""}.`);
  liveTip(get, (s) => {
    const b = darkBase(s);
    return s.dark.max ? `Raise the count to ⌊log${b === 2 ? "₂" : "₃"}(decrementy)⌋ = ${shortText(mostDarkManifolds(s))}. Keep all decrementy.`
      : `Gain one Dark Manifold above ${b}^${shortText(s.dark.manifolds)} decrementy. Keep all decrementy.`;
  });

  return {
    root,
    update: (s) => {
      setHtmlOf(amount, s.decrementy, decrementyText);
      const eight = inChal(s, 8);
      setHtmlOf(ups[1].el.firstElementChild!, double(s), growth);
      setShown(rate, eight);
      if (eight) setHtmlOf(rate, decrementyRate(s, base(s)) * 1000, decrementyRateHtml);
      for (let i = 0; i < ups.length; i++) {
        setHtmlOf(ups[i].cost, darkCost(s, i), thresholdHtml);
        setLevel(ups[i], s.dark.ups[i]);
        setOff(ups[i].el, !canBuyDark(s, i));
      }
      setHtmlOf(manifolds.value, s.dark.manifolds, boldHtml);
      setHtmlOf(effect, darkManifoldEffect(s), effectText);
      setHtmlOf(get, darkManifoldNeed(s), s.dark.max ? thresholdHtml : moreHtml);
      setOff(get, !canGetDarkManifolds(s));
      setToggle(max, s.dark.max);
    },
  };
}
