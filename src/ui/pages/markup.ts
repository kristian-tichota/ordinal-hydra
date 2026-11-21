import { CORE } from "../../config";
import { darkUnlocked } from "../../game/singularity";
import { autoCost, dynamicValue, factorCost, factorLevelMult, factorMult, inChal, quadrupler, shiftAllowed, shiftCost, tier1Mult, vigorMult } from "../../game/rules";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { fmt, opHtml } from "../format";
import { type View, line, section, tags } from "../kit";
import { Subtabs } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { darkView } from "./dark";

const MAXED = -1;

const timesHtml = (x: number): string => `×${fmt(x)}`;
const levelHtml = (x: number): string => `<b>×${fmt(x)}</b>`;
const autoPriceHtml = (cost: number): string => (cost === MAXED ? "Max" : opHtml(cost));
const factorPriceHtml = (cost: number): string => (Number.isFinite(cost) ? opHtml(cost) : "✓");
const shiftPriceHtml = (cost: number): string => (Number.isFinite(cost) ? opHtml(cost) : "∞");
const quadText = (x: number): string => `Quadrupler ×${x}`;
const dynamicText = (x: number): string => `Dynamic Factor ×${x.toFixed(3)}`;
const vigorText = (x: number): string => `Vigor ×${x.toFixed(2)}`;

function autoHtml(owned: number, mult: number): string {
  const rate = owned >= CORE.overflowOp ? "∞" : fmt(owned * mult);
  return `<b>${fmt(owned)}</b><span class="faint"> · ${rate}/s</span>`;
}

/** Creates the Factors view: Tier 1 autoclickers, Factors, and Factor Shift. */
function factorsView(game: Game): View {
  const root = h("div");
  const tier1 = section(root, "Tier 1", button("Max All", () => game.maxAll(), "small green", "M"));
  const autoSpecs = [
    { key: "succAuto", name: "Successor", act: () => game.buySucc() },
    { key: "limAuto", name: "Maximize", act: () => game.buyLim() },
  ] as const;
  const autos = autoSpecs.map(({ key, name, act }) => {
    const buy = button("", act);
    return { key, buy, row: line(tier1.box, name, buy) };
  });
  const factors = section(root, "Factors");
  const rows = CORE.factorMax.map((_, i) => {
    const buy = button("", () => game.buyFactor(i));
    return { buy, row: line(factors.box, `Factor ${i + 1}`, buy) };
  });
  const extras = tags(factors.box, 3);
  const [quadTag, dynamicTag, vigorTag] = extras.items;
  const shiftBox = h("div", "sec");
  root.append(shiftBox);
  const shiftButton = button("", () => game.shift(), "gold", "S");
  const shift = line(shiftBox, "Factor Shift", shiftButton);

  const updateTier1 = (s: State): void => {
    const mult = tier1Mult(s);
    const overflow = s.op > CORE.overflowOp && !inChal(s, 1);
    setHtmlOf(tier1.value, mult, timesHtml);
    for (const { key, buy, row } of autos) {
      const owned = s[key];
      const cost = autoCost(s, owned);
      setHtml(row.value, autoHtml(owned, mult));
      setHtmlOf(buy, overflow ? MAXED : cost, autoPriceHtml);
      setOff(buy, !overflow && s.op < cost);
    }
  };

  const updateFactors = (s: State): void => {
    setShown(factors.box, s.factors.length > 0);
    setHtmlOf(factors.value, factorMult(s), timesHtml);
    for (let i = 0; i < rows.length; i++) {
      const { buy, row } = rows[i];
      const owned = i < s.factors.length;
      setShown(row.el, owned);
      if (!owned) continue;
      const cost = factorCost(i, s.factors[i]);
      setHtmlOf(row.value, factorLevelMult(s, i), levelHtml);
      setHtmlOf(buy, cost, factorPriceHtml);
      setOff(buy, s.op < cost || inChal(s, 2));
    }
    const quad = quadrupler(s);
    setShown(quadTag, quad > 1);
    setTextOf(quadTag, quad, quadText);
    setShown(dynamicTag, s.dynamicUnlocked);
    setTextOf(dynamicTag, dynamicValue(s), dynamicText);
    setShown(vigorTag, s.arena.vigor > 0);
    setTextOf(vigorTag, vigorMult(s), vigorText);
    setShown(extras.box, quad > 1 || s.dynamicUnlocked || s.arena.vigor > 0);
  };

  const updateShift = (s: State): void => {
    const cost = shiftCost(s);
    const allowed = shiftAllowed(s);
    setShown(shiftBox, !(s.boostUnlocked && s.shifts >= 7));
    setTextOf(shift.value, s.shifts, String);
    setHtmlOf(shiftButton, allowed ? cost : Infinity, shiftPriceHtml);
    setOff(shiftButton, s.op < cost || !allowed);
  };

  return {
    root,
    update: (s) => {
      updateTier1(s);
      updateFactors(s);
      updateShift(s);
    },
  };
}

/** Creates the Markup tab: Factors, and Dark Upgrades once revealed. */
export function markupPage(game: Game, tabs: Tabs): Page {
  const root = h("section", "page");
  const subtabs = new Subtabs(
    root,
    [
      { name: "Factors", view: factorsView(game) },
      { name: "Dark Upgrades", view: darkView(game), visible: darkUnlocked },
    ],
    () => game.s,
    tabs,
    TAB.markup,
  );
  return { root, watch: (s) => subtabs.watch(s), update: (s) => subtabs.update(s) };
}
