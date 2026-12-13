import { VERSE, VERSE_UPGRADES } from "../../config";
import { baselessLevel, hasFunction } from "../../game/rules";
import type { State } from "../../game/state";
import { automationFactor, canBuyVerseIncrementy, canBuyVerseUpgrade, hasVerseUpgrade, machineMult, verseIupBase, verseIupCost, verseIupEffect, verseLevel, verseMult, verseRate, verseUpgradeMult } from "../../game/verse";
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

const multHtml = (x: OmegaNum): string => `Tier 2 ${hugeTimesHtml(x)}`;
const multifoldsHtml = (x: OmegaNum): string => `Manifolds ${fmt(x)} · next at Tier 2 ×${shortHtml(OmegaNum.pow(MANIFOLD_BASE, x.add(1)))}`;

function basicTip(s: State, i: number): string {
  const total = shortText(verseIupEffect(s, i));
  const effect = i === 0 ? `The exponent on $\\log_{10}(\\text{Incrementy}+10)$ is ${total}.`
    : `All levels together multiply ${i === 1 ? "Incrementy production" : "Tier 2 speed"} by ${total}.`;
  const bonus = i > 0 && hasFunction(s, 100 + i) ? ` Function ${100 + i} applies to every level.` : "";
  const keep = baselessLevel(s) >= 4 ? " Manual purchases preserve Incrementy." : "";
  return `${effect}${bonus}\nEach level multiplies the next price by ${shortText(VERSE.iupCosts[i])}.${keep}\nAutomatic purchases continue through level ${VERSE.iupCaps[i]} even with the autobuyer off.`;
}

function upgradeTip(s: State, id: number): string {
  const n = s.verse.ups.length;
  switch (id) {
    case 1:
    case 2:
    case 8: {
      const owned = hasVerseUpgrade(s, id);
      const count = owned ? n : n + 1;
      const total = shortText(verseUpgradeMult(count));
      if (id !== 1 && !hasVerseUpgrade(s, 1)) return "The bonus starts when Upgrade 1 is purchased. Purchase order does not affect the total.";
      return `Upgrade 1 counts itself. ${owned ? "The total production bonus is" : "This purchase brings the production bonus to"} ×${total} across ${count} upgrade${count === 1 ? "" : "s"}.`;
    }
    case 3:
      return "The speed factor is $\\sqrt{\\log_{10}(\\log_{10} I)}$, where $I$ is current Incrementy or $10^{10}$, whichever is greater.";
    case 4:
      return "A full charge sets Power, Doubler and Multiplier levels from current Incrementy without spending it. Extra charges in the same tick increase Incrementy first.";
    case 5:
      return "Each shift resets the run, raises the engine level limit by one and lowers the base by one. The first shift unlocks Energy Orbs.";
    case 6:
      return "All four upgrades are repeatable and preserve Incrementy. Only the fourth retains its levels after a Fractal Shift.";
    default: {
      const owned = hasVerseUpgrade(s, id);
      const factor = (level: number): string => `×${shortText(machineMult(s, level) * (owned ? 1 : VERSE.engineUpgrade))}`;
      const odd = factor(1);
      const even = factor(2);
      const total = odd === even ? odd : `${odd} for odd levels and ${even} for even levels`;
      return `The combined charge rate multiplier ${owned ? "is" : "after purchase will be"} ${total}.`;
    }
  }
}

function incrementyView(game: Game): View {
  const root = h("div");
  const [mult, multifolds] = tags(root, 2);
  liveTip(mult, (s) => `Tier 2 speed is $${VERSE.multBase}\\,[\\log_{10}(\\text{Incrementy}+10)]^p$ times the Multiplier bonus. Power sets $p$.\nThe ordinal gains ${VERSE.ordPerMult} times that speed, or ${shortText(verseMult(s).mul(VERSE.ordPerMult))}/s.`);
  liveTip(multifolds, (s) => `The best Tier 2 speed $v$ this run grants $\\lfloor\\log_{${MANIFOLD_BASE}}v\\rfloor$ Manifolds. Each adds one Singularity level to the starting ${VERSE.startLevels + 1}, for a total of ${shortText(verseLevel(s))}.`);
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
      liveTip(rate, (s) => {
        const upgrade = hasVerseUpgrade(s, 1) ? ` Upgrade 1 adds another ×${shortText(verseUpgradeMult(s.verse.ups.length))}.` : "";
        return `The ordinal supplies ${shortText(s.verse.ord)} Incrementy per second before bonuses. Doublers multiply this by ${shortText(verseIupEffect(s, 1))}.${upgrade}`;
      });
      return (s) => {
        setHtmlOf(total, s.verse.incrementy, fmt);
        setHtmlOf(rate, verseRate(s), gainHtml);
      };
    },
  );
}
