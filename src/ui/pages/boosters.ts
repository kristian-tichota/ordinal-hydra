import { KEY_UPGRADES, UPGRADES, type UpgradeSpec } from "../../config";
import { canBoost, upgradeAvailable, upgradeVisible } from "../../game/actions";
import { boostBulk, boostMult, boostStageCost, boosterFactor, boosters, has, incrementyUnlocked, singLevel, spentBoosters, tier2Speed, upgradeCost } from "../../game/rules";
import type { State } from "../../game/state";
import { type Confirm, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { h, setClass, setHtml, setHtmlOf, setShown } from "../dom";
import { ICON, boosterCost, checkHtml, fmt, liveTimesHtml, psiOpHtml, shortHtml } from "../format";
import { hint } from "../keys";
import { type Upgrade, type View, effectLine, glyphed, grid, line, lock, setUpgrade, upgrade } from "../kit";
import { MET_HINT, boostStages, incrementyReady } from "../status";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { incrementyView } from "./incrementy";

const countHtml = (n: number): string => `<b>${shortHtml(n)}</b>`;
const refundHtml = (spent: number): string => (spent > 0 ? `Refund · ${shortHtml(spent)}` : "Refund");

const triangle = (n: number): number => (n * (n + 1)) / 2;
const rateHtml = (x: number): string => `${shortHtml(x)}<wbr>/s`;

/** Returns the Factor Boost row: count, bulk stages met, next stage OP. */
function boostRowHtml(s: State): string {
  const met = boostStages(s);
  const next = boostStageCost(s, met);
  const done = met > 0 ? ` <span class="boost-met" title="${MET_HINT}">${checkHtml(met)}</span>` : "";
  const cost = Number.isFinite(next) ? ` <span class="faint">≥ ${psiOpHtml(next)}</span>` : "";
  return `<b>${fmt(s.boosts)}</b>${done}${cost}`;
}

interface Effect {
  value: (s: State) => number;
  html: (x: number) => string;
}

/** Live effects shown on Booster upgrades, by upgrade number. */
const EFFECTS: Partial<Record<number, Effect>> = {
  2: { value: tier2Speed, html: rateHtml },
  3: { value: tier2Speed, html: rateHtml },
  6: { value: boosterFactor, html: liveTimesHtml },
};

/** Returns what the next boost grants: Factor Boosts past Singularity 1, else Boosters. */
function boostGain(s: State): number {
  const bulk = boostBulk(s);
  if (singLevel(s) > 1) return Math.max(bulk, 1) * boostMult(s);
  return bulk > 0 ? triangle(s.boosts + bulk) - triangle(s.boosts) : s.boosts + 1;
}

function priceHtml(spec: UpgradeSpec): string {
  if (!spec.free) return boosterCost(spec.cost);
  return `≥ ${shortHtml(spec.cost)}${spec.completions ? ` · <span class="chal-ref">${ICON.check}${spec.completions}</span>` : ""}`;
}

export interface BoostersPage extends Page {
  readonly press: { boost(): void; refund(): void };
}

function upgradesView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const cells = grid(root, 4);
  const guard = confirm.button("", { name: UPGRADES[KEY_UPGRADES.collapse - 1].text, act: () => game.buyUpgrade(KEY_UPGRADES.collapse), enabled: (s) => upgradeAvailable(s, KEY_UPGRADES.collapse) });
  const ups = UPGRADES.map((spec, i): Upgrade & { discounted: boolean; effect: (Effect & { el: HTMLElement }) | undefined } => {
    const u = i + 1;
    const cell = upgrade(cells, spec.text, u === KEY_UPGRADES.collapse ? guard.el : () => game.buyUpgrade(u), () => priceHtml(spec));
    if (spec.locked) lock(cell);
    if (spec.free) cell.cost.classList.add("wrap");
    const effect = EFFECTS[u];
    return { ...cell, discounted: u % 4 === 1 && !spec.locked && !spec.free, effect: effect && { ...effect, el: effectLine(cell) } };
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
        if (cell.effect) setHtmlOf(cell.effect.el, cell.effect.value(s), cell.effect.html);
        setUpgrade(cell, upgradeAvailable(s, u), has(s, u));
      }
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
        setHtml(boostRow.value, boostRowHtml(s));
        setHtml(boost.el, `+${singLevel(s) > 1 ? "" : ICON.boosters}${fmt(boostGain(s))}`);
        boost.update(s);
        setClass(boost.el, "spill", canBoost(s) && incrementyReady(s));
      };
    },
  );
  return { ...page, press: { boost: boost.press, refund: refund.press } };
}
