import { UPGRADES, type UpgradeSpec } from "../../config";
import { canBoost, upgradeAvailable } from "../../game/actions";
import { boostBulk, boostCost, boosters, has, spentBoosters, tier2Speed } from "../../game/rules";
import type { State } from "../../game/state";
import { psiHtml } from "../../math/psi";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, fmt, prose } from "../format";
import { line, section, setToggle } from "../kit";
import { incrementyReady } from "../status";
import { type Page, TAB, type Tabs } from "../tabs";
import { incrementyView } from "./incrementy";

const INCREMENTY_UPGRADE = 8;

const refundHtml = (spent: number): string => `Refund · ${spent}`;
const boostsHtml = (n: number): string => `Factor Boost <span class="faint">${n}</span>`;
const costHtml = (cost: number): string => `<span class="label strong">${psiHtml(cost)}</span>`;
const gainHtml = (n: number): string => `+${n}`;
const rateHtml = (x: number): string => `<span class="faint">${fmt(x)}/s</span>`;

const triangle = (n: number): number => (n * (n + 1)) / 2;

function upgradeHtml(spec: UpgradeSpec): string {
  const need = spec.completions ? ` · ${ICON.pip}${spec.completions}` : "";
  const cost = spec.locked ? "—" : spec.free ? `≥ ${spec.cost}${need}` : `${ICON.booster}${spec.cost}`;
  return `${prose(spec.text)}<b>${cost}</b>`;
}

export interface BoostersPage extends Page {
  readonly press: { boost(): void; refund(): void };
}

/** Creates the Boosters tab: Factor Boost, Refund, upgrades, Tier 2, and Incrementy. */
export function boostersPage(game: Game, confirm: Confirm, tabs: Tabs): BoostersPage {
  const root = h("section", "page");
  const boost = confirm.button("", "gold", "Factor Boost", () => game.boost(), canBoost, "B");
  const refund = confirm.button("", "", "Refund", () => game.refund(), (s) => spentBoosters(s) > 0, "R");
  const count = line(root, "Boosters", refund.el);
  const boostRow = line(root, "Factor Boost", boost.el);
  const nav = h("nav", "subtabs");
  const upgradesTab = button("Upgrades", () => openSub(false));
  const incrementyTab = button("Incrementy", () => openSub(true));
  const upgrades = h("div");
  const incrementy = incrementyView(game);
  put(nav, upgradesTab, incrementyTab);
  put(root, nav, upgrades, incrementy.root);

  const grid = h("div", "grid4");
  const cells = UPGRADES.map((spec, i) => {
    const b = button("", () => game.upgrade(i + 1), "up");
    b.innerHTML = upgradeHtml(spec);
    if (spec.locked) b.classList.add("locked");
    grid.append(b);
    return b;
  });
  upgrades.append(grid);
  const tier2 = section(upgrades, "Tier 2");
  const autoSpecs = [
    { key: "autoMax", name: "Max All", upgrade: 2 },
    { key: "autoMarkup", name: "Markup", upgrade: 3 },
  ] as const;
  const autos = autoSpecs.map(({ key, name, upgrade }) => {
    const toggle = button("", () => (game.s[key] = !game.s[key]), "toggle");
    return { key, upgrade, toggle, row: line(tier2.box, name, toggle) };
  });

  let incrementyOpen = false;
  const showSub = (inc: boolean): void => {
    incrementyOpen = inc;
    setShown(upgrades, !inc);
    setShown(incrementy.root, inc);
    setClass(upgradesTab, "on", !inc);
    setClass(incrementyTab, "on", inc);
    if (inc) setClass(incrementyTab, "new", false);
  };
  const openSub = (inc: boolean): void => {
    if (inc) incrementy.update(game.s);
    else updateUpgrades(game.s);
    showSub(inc);
  };
  showSub(false);

  const updateHeader = (s: State): void => {
    const bulk = boostBulk(s);
    setHtmlOf(count.value, boosters(s), boldHtml);
    setHtmlOf(refund.el, spentBoosters(s), refundHtml);
    setHtmlOf(boostRow.label, s.boosts, boostsHtml);
    setHtmlOf(boostRow.value, boostCost(s), costHtml);
    setHtmlOf(boost.el, bulk > 0 ? triangle(s.boosts + bulk) - triangle(s.boosts) : s.boosts + 1, gainHtml);
    setClass(boost.el, "spill", canBoost(s) && incrementyReady(s));
  };

  const updateUpgrades = (s: State): void => {
    for (let i = 0; i < cells.length; i++) {
      const owned = has(s, i + 1);
      setClass(cells[i], "bought", owned);
      setOff(cells[i], owned || !upgradeAvailable(s, i + 1));
    }
    const speed = tier2Speed(s);
    let any = false;
    for (const { key, upgrade, toggle, row } of autos) {
      const owned = has(s, upgrade);
      any ||= owned;
      setShown(row.el, owned);
      setHtmlOf(row.value, speed, rateHtml);
      setToggle(toggle, s[key]);
    }
    setShown(tier2.box, any);
  };

  return {
    root,
    press: { boost: boost.press, refund: refund.press },
    watch: (s) => {
      const unlocked = has(s, INCREMENTY_UPGRADE);
      if (unlocked && nav.hidden && tabs.primed) {
        setClass(incrementyTab, "new", true);
        tabs.flag(TAB.boosters);
      }
      setShown(nav, unlocked);
      if (!unlocked && incrementyOpen) showSub(false);
    },
    update: (s) => {
      updateHeader(s);
      if (incrementyOpen) incrementy.update(s);
      else updateUpgrades(s);
    },
  };
}
