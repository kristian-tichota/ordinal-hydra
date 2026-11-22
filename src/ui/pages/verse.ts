import { INCREMENTY_UPGRADES, VERSE, VERSE_UPGRADES } from "../../config";
import { hasFunction } from "../../game/rules";
import { autoSpeed, canBuyVerseIncrementy, canBuyVerseUpgrade, hasVerseUpgrade, verseIupCost, verseRate } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, fmt, gainHtml, incrementyCost, speedHtml } from "../format";
import { type View, amountRate, glyphed, grid, faint, line, section, setLevel, setToggle, setUpgrade, tags, toggle, upgrade } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { engineView, orbsView } from "./fractal";

const ENGINE_UPGRADE = 4;
const AUTO_NAMES = ["Power", "Doubler", "Multiplier"];

const multifoldsHtml = (x: OmegaNum): string => `Multifolds ${fmt(x)}`;

/** Creates the Incrementy view: the three upgrades and their autobuyers. */
function incrementyView(game: Game): View {
  const root = h("div");
  const [multifolds] = tags(root, 1);
  const cells = grid(root, 3);
  const ups = INCREMENTY_UPGRADES.slice(0, AUTO_NAMES.length).map((spec, i) => upgrade(cells, spec.text, () => game.buyVerseIncrementy(i)));
  const autos = section(root, "Autobuyers");
  const rows = AUTO_NAMES.map((name, i) => {
    const sw = toggle(() => game.toggleVerseAuto(i));
    const row = faint(line(autos.box, name, sw));
    return { sw, row };
  });

  return {
    root,
    update: (s) => {
      const v = s.verse;
      setHtmlOf(multifolds, v.multifolds, multifoldsHtml);
      for (let i = 0; i < ups.length; i++) {
        setHtmlOf(ups[i].cost, verseIupCost(s, i), incrementyCost);
        setLevel(ups[i], v.iups[i]);
        setOff(ups[i].el, !canBuyVerseIncrementy(s, i));
      }
      let any = false;
      for (let i = 0; i < rows.length; i++) {
        const owned = hasFunction(s, VERSE.autoFunctions[i]);
        any ||= owned;
        setShown(rows[i].row.el, owned);
        if (!owned) continue;
        setHtmlOf(rows[i].row.value, autoSpeed(s, i), speedHtml);
        setToggle(rows[i].sw, v.auto[i]);
      }
      setShown(autos.box, any);
    },
  };
}

/** Creates the Incrementyverse upgrade grid. */
function upgradesView(game: Game): View {
  const root = h("div");
  const cells = grid(root, 2);
  const ups = VERSE_UPGRADES.map((spec) => ({ id: spec.id, u: upgrade(cells, spec.text, () => game.buyVerseUpgrade(spec.id), incrementyCost(new OmegaNum(spec.cost))) }));
  return {
    root,
    update: (s) => {
      for (const { id, u } of ups) setUpgrade(u, canBuyVerseUpgrade(s, id), hasVerseUpgrade(s, id));
    },
  };
}

/** Creates the Incrementyverse tab: Incrementy and its rate, then its sub-tabs. */
export function versePage(game: Game, confirm: Confirm, tabs: Tabs): Page {
  return tabbedPage(
    tabs,
    TAB.verse,
    [
      { name: "Incrementy", view: incrementyView(game) },
      { name: "Upgrades", view: upgradesView(game) },
      { name: "Fractal Engine", view: engineView(game, confirm), visible: (s) => hasVerseUpgrade(s, ENGINE_UPGRADE) },
      { name: "Energy Orbs", view: orbsView(game), visible: (s) => s.verse.shifts >= 1 },
    ],
    (root) => {
      const [total, rate] = amountRate(glyphed(line(root, "Incrementy"), ICON.incrementy));
      return (s) => {
        setHtmlOf(total, s.verse.incrementy, fmt);
        setHtmlOf(rate, verseRate(s), gainHtml);
      };
    },
  );
}
