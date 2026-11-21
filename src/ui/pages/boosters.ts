import { UPGRADES, type UpgradeSpec } from "../../config";
import { canBoost, upgradeAvailable, upgradeVisible } from "../../game/actions";
import { boostBulk, boostCost, boostMult, boosters, has, singLevel, spentBoosters, tier2Speed, upgradeCost } from "../../game/rules";
import type { State } from "../../game/state";
import { BHO, psiHtml } from "../../math/psi";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setClass, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, fmt, prose, shortHtml } from "../format";
import { type View, line, section, setToggle } from "../kit";
import { incrementyReady } from "../status";
import { Subtabs } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { incrementyView } from "./incrementy";

const INCREMENTY_UPGRADE = 8;
const COLLAPSE_UPGRADE = 16;

const refundHtml = (spent: number): string => `Refund · ${spent}`;
const boostsHtml = (n: number): string => `Factor Boost <span class="faint">${n}</span>`;
const costHtml = (cost: number): string => `<span class="label strong">${cost > BHO ? `BHO ×${fmt(cost / BHO)}` : psiHtml(cost)}</span>`;
const gainHtml = (n: number): string => `+${n}`;
const rateHtml = (x: number): string => `<span class="faint">${fmt(x)}/s</span>`;

const boosterCostHtml = (cost: number): string => ICON.booster + shortHtml(cost);

const triangle = (n: number): number => (n * (n + 1)) / 2;

/** Returns what the next boost grants: Factor Boosts past Singularity 1, else Boosters. */
function boostGain(s: State): number {
  const bulk = boostBulk(s);
  if (singLevel(s) > 1) return Math.max(bulk, 1) * boostMult(s);
  return bulk > 0 ? triangle(s.boosts + bulk) - triangle(s.boosts) : s.boosts + 1;
}

function upgradeHtml(spec: UpgradeSpec): string {
  const need = spec.completions ? ` · ${ICON.pip}${spec.completions}` : "";
  const cost = spec.locked ? "—" : spec.free ? `≥ ${shortHtml(spec.cost)}${need}` : boosterCostHtml(spec.cost);
  return `${prose(spec.text)}<b>${cost}</b>`;
}

export interface BoostersPage extends Page {
  readonly press: { boost(): void; refund(): void };
}

function upgradesView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const grid = h("div", "grid4");
  const cells = UPGRADES.map((spec, i) => {
    const u = i + 1;
    const guarded = u === COLLAPSE_UPGRADE;
    const act = (): void => game.upgrade(u);
    const el = guarded ? confirm.button("", "up", spec.text, act, (s) => upgradeAvailable(s, u)).el : button("", act, "up");
    el.innerHTML = upgradeHtml(spec);
    if (spec.locked) el.classList.add("locked");
    grid.append(el);
    const discounted = u % 4 === 1 && !spec.locked && !spec.free;
    return { el, guarded, cost: discounted ? el.querySelector("b") : null };
  });
  root.append(grid);
  const tier2 = section(root, "Tier 2");
  const autoSpecs = [
    { key: "autoMax", name: "Max All", upgrade: 2 },
    { key: "autoMarkup", name: "Markup", upgrade: 3 },
  ] as const;
  const autos = autoSpecs.map(({ key, name, upgrade }) => {
    const toggle = button("", () => game.toggleAuto(key), "toggle");
    return { key, upgrade, toggle, row: line(tier2.box, name, toggle) };
  });

  return {
    root,
    update: (s) => {
      for (let i = 0; i < cells.length; i++) {
        const { el, guarded, cost } = cells[i];
        const u = i + 1;
        setShown(el, upgradeVisible(s, u));
        if (cost) setHtmlOf(cost, upgradeCost(s, u), boosterCostHtml);
        setClass(el, "bought", has(s, u));
        if (!guarded) setOff(el, !upgradeAvailable(s, u));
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
    },
  };
}

/** Creates the Boosters tab: Factor Boost, Refund, upgrades, Tier 2, and Incrementy. */
export function boostersPage(game: Game, confirm: Confirm, tabs: Tabs): BoostersPage {
  const root = h("section", "page");
  const boost = confirm.button("", "gold", "Factor Boost", () => game.boost(), canBoost, "B");
  const refund = confirm.button("", "", "Refund", () => game.refund(), (s) => spentBoosters(s) > 0, "R");
  const count = line(root, "Boosters", refund.el);
  const boostRow = line(root, "Factor Boost", boost.el);
  const subtabs = new Subtabs(
    root,
    [
      { name: "Upgrades", view: upgradesView(game, confirm) },
      { name: "Incrementy", view: incrementyView(game), visible: (s) => has(s, INCREMENTY_UPGRADE) },
    ],
    () => game.s,
    tabs,
    TAB.boosters,
  );

  const updateHeader = (s: State): void => {
    setHtmlOf(count.value, boosters(s), boldHtml);
    setHtmlOf(refund.el, spentBoosters(s), refundHtml);
    setHtmlOf(boostRow.label, s.boosts, boostsHtml);
    setHtmlOf(boostRow.value, boostCost(s), costHtml);
    setHtmlOf(boost.el, boostGain(s), gainHtml);
    setClass(boost.el, "spill", canBoost(s) && incrementyReady(s));
  };

  return {
    root,
    press: { boost: boost.press, refund: refund.press },
    watch: (s) => subtabs.watch(s),
    update: (s) => {
      updateHeader(s);
      subtabs.update(s);
    },
  };
}
