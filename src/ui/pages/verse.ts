import { VERSE, VERSE_UPGRADES } from "../../config";
import { baselessLevel, hasFunction } from "../../game/rules";
import type { State } from "../../game/state";
import { automationFactor, canBuyVerseIncrementy, canBuyVerseUpgrade, hasVerseUpgrade, verseIupBase, verseIupCost, verseIupEffect, verseLevel, verseMult, verseRate, verseUpgradeMult } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, fmt, gainHtml, hugeTimesHtml, incrementyCost, shortHtml, shortText } from "../format";
import { type View, amountRate, effectLine, glyphed, grid, line, liveTip, setLevel, setUpgrade, tags, upgrade } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { engineView, orbsView } from "./fractal";

const ENGINE_UPGRADE = 4;
const AUTOMATION_UPGRADE = 3;
const MANIFOLD_BASE = 3;
const BASIC_NAMES = ["Power", "Doubler", "Multiplier"];
const BASIC_BONUSES = [
  (x: OmegaNum) => `Exponent ×${shortHtml(x)}`,
  (x: OmegaNum) => `Production ×${shortHtml(x)}`,
  (x: OmegaNum) => `Tier 2 ×${shortHtml(x)}`,
];
const POWER_EFFECT = `Power sets the exponent on log₁₀(Incrementy + 10) to ${VERSE.powerStep}^level`;

const multHtml = (x: OmegaNum): string => `Tier 2 ${hugeTimesHtml(x)}`;
const multifoldsHtml = (x: OmegaNum): string => `Manifolds ${fmt(x)} · next at Tier 2 ×${shortHtml(OmegaNum.pow(MANIFOLD_BASE, x.add(1)))}`;

function basicTip(s: State, i: number): string {
  const base = i === 0 ? "" : `Each level gives ×${shortText(verseIupBase(s, i))}. `;
  const keep = baselessLevel(s) >= 4 ? " Manual purchases keep Incrementy." : "";
  const bonus = i === 0 ? "" : hasFunction(s, 100 + i) ? ` × Function ${100 + i} bonus` : "";
  const formula = i === 0 ? POWER_EFFECT : `${BASIC_NAMES[i]} bonus = (${i === 1 ? VERSE.doubleBase : VERSE.multBase}${bonus})^level`;
  return `${formula} = ${shortText(verseIupEffect(s, i))}.\n${base}The next level requires ${shortText(VERSE.iupCosts[i])}^(level + 1).\nPurchases run automatically to level ${VERSE.iupCaps[i]}. Function ${VERSE.autoFunctions[i]} unlocks manual purchases and the autobuyer.${keep}`;
}

function upgradeTip(s: State, id: number): string {
  const n = s.verse.ups.length;
  switch (id) {
    case 1: {
      const owned = hasVerseUpgrade(s, 1);
      const count = owned ? n : n + 1;
      return `Production bonus = (${shortText(verseUpgradeMult(1))})^n. All owned Incrementyverse upgrades count, including this one.\n${owned ? "Current bonus" : "Bonus on purchase"} = ×${shortText(verseUpgradeMult(count))} for n = ${count}.`;
    }
    case 2:
    case 8:
      return `This purchase adds a factor of ${shortText(verseUpgradeMult(1))} to Upgrade 1.\nUpgrade 1 currently gives ×${shortText(hasVerseUpgrade(s, 1) ? verseUpgradeMult(n) : 1)} in total.`;
    case 3:
      return `Autobuyer speed multiplier = √(log₁₀(log₁₀(max(Incrementy, 10¹⁰)))) = ${shortText(automationFactor(s))}.`;
    case 4:
      return "Unlock the Fractal Engine. Full charges set Incrementy upgrade levels from current Incrementy. Extra charges raise Incrementy.";
    case 5:
      return "Unlock Fractal Shifts. Each shift resets the run, raises the engine level limit by one and lowers the engine base by one. The first shift unlocks Energy Orbs.";
    case 6:
      return "Unlock four repeatable Fractal Upgrades. Their Incrementy requirements do not consume Incrementy. Only the fourth survives a Fractal Shift.";
    default:
      return `Each Fractal Engine charges ${VERSE.engineUpgrade} times as fast. This bonus multiplies the effects of other charge upgrades.`;
  }
}

function incrementyView(game: Game): View {
  const root = h("div");
  const [mult, multifolds] = tags(root, 2);
  liveTip(mult, (s) => `Tier 2 = ${VERSE.multBase} × log₁₀(Incrementy + 10)^(Power exponent) × Multiplier bonus.\nThe ordinal grows by ${VERSE.ordPerMult} × Tier 2 = ${shortText(verseMult(s).mul(VERSE.ordPerMult))} per second.`);
  liveTip(multifolds, (s) => `Manifolds = ⌊log₃(best Tier 2 multiplier this run)⌋.\nSingularity level = ${VERSE.startLevels + 1} + Manifolds = ${shortText(verseLevel(s))}.`);
  const cells = grid(root, 3);
  cells.classList.add("verse-basic");
  const ups = BASIC_NAMES.map((name, i) => {
    const u = upgrade(cells, name, () => game.buyVerseIncrementy(i));
    liveTip(u.el, (s) => basicTip(s, i), (s) => hasFunction(s, VERSE.autoFunctions[i]));
    const bonus = effectLine(u);
    const need = effectLine(u);
    need.textContent = `Needs Function ${VERSE.autoFunctions[i]}`;
    return { ...u, bonus, need };
  });

  return {
    root,
    update: (s) => {
      const v = s.verse;
      setHtmlOf(mult, verseMult(s), multHtml);
      setHtmlOf(multifolds, v.multifolds, multifoldsHtml);
      for (let i = 0; i < ups.length; i++) {
        setHtmlOf(ups[i].bonus, verseIupBase(s, i), BASIC_BONUSES[i]);
        setShown(ups[i].need, !hasFunction(s, VERSE.autoFunctions[i]));
        setHtmlOf(ups[i].cost, verseIupCost(s, i), incrementyCost);
        setLevel(ups[i], v.iups[i]);
        setOff(ups[i].el, !canBuyVerseIncrementy(s, i));
      }
    },
  };
}

function upgradesView(game: Game): View {
  const root = h("div");
  const cells = grid(root, 2);
  const ups = VERSE_UPGRADES.map(({ id, text, cost }) => {
    const u = upgrade(cells, text, () => game.buyVerseUpgrade(id), () => incrementyCost(new OmegaNum(cost)));
    liveTip(u.el, (s) => `Incrementyverse Upgrade ${id}\n${upgradeTip(s, id)}`, (s) => {
      if (id < ENGINE_UPGRADE || id === 8 || hasVerseUpgrade(s, id) || canBuyVerseUpgrade(s, id)) return true;
      return id === 7 && hasVerseUpgrade(s, ENGINE_UPGRADE);
    });
    return { id, u };
  });
  const automation = effectLine(ups.find((x) => x.id === AUTOMATION_UPGRADE)!.u);
  return {
    root,
    update: (s) => {
      for (const { id, u } of ups) setUpgrade(u, canBuyVerseUpgrade(s, id), hasVerseUpgrade(s, id));
      setHtmlOf(automation, automationFactor(s), hugeTimesHtml);
    },
  };
}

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
      liveTip(rate, (s) => `Incrementy per second = ordinal × Doubler bonus × Upgrade 1 bonus.\n${shortText(s.verse.ord)} × ${shortText(verseIupEffect(s, 1))} × ${shortText(hasVerseUpgrade(s, 1) ? verseUpgradeMult(s.verse.ups.length) : 1)} = ${shortText(verseRate(s))}.`);
      return (s) => {
        setHtmlOf(total, s.verse.incrementy, fmt);
        setHtmlOf(rate, verseRate(s), gainHtml);
      };
    },
  );
}
