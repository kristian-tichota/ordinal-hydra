import { INCREMENTY_UPGRADES, VERSE, VERSE_UPGRADES } from "../../config";
import { hasFunction } from "../../game/rules";
import { autoSpeed, canBuyVerseIncrementy, canBuyVerseUpgrade, hasVerseUpgrade, verseIupCost, verseRate } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, amountHtml, fmt, prose, shortHtml } from "../format";
import { type View, line, section, setToggle, tags } from "../kit";
import { Subtabs } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { engineView, orbsView } from "./fractal";

const ENGINE_UPGRADE = 4;
const AUTO_NAMES = ["Power", "Doubler", "Multiplier"];

const costHtml = (x: OmegaNum): string => ICON.incrementy + shortHtml(x);
const rateHtml = (x: OmegaNum): string => `<span class="faint"> · +${fmt(x)}/s</span>`;
const speedHtml = (x: OmegaNum): string => `<span class="faint">${fmt(x)}/s</span>`;
const multifoldsText = (x: OmegaNum): string => `Multifolds ${fmt(x)}`;

/** Creates the Incrementy view: the three upgrades and their autobuyers. */
function incrementyView(game: Game): View {
  const root = h("div");
  const [multifolds] = tags(root, 1).items;
  const grid = h("div", "grid3");
  const cells = INCREMENTY_UPGRADES.slice(0, AUTO_NAMES.length).map((spec, i) => {
    const b = button("", () => game.buyVerseIncrementy(i), "up");
    const text = h("span");
    text.innerHTML = prose(spec.text);
    const cost = h("b");
    const level = h("span", "lv");
    put(b, text, cost, level);
    grid.append(b);
    return { b, cost, level };
  });
  root.append(grid);
  const autos = section(root, "Autobuyers");
  const rows = AUTO_NAMES.map((name, i) => {
    const toggle = button("", () => game.toggleVerseAuto(i), "toggle");
    return { toggle, row: line(autos.box, name, toggle) };
  });

  return {
    root,
    update: (s) => {
      const v = s.verse;
      setHtmlOf(multifolds, v.multifolds, multifoldsText);
      for (let i = 0; i < cells.length; i++) {
        const { b, cost, level } = cells[i];
        setHtmlOf(cost, verseIupCost(s, i), costHtml);
        setHtmlOf(level, v.iups[i], fmt);
        setOff(b, !canBuyVerseIncrementy(s, i));
      }
      let any = false;
      for (let i = 0; i < rows.length; i++) {
        const owned = hasFunction(s, VERSE.autoFunctions[i]);
        any ||= owned;
        setShown(rows[i].row.el, owned);
        if (!owned) continue;
        setHtmlOf(rows[i].row.value, autoSpeed(s, i), speedHtml);
        setToggle(rows[i].toggle, v.auto[i]);
      }
      setShown(autos.box, any);
    },
  };
}

/** Creates the Incrementyverse upgrade grid. */
function upgradesView(game: Game): View {
  const root = h("div");
  const grid = h("div", "grid2");
  const cells = VERSE_UPGRADES.map((spec) => {
    const b = button("", () => game.buyVerseUpgrade(spec.id), "up");
    b.innerHTML = `${prose(spec.text)}<b>${costHtml(new OmegaNum(spec.cost))}</b>`;
    grid.append(b);
    return { id: spec.id, b };
  });
  root.append(grid);
  return {
    root,
    update: (s) => {
      for (const { id, b } of cells) {
        setClass(b, "bought", hasVerseUpgrade(s, id));
        setOff(b, !canBuyVerseUpgrade(s, id));
      }
    },
  };
}

/** Creates the Incrementyverse tab: Incrementy and its rate, then its sub-tabs. */
export function versePage(game: Game, confirm: Confirm, tabs: Tabs): Page {
  const root = h("section", "page");
  const amount = line(root, "Incrementy");
  const total = h("span");
  const rate = h("span");
  put(amount.value, total, rate);
  const subtabs = new Subtabs(
    root,
    [
      { name: "Incrementy", view: incrementyView(game) },
      { name: "Upgrades", view: upgradesView(game) },
      { name: "Fractal Engine", view: engineView(game, confirm), visible: (s) => hasVerseUpgrade(s, ENGINE_UPGRADE) },
      { name: "Energy Orbs", view: orbsView(game), visible: (s) => s.verse.shifts >= 1 },
    ],
    () => game.s,
    tabs,
    TAB.verse,
  );

  return {
    root,
    watch: (s) => subtabs.watch(s),
    update: (s) => {
      setHtmlOf(total, s.verse.incrementy, amountHtml);
      setHtmlOf(rate, verseRate(s), rateHtml);
      subtabs.update(s);
    },
  };
}
