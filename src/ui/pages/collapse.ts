import type Decimal from "break_eternity.js";
import { canCollapse } from "../../game/actions";
import { canDistribute } from "../../game/collapse";
import { milestone } from "../../game/rules";
import { functionsUnlocked, singularityUnlocked } from "../../game/singularity";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { amountHtml, duration, fmt } from "../format";
import { line } from "../kit";
import { Subtabs } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { alephView } from "./aleph";
import { autoprestigersView } from "./autoprestigers";
import { cardinalsView } from "./cardinals";
import { functionsView } from "./functions";
import { milestonesView } from "./milestones";
import { singularityView } from "./singularity";

const TIER_3 = 12;
const DISTRIBUTE = 10;

const gainHtml = (x: Decimal): string => `+${fmt(x)}`;
const timeHtml = (sec: number): string => `<span class="faint">${duration(sec)}</span>`;

export interface CollapsePage extends Page {
  readonly press: { collapse(): void };
}

/** Creates the Collapse tab: Cardinals, Collapse and restart, and its sub-tabs. */
export function collapsePage(game: Game, confirm: Confirm, tabs: Tabs): CollapsePage {
  const root = h("section", "page");
  const distribute = button("Distribute", () => game.distribute());
  const cardinals = line(root, "Cardinals", distribute);
  const restart = confirm.button("Restart", "", "Restart", () => game.restartCollapse(), (s) => s.collapse.unlocked);
  const collapse = confirm.button("", "gold", "Collapse", () => game.collapse(), canCollapse, "C");
  const run = line(root, "Collapse", restart.el, collapse.el);
  const subtabs = new Subtabs(
    root,
    [
      { name: "Power", view: cardinalsView(game) },
      { name: "Upgrades", view: alephView(game) },
      { name: "Milestones", view: milestonesView() },
      { name: "Auto", view: autoprestigersView(game), visible: (s) => milestone(s, TIER_3) },
      { name: "Singularity", view: singularityView(game, confirm), visible: singularityUnlocked },
      { name: "Functions", view: functionsView(game, confirm), visible: functionsUnlocked },
    ],
    () => game.s,
    tabs,
    TAB.collapse,
  );

  return {
    root,
    press: { collapse: collapse.press },
    watch: (s) => subtabs.watch(s),
    update: (s) => {
      const c = s.collapse;
      setHtmlOf(cardinals.value, c.cardinals, amountHtml);
      setShown(distribute, milestone(s, DISTRIBUTE));
      setOff(distribute, !canDistribute(s));
      setHtmlOf(run.value, c.seconds, timeHtml);
      setHtmlOf(collapse.el, c.maxCard, gainHtml);
      subtabs.update(s);
    },
  };
}
