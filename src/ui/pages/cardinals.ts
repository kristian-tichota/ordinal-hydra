import Decimal from "break_eternity.js";
import { COLLAPSE, OMEGA, SINGULARITY } from "../../config";
import { alephPowerLog, canAssign, omegaRoot, unspentAlephMult } from "../../game/collapse";
import { omegaOpen } from "../../game/omega";
import { hasAleph, hasFunction, omegaReward } from "../../game/rules";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setText, setTitle } from "../dom";
import { fmt, gainHtml, liveTimesHtml, shortHtml, shortText } from "../format";
import { type View, line, liveTip } from "../kit";

const ALEPHS = [
  { name: "ℵ₀", target: "Tier 1", aleph: 0, boosted: "" },
  { name: "ℵ₁", target: "Tier 2", aleph: 6, boosted: "Tier 2 · Dynamic Factor cap" },
  { name: "ℵ₂", target: "OP", aleph: 5, boosted: "OP · Incrementy" },
];

const POWER_HINT = `For A ≥ 1 assigned Cardinals, Power per second = A^max(2, √log₁₀ A). Passive gain adds 1 every 3 seconds up to ${COLLAPSE.passivePowerCap.toLocaleString("en-US")} Power.`;
const FIRST_HINT = "The first Cardinal goes to ℵ₁";
const LONG_RATE = 300;

const powerHtml = (x: Decimal): string => `Power ${shortHtml(x)}`;
const multHtml = (x: number): string => (x === OMEGA.alephStuck ? `×${x}` : liveTimesHtml(x));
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
    count.title = power.title = rate.title = POWER_HINT;
    const mult = h("b");
    const target = h("span");
    const effect = put(h("div", "note"), mult, target);
    liveTip(effect, (s) => {
      if (s.omega.active === 5) return `Omega Challenge 5 fixes all ℵ multipliers at ×${OMEGA.alephStuck}.`;
      let bonus = "";
      if (i === 1 && hasAleph(s, 7)) bonus += ` × ${shortText(omegaRoot(s.collapse.omega))}`;
      if (i === 2 && hasFunction(s, 71)) bonus += ` × ${shortText(unspentAlephMult(s))}`;
      if (hasFunction(s, 52)) bonus += ` × ${SINGULARITY.alephBoost}`;
      const formula = `log₁₀(Power + 10)${bonus}`;
      if (!omegaOpen(s, 5)) return `${spec.name} multiplier = ${formula}.`;
      return `${spec.name} multiplier = (${formula})^${omegaReward(s, 5).toFixed(6)}.\nThe exponent comes from Omega Challenge 5.`;
    });
    row.value.append(put(h("div"), count, power, rate), effect);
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
        setHtmlOf(mult, col.mult[i], multHtml);
        setText(target, spec.aleph && hasAleph(s, spec.aleph) ? spec.boosted : spec.target);
        setHtmlOf(power, col.power[i], powerHtml);
        setHtmlOf(rate, p >= 0 ? alephPowerLog(p) : -Infinity, rateHtml);
        const blocked = !col.assigned && i !== 1;
        const off = !canAssign(s, i);
        setOff(one, off);
        setOff(all, off);
        setTitle(one, blocked ? FIRST_HINT : "Assign one Cardinal to this ℵ.");
        setTitle(all, blocked ? FIRST_HINT : "Assign all whole unassigned Cardinals to this ℵ.");
      }
    },
  };
}
