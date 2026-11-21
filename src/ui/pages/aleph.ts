import { ALEPH_UPGRADES } from "../../config";
import { alephAvailable, alephVisible } from "../../game/collapse";
import { hasAleph } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, setClass, setHtmlOf, setOff, setShown } from "../dom";
import { amountHtml, omegaHtml, prose } from "../format";
import { type View, line } from "../kit";

const LOG_TWO = Math.log10(2);

/** Returns log10 of the smallest assigned Cardinal count. */
function leastLog(s: State): number {
  const p = s.collapse.points;
  return Math.min(log10Of(p[0]), log10Of(p[1]), log10Of(p[2]));
}

/** Creates the Aleph Upgrades view: ℵω purchases and the Aleph upgrade grid. */
export function alephView(game: Game): View {
  const root = h("div");
  const one = button("+1", () => game.buyOmega(false));
  const half = button("Half", () => game.buyOmega(true));
  const omega = line(root, "ℵω", one, half);
  const grid = h("div", "grid3");
  const cells = ALEPH_UPGRADES.map((spec, i) => {
    const b = button("", () => game.buyAleph(i + 1), "up");
    b.innerHTML = `${prose(spec.text)}<b>${spec.locked ? "—" : omegaHtml(spec.cost)}</b>`;
    if (spec.locked) b.classList.add("locked");
    grid.append(b);
    return b;
  });
  root.append(grid);

  return {
    root,
    update: (s) => {
      const least = leastLog(s);
      setHtmlOf(omega.value, s.collapse.omega, amountHtml);
      setOff(one, least < 0);
      setOff(half, least < LOG_TWO);
      for (let i = 0; i < cells.length; i++) {
        const n = i + 1;
        setShown(cells[i], alephVisible(s, n));
        setClass(cells[i], "bought", hasAleph(s, n));
        setOff(cells[i], !alephAvailable(s, n));
      }
    },
  };
}
