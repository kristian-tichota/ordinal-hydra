import { KEY_UPGRADES, UPGRADES, type UpgradeSpec } from "../../config";
import { canBoost, upgradeAvailable, upgradeVisible } from "../../game/actions";
import { boostBulk, boostCost, boostMult, boosters, has, incrementyUnlocked, singLevel, spentBoosters, tier2Speed, upgradeCost } from "../../game/rules";
import type { State } from "../../game/state";
import { type Confirm, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { h, setClass, setHtmlOf, setShown } from "../dom";
import { ICON, boosterCost, fmt, psiOpHtml, shortHtml, speedHtml } from "../format";
import { hint } from "../keys";
import { type Upgrade, type View, faint, glyphed, grid, line, lock, section, setToggle, setUpgrade, toggle, upgrade } from "../kit";
import { incrementyReady } from "../status";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { incrementyView } from "./incrementy";

const countHtml = (n: number): string => `<b>${shortHtml(n)}</b>`;
const refundHtml = (spent: number): string => `Refund · ${shortHtml(spent)}`;
const boostsHtml = (n: number): string => `Factor Boost <span class="faint">${fmt(n)}</span>`;
const costHtml = (cost: number): string => `<span class="label strong">${psiOpHtml(cost)}</span>`;
const gainHtml = (n: number): string => `+${fmt(n)}`;

const triangle = (n: number): number => (n * (n + 1)) / 2;

/** Returns what the next boost grants: Factor Boosts past Singularity 1, else Boosters. */
function boostGain(s: State): number {
  const bulk = boostBulk(s);
  if (singLevel(s) > 1) return Math.max(bulk, 1) * boostMult(s);
  return bulk > 0 ? triangle(s.boosts + bulk) - triangle(s.boosts) : s.boosts + 1;
}

function priceHtml(spec: UpgradeSpec): string {
  if (!spec.free) return boosterCost(spec.cost);
  return `≥ ${shortHtml(spec.cost)}${spec.completions ? ` · ${ICON.check}${spec.completions}` : ""}`;
}

export interface BoostersPage extends Page {
  readonly press: { boost(): void; refund(): void };
}

function upgradesView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const cells = grid(root, 4);
  const guard = confirm.button("", { name: UPGRADES[KEY_UPGRADES.collapse - 1].text, act: () => game.buyUpgrade(KEY_UPGRADES.collapse), enabled: (s) => upgradeAvailable(s, KEY_UPGRADES.collapse) });
  const ups = UPGRADES.map((spec, i): Upgrade & { discounted: boolean } => {
    const u = i + 1;
    const cell = upgrade(cells, spec.text, u === KEY_UPGRADES.collapse ? guard.el : () => game.buyUpgrade(u), priceHtml(spec));
    if (spec.locked) lock(cell);
    return { ...cell, discounted: u % 4 === 1 && !spec.locked && !spec.free };
  });
  const tier2 = section(root, "Tier 2");
  const autoSpecs = [
    { key: "autoMax", name: "Max All", upgrade: 2 },
    { key: "autoMarkup", name: "Markup", upgrade: 3 },
  ] as const;
  const autos = autoSpecs.map(({ key, name, upgrade: u }) => {
    const sw = toggle(() => game.toggle(key));
    const row = faint(line(tier2.box, name, sw));
    return { key, u, sw, row };
  });

  return {
    root,
    update: (s) => {
      for (let i = 0; i < ups.length; i++) {
        const cell = ups[i];
        const u = i + 1;
        const shown = upgradeVisible(s, u);
        setShown(cell.el, shown);
        if (!shown) continue;
        if (cell.discounted) setHtmlOf(cell.cost, upgradeCost(s, u), boosterCost);
        setUpgrade(cell, upgradeAvailable(s, u), has(s, u));
      }
      const speed = tier2Speed(s);
      let any = false;
      for (const { key, u, sw, row } of autos) {
        const owned = has(s, u);
        any ||= owned;
        setShown(row.el, owned);
        setHtmlOf(row.value, speed, speedHtml);
        setToggle(sw, s[key]);
      }
      setShown(tier2.box, any);
    },
  };
}

/** Creates the Boosters tab: Factor Boost, Refund, upgrades, Tier 2, and Incrementy. */
export function boostersPage(game: Game, confirm: Confirm, tabs: Tabs): BoostersPage {
  const boost = confirm.button("", { name: "Factor Boost", act: () => game.boost(), enabled: canBoost, cls: "gold", hint: hint("boost"), resets: RUN_RESET });
  const refund = confirm.button("", { name: "Refund", act: () => game.refund(), enabled: (s) => spentBoosters(s) > 0, hint: hint("refund"), resets: `upgrades, ${RUN_RESET}` });
  const page = tabbedPage(
    tabs,
    TAB.boosters,
    [
      { name: "Upgrades", view: upgradesView(game, confirm) },
      { name: "Incrementy", view: incrementyView(game), visible: incrementyUnlocked },
    ],
    (root) => {
      const count = glyphed(line(root, "Boosters", refund.el), ICON.boosters);
      const boostRow = line(root, "Factor Boost", boost.el);
      return (s) => {
        setHtmlOf(count.value, boosters(s), countHtml);
        setHtmlOf(refund.el, spentBoosters(s), refundHtml);
        refund.update(s);
        setHtmlOf(boostRow.label, s.boosts, boostsHtml);
        setHtmlOf(boostRow.value, boostCost(s), costHtml);
        setHtmlOf(boost.el, boostGain(s), gainHtml);
        boost.update(s);
        setClass(boost.el, "spill", canBoost(s) && incrementyReady(s));
      };
    },
  );
  return { ...page, press: { boost: boost.press, refund: refund.press } };
}
