import { CORE, DARK, DARK_UPGRADES } from "../../config";
import { base, darkManifoldEffect, decrementyRate, double, hasFunction, inChal } from "../../game/rules";
import { canBuyDark, canGetDarkManifolds, darkBase, darkCost, darkHeld, darkManifoldNeed, mostDarkManifolds } from "../../game/singularity";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, decrementyRateHtml, decrementyText, prose, shortHtml, shortText, times } from "../format";
import { decrementyHint } from "../status";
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
  liveTip(decrementy.el, decrementyHint);
  const [amount, rate] = amountRate(decrementy);
  const cells = grid(root, 3);
  const ups = DARK_UPGRADES.map((spec, i) => {
    const u = upgrade(cells, spec.text, () => game.buyDark(i));
    liveTip(u.el, (s) => {
      const n = s.dark.ups[i];
      const effect = i === 0 ? `For $D$ decrementy, the Tier 1 divisor is $D^p$. The exponent is $p=${DARK.potency}^{${n}}=$ ${shortText(DARK.potency ** n)}.`
        : i === 1 ? `The combined factor is $${shortText(double(s))}^{${n}}=$ ${shortText(double(s) ** n)}. At ${shortText(CORE.challengeEightCapOp)} pending OP, growth switches from division to multiplication.`
        : `All levels together multiply both speeds by $${DARK.tierMult}^{${n}}=$ ${shortText(DARK.tierMult ** n)}.`;
      return `${effect}\nLevel $n$ requires $10^{${DARK.costBases[i]}^n}$ decrementy. Purchases preserve it.`;
    });
    return u;
  });
  const box = h("div", "sec");
  root.append(box);
  const get = button("", () => game.getDarkManifolds(), "gold");
  const manifolds = glyphed(line(box, "Dark Manifolds", get), ICON.darkManifolds);
  const [effect] = tags(box, 1);
  const max = toggle(() => game.toggle("darkMax"));
  liveTip(max, (s) => `With $n$ Dark Manifolds, bulk purchases start at $${darkBase(s)}^{n+1}$ decrementy. A single purchase needs any amount above $${darkBase(s)}^n$.`);
  line(box, "Gain maximum", max);
  liveTip(effect, (s) => `For $n$ available Dark Manifolds, the multiplier is $(1+n)^{${DARK.manifoldPower}}${hasFunction(s, 31) ? ` \\times ${DARK.manifoldBoost}` : ""}$. ${shortText(Math.max(0, darkHeld(s)))} are available.`);
  liveTip(get, (s) => {
    const b = darkBase(s);
    return s.dark.max ? `For $D$ decrementy, the target is $\\lfloor\\log_{${b}} D\\rfloor$. This adds ${shortText(Math.max(0, mostDarkManifolds(s) - s.dark.manifolds))} Dark Manifolds without spending decrementy.`
      : `With $n$ Dark Manifolds, the next requires more than $${b}^n$ decrementy. The purchase preserves decrementy.`;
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
