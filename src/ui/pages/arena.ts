import { PERKS } from "../../config";
import { PERK_IDS, earnedPerk, laurelsEarned } from "../../game/arena";
import type { Game } from "../contract";
import { bindHtml, h, put, setShown } from "../dom";
import { prose } from "../format";
import { type View, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { duelsView } from "./duels";
import { rulesView } from "./rules";

function perksView(game: Game): View {
  const root = h("div", "arena-perks");
  const rows = PERK_IDS.map((id) => {
    const sw = toggle(() => game.togglePerk(id));
    const head = put(h("div", "stack-head"), h("span", "name", PERKS[id].name));
    const note = h("div", "note");
    bindHtml(note, () => prose(PERKS[id].text));
    const el = put(h("div", "row stack"), put(h("div", "grow"), head, note), sw);
    root.append(el);
    return { id, el, sw };
  });

  return {
    root,
    update: (s) => {
      for (const { id, el, sw } of rows) {
        const earned = earnedPerk(s, id);
        setShown(el, earned);
        if (earned) setToggle(sw, s.settings.perks[id]);
      }
    },
  };
}

/** Creates the Arena tab: Duels with the Arena point balance, Perks, and Rules. */
export function arenaPage(game: Game, tabs: Tabs): Page {
  const rules = rulesView(game);
  const page = tabbedPage(tabs, TAB.arena, [
    { name: "Duels", view: duelsView(game) },
    { name: "Perks", view: perksView(game), visible: (s) => PERK_IDS.some((id) => earnedPerk(s, id)) },
    { name: "Rules", view: rules, news: rules.count, greet: (s) => laurelsEarned(s) === 0 },
  ]);
  page.root.classList.add("arena-page");
  return page;
}
