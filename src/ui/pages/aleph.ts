import Decimal from "break_eternity.js";
import { ALEPH_UPGRADES, COLLAPSE, KEY_ALEPHS } from "../../config";
import { alephAvailable, alephVisible, omegaRoot } from "../../game/collapse";
import { omegaOpen, omegaUnlocked } from "../../game/omega";
import { hasAleph, manifoldEffect, opFactor } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, liveTimesHtml, omegaCost, shortHtml, shortText } from "../format";
import { type View, effectLine, glyphed, grid, line, liveTip, lock, setUpgrade, upgrade } from "../kit";

const LOG_TWO = Math.log10(2);
const OP_UP = 4;
const ROOT_UP = 7;
const CARDINALS_UP = 8;
const CARDINALS_PER_S = COLLAPSE.cardinalsPerMs * 1000;

const cardinalsRateHtml = (most: Decimal): string => `${ICON.cardinals}${shortHtml(most.mul(CARDINALS_PER_S))}/s`;
const otherBoost = (count: number): string => shortText(Math.max(1, Math.sqrt(count)));
const alephMult = (value: number): string => value < 1 ? String(value) : shortText(value);

const EFFECT_HINTS: readonly ((s: State) => string)[] = [
  (s) => `The Manifold multiplier on the Dynamic Factor also applies to Tier 2. With ${s.manifolds - s.sing.m} free Manifolds it is ×${shortText(manifoldEffect(s))}.`,
  (s) => `Each Tier 1 autoclicker gains a factor of max(1, √(other autoclicker count)).\nSuccessor ×${otherBoost(s.limAuto)}. Maximize ×${otherBoost(s.succAuto)}.`,
  () => "The Dark Upgrades tab opens under Markup. Challenge 8 generates the required decrementy.",
  () => "Multiply both tiers by log₁₀(log₁₀(OP + 10¹⁰)).",
  (s) => `Multiply Incrementy gain by the ℵ₂ Power multiplier, currently ×${alephMult(s.collapse.mult[2])}.`,
  (s) => `Multiply the Dynamic Factor cap by the ℵ₁ Power multiplier, currently ×${alephMult(s.collapse.mult[1])}.`,
  (s) => `Multiply the ℵ₁ bonus by (ℵω + 1)^(1/${COLLAPSE.alephOmegaRoot})${omegaOpen(s, 5) ? " before the Omega Challenge 5 reward" : ""}.`,
  (s) => `Gain 3% of the most Cardinals earned in a single Collapse each second. The record is ${shortText(s.collapse.mostOnce)} Cardinals.`,
  (s) => `Keep ⌊Factor Boosts × ${COLLAPSE.keepBoosts}⌋ on Collapse, currently ${shortText(Math.floor(s.boosts * COLLAPSE.keepBoosts))}.`,
  (s) => `Challenge 9 slows time by a factor of 10¹⁵. It has no goal.${omegaUnlocked(s) ? " Entry is blocked during Omega Challenges." : ""}`,
];

/** Returns log10 of the smallest assigned Cardinal count. */
function leastLog(s: State): number {
  const p = s.collapse.points;
  return Math.min(log10Of(p[0]), log10Of(p[1]), log10Of(p[2]));
}

/** Creates the Aleph Upgrades view: ℵω purchases and the Aleph upgrade grid. */
export function alephView(game: Game): View {
  const root = h("div");
  const one = button("+1", () => game.buyOmega(false), "small", "Buy 1 ℵω for 1 of each ℵ");
  const half = button("Half", () => game.buyOmega(true), "small");
  liveTip(half, (s) => {
    const [a, b, c] = s.collapse.points;
    const amount = Decimal.min(Decimal.min(a, b), c).div(2).floor();
    return `Buy ⌊min(ℵ₀, ℵ₁, ℵ₂) / 2⌋ ℵω. This spends ${shortText(amount)} of each ℵ for ${shortText(amount)} ℵω.`;
  });
  const omega = glyphed(line(root, "ℵω", one, half), ICON.alephOmega);
  const cells = grid(root, 3);
  const ups = ALEPH_UPGRADES.map((spec, i) => {
    const u = upgrade(cells, spec.text, () => game.buyAleph(i + 1), () => omegaCost(spec.cost));
    u.cost.classList.add("wrap");
    const unlock = i + 1 === KEY_ALEPHS.dark || i + 1 === KEY_ALEPHS.nine;
    liveTip(u.el, EFFECT_HINTS[i], (s) => alephVisible(s, i + 1) && (!unlock || hasAleph(s, i + 1) || alephAvailable(s, i + 1)));
    if (spec.locked) lock(u);
    return u;
  });
  const opNow = effectLine(ups[OP_UP - 1]);
  const rootNow = effectLine(ups[ROOT_UP - 1]);
  const cardinalsNow = effectLine(ups[CARDINALS_UP - 1]);

  return {
    root,
    update: (s) => {
      const least = leastLog(s);
      setHtmlOf(omega.value, s.collapse.omega, boldHtml);
      setOff(one, least < 0);
      setOff(half, least < LOG_TWO);
      for (let i = 0; i < ups.length; i++) {
        const n = i + 1;
        const shown = alephVisible(s, n);
        setShown(ups[i].el, shown);
        if (shown) setUpgrade(ups[i], alephAvailable(s, n), hasAleph(s, n));
      }
      if (alephVisible(s, OP_UP)) setHtmlOf(opNow, opFactor(s), liveTimesHtml);
      if (alephVisible(s, ROOT_UP)) setHtmlOf(rootNow, omegaRoot(s.collapse.omega), liveTimesHtml);
      if (alephVisible(s, CARDINALS_UP)) setHtmlOf(cardinalsNow, s.collapse.mostOnce, cardinalsRateHtml);
    },
  };
}
