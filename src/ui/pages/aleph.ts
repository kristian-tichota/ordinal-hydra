import { ALEPH_UPGRADES } from "../../config";
import { alephAvailable, alephVisible, omegaRoot } from "../../game/collapse";
import { hasAleph, opFactor } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, liveTimesHtml, omegaCost } from "../format";
import { type View, effectLine, glyphed, grid, line, lock, setUpgrade, upgrade } from "../kit";

const LOG_TWO = Math.log10(2);
const OP_UP = 4;
const ROOT_UP = 7;

/** Returns log10 of the smallest assigned Cardinal count. */
function leastLog(s: State): number {
  const p = s.collapse.points;
  return Math.min(log10Of(p[0]), log10Of(p[1]), log10Of(p[2]));
}

/** Creates the Aleph Upgrades view: ℵω purchases and the Aleph upgrade grid. */
export function alephView(game: Game): View {
  const root = h("div");
  const one = button("+1", () => game.buyOmega(false), "small");
  const half = button("Half", () => game.buyOmega(true), "small");
  const omega = glyphed(line(root, "ℵω", one, half), ICON.alephOmega);
  const cells = grid(root, 3);
  const ups = ALEPH_UPGRADES.map((spec, i) => {
    const u = upgrade(cells, spec.text, () => game.buyAleph(i + 1), () => omegaCost(spec.cost));
    if (spec.locked) lock(u);
    return u;
  });
  const opNow = effectLine(ups[OP_UP - 1]);
  const rootNow = effectLine(ups[ROOT_UP - 1]);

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
    },
  };
}
