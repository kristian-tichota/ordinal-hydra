import type Decimal from "break_eternity.js";
import { COLLAPSE, VERSE } from "../../config";
import { canCollapse, canRestartCollapse } from "../../game/actions";
import { canDistribute } from "../../game/collapse";
import { cardExponent, cardinalGain, hadFunction, inVerse, milestone, nextCardinalBoosts, treeCardinalMult } from "../../game/rules";
import { functionsUnlocked, singularityUnlocked } from "../../game/singularity";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, duration, fmt, shortHtml, shortText } from "../format";
import { hint } from "../keys";
import { faint, glyphed, line, liveTip } from "../kit";
import { Popover } from "../popover";
import { refundUnlocked } from "../status";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { alephView } from "./aleph";
import { cardinalsView } from "./cardinals";
import { functionsLock, functionsView } from "./functions";
import { milestonesView } from "./milestones";
import { portalView } from "./portal";
import { singularityView } from "./singularity";

const DISTRIBUTE = 10;
const LONG = Math.pow(10, COLLAPSE.cardTimeLog).toLocaleString("en-US");
const TIME_HINT = `$p = 0.5 + 0.8(${COLLAPSE.cardTimeLog} - \\log_{10}t)^{1.5}$. The timer $t$ counts seconds, with a minimum of ${COLLAPSE.cardTimeMin.toLocaleString("en-US")} and a maximum of ${LONG}.`;

const outside = (s: State): boolean => !inVerse(s);
const gainHtml = (x: Decimal): string => `+${fmt(x)}`;
const nextHtml = (n: number): string => ` · next Cardinal in ${shortHtml(n)} Factor Boost${n === 1 ? "" : "s"}`;

export interface CollapsePage extends Page {
  readonly press: { collapse(): void };
}

/** Creates the Collapse tab: Cardinals, Collapse and restart, and its sub-tabs. */
export function collapsePage(game: Game, confirm: Confirm, tabs: Tabs): CollapsePage {
  const restart = confirm.button("Reset, no Cardinals", { name: "Reset without Cardinals", act: () => game.restartCollapse(), enabled: canRestartCollapse });
  liveTip(restart.el, (s) => `The timer starts over. This reset grants no Sluggish Milestones${refundUnlocked(s) ? " or Refund Points" : ""}.`);
  const collapse = confirm.button("", { name: "Collapse", act: () => game.collapse(), enabled: canCollapse, cls: "gold", hint: hint("collapse"), resets: "Factor Boosts, most upgrades, Challenge completions, and the run" });
  const milestonesButton = button("Milestones", () => undefined, "small menu");
  const milestones = new Popover(milestonesButton, tabs.panel, milestonesView(), tabs.state);
  const page = tabbedPage(
    tabs,
    TAB.collapse,
    [
      { name: "Aleph Power", view: cardinalsView(game), visible: outside },
      { name: "Aleph Upgrades", view: alephView(game), visible: outside },
      { name: "Singularity", view: singularityView(game), visible: singularityUnlocked },
      { name: "Functions", view: functionsView(game, confirm), visible: (s) => singularityUnlocked(s) || functionsUnlocked(s), locked: functionsLock },
      { name: "Portal", view: portalView(game, confirm), visible: (s) => hadFunction(s, VERSE.portalFunction) && outside(s) },
    ],
    (root) => {
      const distribute = button("Distribute", () => game.distribute());
      liveTip(distribute, (s) => {
        const share = s.collapse.cardinals.div(3).floor();
        return `Each ℵ receives ${shortText(share)} Cardinal${share.eq(1) ? "" : "s"}. Any remainder stays unassigned.`;
      });
      const cardinals = glyphed(line(root, "Cardinals", milestonesButton, distribute), ICON.cardinals);
      const run = faint(line(root, "Collapse", restart.el, collapse.el));
      run.el.classList.add("collapse-run");
      liveTip(run.value, (s) => {
        const tree = treeCardinalMult(s);
        const bonus = tree === 1 ? "" : ` The tree multiplies the result by ${shortText(tree)} before rounding.`;
        const now = cardinalGain(s);
        const gain = s.collapse.peak && s.collapse.maxCard.gt(now) ? ` At this exponent, the gain has fallen to ${shortText(now)}.` : "";
        return `Collapse awards the highest Cardinal gain reached this run. For $B$ Factor Boosts, gain is $\\max(1, B - ${COLLAPSE.cardOffset})^p$, rounded down.${bonus}\n${TIME_HINT}\nThe current exponent is $p = ${cardExponent(s.collapse.seconds).toFixed(4)}$.${gain}`;
      });
      const time = run.value.appendChild(h("span"));
      const next = run.value.appendChild(h("span"));
      const need = h("span", "", `Reach the BHO or ${COLLAPSE.bhoBoosts} Factor Boosts`);
      const gain = h("span");
      put(collapse.el, need, gain);
      const menus = root.appendChild(h("div", "row menus"));
      return (s) => {
        milestones.update(s);
        const c = s.collapse;
        const live = outside(s);
        setShown(cardinals.el, live);
        setShown(run.el, live);
        setShown(menus, !live);
        const home = live ? cardinals.el : menus;
        if (milestonesButton.parentElement !== home) home.insertBefore(milestonesButton, live ? distribute : null);
        if (!live) return;
        setHtmlOf(cardinals.value, c.cardinals, boldHtml);
        setShown(distribute, milestone(s, DISTRIBUTE));
        setOff(distribute, !canDistribute(s));
        setHtmlOf(time, Math.ceil(c.seconds), duration);
        setShown(restart.el, !c.peak);
        setShown(next, c.peak);
        setShown(need, !c.peak);
        setShown(gain, c.peak);
        if (c.peak) {
          setHtmlOf(next, nextCardinalBoosts(s), nextHtml);
          setHtmlOf(gain, c.maxCard, gainHtml);
        }
        restart.update(s);
        collapse.update(s);
      };
    },
  );
  return {
    ...page,
    shown: (open) => {
      if (!open) milestones.close();
    },
    press: { collapse: collapse.press },
  };
}
