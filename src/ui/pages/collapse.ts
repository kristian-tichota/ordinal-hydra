import type Decimal from "break_eternity.js";
import { VERSE } from "../../config";
import { canCollapse } from "../../game/actions";
import { canDistribute } from "../../game/collapse";
import { hadFunction, inVerse, milestone } from "../../game/rules";
import { functionsUnlocked, singularityUnlocked } from "../../game/singularity";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, duration, fmt } from "../format";
import { hint } from "../keys";
import { faint, glyphed, line } from "../kit";
import { Popover } from "../popover";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { alephView } from "./aleph";
import { cardinalsView } from "./cardinals";
import { functionsView } from "./functions";
import { milestonesView } from "./milestones";
import { portalView } from "./portal";
import { singularityView } from "./singularity";

const DISTRIBUTE = 10;

const outside = (s: State): boolean => !inVerse(s);
const gainHtml = (x: Decimal): string => `+${fmt(x)}`;

export interface CollapsePage extends Page {
  readonly press: { collapse(): void };
}

/** Creates the Collapse tab: Cardinals, Collapse and restart, and its sub-tabs. */
export function collapsePage(game: Game, confirm: Confirm, tabs: Tabs): CollapsePage {
  const restart = confirm.button("Reset, no Cardinals", { name: "Reset without Cardinals", act: () => game.restartCollapse(), enabled: (s) => s.collapse.unlocked });
  const collapse = confirm.button("", { name: "Collapse", act: () => game.collapse(), enabled: canCollapse, cls: "gold", hint: hint("collapse"), resets: "Factor Boosts, most upgrades, Challenge completions, and the run" });
  const milestonesButton = button("Milestones", () => undefined, "small menu");
  const milestones = new Popover(milestonesButton, tabs.panel, milestonesView(), tabs.state);
  const page = tabbedPage(
    tabs,
    TAB.collapse,
    [
      { name: "Aleph Power", view: cardinalsView(game), visible: outside },
      { name: "Aleph Upgrades", view: alephView(game), visible: outside },
      { name: "Singularity", view: singularityView(game, confirm), visible: singularityUnlocked },
      { name: "Functions", view: functionsView(game, confirm), visible: functionsUnlocked },
      { name: "Portal", view: portalView(game, confirm), visible: (s) => hadFunction(s, VERSE.portalFunction) && outside(s) },
    ],
    (root) => {
      const distribute = button("Distribute", () => game.distribute());
      const cardinals = glyphed(line(root, "Cardinals", milestonesButton, distribute), ICON.cardinals);
      const run = faint(line(root, "Collapse", restart.el, collapse.el));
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
        setHtmlOf(run.value, Math.ceil(c.seconds), duration);
        setHtmlOf(collapse.el, c.maxCard, gainHtml);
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
