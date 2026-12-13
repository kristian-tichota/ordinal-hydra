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
const EFFECT_HINTS: readonly ((s: State) => string)[] = [
  (s) => `Free Manifolds give ×${shortText(manifoldEffect(s))}. Flat Tier 2 speed bonuses apply afterward.`,
  (s) => `The current autoclicker counts give Successor ×${otherBoost(s.limAuto)} and Maximize ×${otherBoost(s.succAuto)}. Neither multiplier falls below 1.`,
  () => "Challenge 8 produces decrementy. The upgrades appear under Markup and require no spending.",
  () => "The bonus depends on unspent OP. It reaches ×2 at about $10^{100}$ OP.",
  (s) => `The current multiplier is ×${shortText(s.collapse.mult[2])}. It applies after the Incrementy Doublers.`,
  (s) => `The current multiplier is ×${shortText(s.collapse.mult[1])}. It applies before any squaring of the cap.`,
  (s) => `Spending ℵω reduces this bonus.${omegaOpen(s, 5) ? " The Omega Challenge 5 exponent applies afterward." : ""}`,
  (s) => `The record for one Collapse is ${shortText(s.collapse.mostOnce)}. Passive gains accumulate until they reach a whole Cardinal.`,
  (s) => `The retained count rounds down to ${shortText(Math.floor(s.boosts * COLLAPSE.keepBoosts))}.${omegaUnlocked(s) ? " Entering or leaving an Omega Challenge removes all Factor Boosts." : ""}`,
  (s) => `Challenge 9 slows time by a factor of $10^{15}$. It has no OP goal and requires a manual exit.${omegaUnlocked(s) ? " Entry is blocked during Omega Challenges." : ""}`,
];

/** Returns log10 of the smallest assigned Cardinal count. */
function leastLog(s: State): number {
  const p = s.collapse.points;
  return Math.min(log10Of(p[0]), log10Of(p[1]), log10Of(p[2]));
}

/** Creates the Aleph Upgrades view: ℵω purchases and the Aleph upgrade grid. */
export function alephView(game: Game): View {
  const root = h("div");
  const one = button("+1", () => game.buyOmega(false), "small", "This spends one assigned Cardinal from each ℵ. Accumulated Power stays intact.");
  const half = button("Half", () => game.buyOmega(true), "small");
  liveTip(half, (s) => {
    const [a, b, c] = s.collapse.points;
    const amount = Decimal.min(Decimal.min(a, b), c).div(2).floor();
    return `This spends $\\lfloor\\min(\\aleph_0,\\aleph_1,\\aleph_2)/2\\rfloor$ of each ℵ and yields ${shortText(amount)} ℵω.`;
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
