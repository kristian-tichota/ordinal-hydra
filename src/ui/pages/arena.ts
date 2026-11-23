import { BOONS, CHARMS, GROWING, OPPONENTS, PERKS, PSI_NOTE, RAGE, REGROWTH, STEADY, type Style, type TierSpec } from "../../config";
import { PERK_IDS, apples, applesEarned, boonOpen, duelStart, earnedPerk, gateMet, goalStrength, laurels, ownsRung, pickedRung, regrowthLabel, restLeft, startCount, superOpen } from "../../game/arena";
import { clockSpeed } from "../../game/rules";
import type { State } from "../../game/state";
import { strengthHtml } from "../../math/battle";
import { numText } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, appleCost, emblemSvg, laurelCost, prose, times } from "../format";
import { hint } from "../keys";
import { type View, card, faint, line, section, setPicked, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { laboursView } from "./labours";

const regrowthHtml = (pick: number): string => `r(n) = ${REGROWTH[pick].label}`;
const rageText = (rank: number): string => `n₀ = base ${RAGE[rank].label}`;
const rageStepHtml = (rank: number): string => `${RAGE[rank].label} · ${laurelCost(RAGE[rank].cost)}`;
const clockText = (centi: number): string => times(centi / 100, 2);
const appleHtml = (n: number): string => appleCost(n);
const restText = (sec: number): string => (sec > 0 ? `${sec} s` : "Duel");
const shift = (from: string, to: string): string => (from === to ? `= ${to}` : `= ${from} <b class="drop">→ ${to}</b>`);

/** Shows the regrowth and starting counter a duel against style uses, marking what charms, Drain and Lull change. */
function startHtml(s: State, style: Style): string {
  const { regrowth, n0 } = duelStart(s, style);
  return `r(n) ${shift(REGROWTH[pickedRung(s)].label, regrowthLabel(regrowth))} · n₀ ${shift(numText(startCount(s)), numText(n0))}`;
}
const PSI_KEY = 1000;

function tierHtml(ladder: readonly TierSpec[], tier: number): string {
  const goal = ladder[tier];
  if (!goal) return "✓";
  const perk = goal.perk ? ` · ${ICON.perk}${PERKS[goal.perk].name}` : "";
  const laurel = goal.laurels > 0 ? ` · +${laurelCost(goal.laurels)}` : "";
  const apple = goal.apples > 0 ? ` · +${appleCost(goal.apples)}` : "";
  return `≥ <span class="label strong">${strengthHtml(goalStrength(goal.goal))}</span>${laurel}${apple}${perk}`;
}

interface Rung {
  b: HTMLButtonElement;
  i: number;
  plain: string;
  priced: string;
}

/** Appends a row of regrowth rungs; an owned rung is picked on press, the next one is bought. */
function rungRow(parent: HTMLElement, from: number, count: number, game: Game, buy: () => void): Rung[] {
  const row = h("div", "picks");
  parent.append(row);
  return Array.from({ length: count }, (_, k) => {
    const i = from + k;
    const step = REGROWTH[i];
    const b = button("", () => (ownsRung(game.s, i) ? game.pickRegrowth(i) : buy()));
    b.innerHTML = step.label;
    b.setAttribute("aria-pressed", "false");
    row.append(b);
    return { b, i, plain: step.label, priced: `${step.label}<small>${laurelCost(step.cost)}</small>` };
  });
}

/** Creates a small refund button. */
function refundButton(act: () => void): HTMLButtonElement {
  const b = button("−", act, "small");
  b.title = "Refund";
  b.setAttribute("aria-label", "Refund");
  return b;
}

/** Creates the Boons view: Golden Apples held in main-game bonuses, movable at any time. */
function boonsView(game: Game): View {
  const root = h("div");
  const head = section(root, "Golden Apples");
  const clock = faint(line(root, "Clock"));
  const rows = BOONS.map((spec, i) => {
    const less = button("−", () => game.lowerBoon(i), "small");
    const more = button("", () => game.raiseBoon(i));
    const el = h("div", "row stack");
    const body = h("div", "grow");
    const headRow = h("div", "stack-head");
    const name = h("span", "name", spec.name);
    const level = h("b");
    const text = h("div", "note");
    text.innerHTML = prose(spec.text);
    put(headRow, name, level);
    put(body, headRow, text);
    put(el, body, less, more);
    root.append(el);
    const levelText = (n: number): string => `${n}/${spec.costs.length}`;
    return { spec, i, less, more, row: { el }, level, levelText };
  });
  return {
    root,
    update: (s) => {
      const have = apples(s);
      setHtmlOf(head.value, have, appleHtml);
      setTextOf(clock.value, Math.round(clockSpeed(s) * 100), clockText);
      for (const { spec, i, less, more, row, level, levelText } of rows) {
        const n = s.arena.boons[i];
        const open = boonOpen(s, i) || n > 0;
        setShown(row.el, open);
        if (!open) continue;
        const next = spec.costs[n];
        setTextOf(level, n, levelText);
        setOff(less, n === 0);
        setShown(more, next !== undefined);
        if (next !== undefined) setHtmlOf(more, next, appleHtml);
        setOff(more, next === undefined || have < next || !boonOpen(s, i));
      }
    },
  };
}

/** Creates the Duels view: regrowth, charms, Rage, opponents, and perks. */
function duelsView(game: Game): View {
  const root = h("div");
  const regrowth = section(root, "Regrowth");
  const steady = rungRow(regrowth.box, 0, STEADY.length, game, () => game.buySteady());
  const growing = rungRow(regrowth.box, STEADY.length, GROWING.length, game, () => game.buyGrowing());
  const growingRow = growing[0].b.parentElement!;
  const steadyBack = steady[0].b.parentElement!.appendChild(refundButton(() => game.refundAbility("steady")));
  const growingBack = growingRow.appendChild(refundButton(() => game.refundAbility("growing")));
  const charmBox = section(root, "Charms");
  const charms = CHARMS.map((spec, i) => {
    const sw = toggle(() => game.useCharm(i));
    const back = refundButton(() => game.refundAbility("charm", i));
    const row = faint(line(charmBox.box, spec.name, back, sw));
    row.value.textContent = spec.text;
    row.value.classList.add("hint");
    row.label.insertAdjacentHTML("afterbegin", emblemSvg(spec.glyph, "g charm"));
    return { spec, sw, back, row, priced: laurelCost(spec.cost) };
  });
  const rageButton = button("", () => game.buyRage());
  const rageBack = refundButton(() => game.refundAbility("rage"));
  const rage = section(root, "Rage");
  const ragePicks = put(h("div", "picks"), rageButton, rageBack);
  rage.box.append(ragePicks);
  const foes = h("div", "sec");
  root.append(foes);
  const psiNote = h("p", "faint note", PSI_NOTE);
  foes.append(psiNote);
  const pipRow = (ladder: readonly TierSpec[], cls: string): [HTMLElement, HTMLElement[]] => {
    const pips = h("div", cls);
    const dots = ladder.map((t) => {
      const dot = h("i", t.perk ? "gem" : "");
      dot.title = t.perk ? PERKS[t.perk].name : "";
      return pips.appendChild(dot);
    });
    return [pips, dots];
  };
  const cards = OPPONENTS.map((spec) => {
    const c = card(foes, `<i class="tok">${emblemSvg(spec.glyph, "")}</i>${spec.name}`, "foe");
    c.el.appendChild(h("div", "faint start", spec.text));
    const start = c.el.appendChild(h("div", "faint start"));
    const [pips, dots] = pipRow(spec.tiers, "pips");
    const [psiPips, psiDots] = pipRow(spec.psiTiers, "pips psi");
    const next = h("span", "grow");
    const duel = button("Duel", () => game.duel(spec.id), "primary", hint("duel"));
    duel.dataset["mood"] = "fight";
    put(c.el, pips, psiPips, put(h("div", "row"), next, duel));
    const recordText = (key: number): string => `${key % PSI_KEY}/${spec.tiers.length}${key >= PSI_KEY ? ` · ψ ${Math.floor(key / PSI_KEY) - 1}/${spec.psiTiers.length}` : ""}`;
    const nextHtml = (key: number): string => (key < PSI_KEY ? tierHtml(spec.tiers, key) : tierHtml(spec.psiTiers, key - PSI_KEY));
    return { spec, c, start, dots, psiPips, psiDots, next, duel, recordText, nextHtml, shownPsi: -1 };
  });
  const perks = section(root, "Perks");
  const perkRows = PERK_IDS.map((id) => {
    const row = h("div", "perk");
    const body = h("div", "grow");
    const text = h("div", "note");
    text.innerHTML = prose(PERKS[id].text);
    put(body, h("b", "", PERKS[id].name), text);
    const sw = toggle(() => game.togglePerk(id));
    put(row, body, sw);
    perks.box.append(row);
    return { id, row, sw };
  });

  const updateRungs = (s: State, rungs: Rung[], level: number, have: number): boolean => {
    let any = false;
    for (const { b, i, plain, priced } of rungs) {
      const owned = ownsRung(s, i);
      const next = !owned && i === rungs[0].i + level;
      const shown = owned || (next && gateMet(s, REGROWTH[i].gate));
      any ||= shown;
      setShown(b, shown);
      setClass(b, "owned", owned);
      setPicked(b, i === s.arena.pick);
      setHtml(b, next ? priced : plain);
      setOff(b, next && have < REGROWTH[i].cost);
    }
    return any;
  };

  const updateCharms = (s: State, have: number): void => {
    let any = false;
    for (const { spec, sw, back, row, priced } of charms) {
      const i = CHARMS.indexOf(spec);
      const owned = s.arena.charms[i];
      const open = owned || gateMet(s, spec.gate);
      any ||= open;
      setShown(row.el, open);
      if (!open) continue;
      setShown(back, owned);
      if (owned) setToggle(sw, s.arena.worn[i]);
      else setHtml(sw, priced);
      setOff(sw, !owned && have < spec.cost);
    }
    setShown(charmBox.box, any);
  };

  const updateRage = (s: State, have: number): void => {
    const rank = s.arena.rage;
    const up = RAGE[rank + 1];
    const open = !!up && gateMet(s, up.gate);
    setShown(rage.box, rank > 0 || open);
    setTextOf(rage.value, rank, rageText);
    setShown(rageBack, rank > 0);
    setShown(rageButton, open);
    if (up) setHtmlOf(rageButton, rank + 1, rageStepHtml);
    setOff(rageButton, !up || !open || have < up.cost);
  };

  const updateFoes = (s: State): void => {
    const dueling = game.dueling();
    const psi = superOpen(s);
    setShown(psiNote, psi);
    for (const card of cards) {
      const { spec, c, start, dots, psiPips, psiDots, next, duel, recordText, nextHtml } = card;
      const open = gateMet(s, spec.gate);
      setShown(c.el, open);
      if (!open) continue;
      setHtml(start, startHtml(s, spec.id));
      const tier = s.arena.tiers[spec.id];
      const psiTier = s.arena.psiTiers[spec.id];
      const rest = Math.ceil(restLeft(s, spec.id as Style) / 1000);
      if (card.shownPsi !== Number(psi)) {
        card.shownPsi = Number(psi);
        setClass(c.el, "super", psi);
        setShown(psiPips, psi);
      }
      setTextOf(c.side, psi ? (psiTier + 1) * PSI_KEY + tier : tier, recordText);
      for (let i = 0; i < dots.length; i++) setClass(dots[i], "won", i < tier);
      for (let i = 0; i < psiDots.length; i++) setClass(psiDots[i], "won", i < psiTier);
      setHtmlOf(next, psi && tier >= spec.tiers.length ? PSI_KEY + psiTier : tier, nextHtml);
      setTextOf(duel, rest, restText);
      setOff(duel, dueling || rest > 0);
    }
  };

  const updatePerks = (s: State): void => {
    let any = false;
    for (const { id, row, sw } of perkRows) {
      const earned = earnedPerk(s, id);
      any ||= earned;
      setShown(row, earned);
      if (earned) setToggle(sw, s.settings.perks[id]);
    }
    setShown(perks.box, any);
  };

  return {
    root,
    update: (s) => {
      const have = laurels(s);
      setHtmlOf(regrowth.value, s.arena.pick, regrowthHtml);
      updateRungs(s, steady, s.arena.steady + 1, have);
      setShown(growingRow, updateRungs(s, growing, s.arena.growing, have));
      setShown(steadyBack, s.arena.steady > 0);
      setShown(growingBack, s.arena.growing > 0);
      updateCharms(s, have);
      updateRage(s, have);
      updateFoes(s);
      updatePerks(s);
    },
  };
}

/** Creates the Arena tab: duels, Labours, and boons once Golden Apples are earned. */
export function arenaPage(game: Game, tabs: Tabs): Page {
  return tabbedPage(tabs, TAB.arena, [
    { name: "Duels", view: duelsView(game) },
    { name: "Labours", view: laboursView(game) },
    { name: "Boons", view: boonsView(game), visible: (s) => applesEarned(s) > 0 },
  ]);
}
