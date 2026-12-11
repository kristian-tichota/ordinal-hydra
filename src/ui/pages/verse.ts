import { INCREMENTY_UPGRADES, VERSE_UPGRADES } from "../../config";
import { canEnterOracle } from "../../game/oracle";
import { canBuyVerseIncrementy, canBuyVerseUpgrade, hasVerseUpgrade, verseIupCost, verseRate, automationFactor, verseMult } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, fmt, gainHtml, incrementyCost, hugeTimesHtml, shortHtml } from "../format";
import { type View, amountRate, glyphed, grid, line, setLevel, setUpgrade, tags, upgrade, effectLine } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { engineView, orbsView } from "./fractal";

const ENGINE_UPGRADE = 4;
const AUTOMATION_UPGRADE = 3;
const BASIC_UPGRADES = 3;
const MANIFOLD_BASE = 3;

const multHtml = (x: OmegaNum): string => `Tier 2 ${hugeTimesHtml(x)}`;
const multifoldsHtml = (x: OmegaNum): string => `Manifolds ${fmt(x)} · next at Tier 2 ×${shortHtml(OmegaNum.pow(MANIFOLD_BASE, x.add(1)))}`;

/** Creates the Incrementy view: the multiplier, Manifolds, and the three upgrades. */
function incrementyView(game: Game): View {
  const root = h("div");
  const [mult, multifolds] = tags(root, 2);
  const cells = grid(root, 3);
  const ups = INCREMENTY_UPGRADES.slice(0, BASIC_UPGRADES).map((spec, i) => upgrade(cells, spec.text, () => game.buyVerseIncrementy(i)));

  return {
    root,
    update: (s) => {
      const v = s.verse;
      setHtmlOf(mult, verseMult(s), multHtml);
      setHtmlOf(multifolds, v.multifolds, multifoldsHtml);
      for (let i = 0; i < ups.length; i++) {
        setHtmlOf(ups[i].cost, verseIupCost(s, i), incrementyCost);
        setLevel(ups[i], v.iups[i]);
        setOff(ups[i].el, !canBuyVerseIncrementy(s, i));
      }
    },
  };
}

/** Creates the Incrementyverse upgrade grid. */
function upgradesView(game: Game): View {
  const root = h("div");
  const cells = grid(root, 2);
  const ups = VERSE_UPGRADES.map((spec) => ({ id: spec.id, u: upgrade(cells, spec.text, () => game.buyVerseUpgrade(spec.id), () => incrementyCost(new OmegaNum(spec.cost))) }));
  const automation = effectLine(ups.find((x) => x.id === AUTOMATION_UPGRADE)!.u);
  return {
    root,
    update: (s) => {
      for (const { id, u } of ups) setUpgrade(u, canBuyVerseUpgrade(s, id), hasVerseUpgrade(s, id));
      setHtmlOf(automation, automationFactor(s), hugeTimesHtml);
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
      const transcendBtn = button("Enter Ω₃", () => game.enterOracle(), "gold");
      const transcendRow = line(root, "Post-Endgame", transcendBtn);
      return (s) => {
        setHtmlOf(total, s.verse.incrementy, fmt);
        setHtmlOf(rate, verseRate(s), gainHtml);
        const ready = canEnterOracle(s);
        setShown(transcendRow.el, ready);
        setOff(transcendBtn, !ready);
      };
    },
  );
}
