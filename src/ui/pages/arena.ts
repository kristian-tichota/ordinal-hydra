import { CHARMS, CHARM_COST_TEXT, GROWING, OPPONENTS, type OpponentSpec, PERKS, RAGE, REGROWTH, RULE_TEXT, type RuleId, STEADY, type Style, VIGOR } from "../../config";
import { PERK_IDS, gateMet, goalStrength, hasPerk, laurels, laurelsEarned, ownsRung, restLeft, vigorCost } from "../../game/arena";
import { vigorMult } from "../../game/rules";
import type { State } from "../../game/state";
import { strengthHtml } from "../../math/battle";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, laurelCost, prose, times } from "../format";
import { hint } from "../keys";
import { card, faint, line, section, setPicked, setToggle, tags, toggle } from "../kit";
import type { Page } from "../tabs";

const regrowthHtml = (pick: number): string => `r(n) = ${REGROWTH[pick].label}`;
const rageText = (rank: number): string => `n₀ = base ${RAGE[rank].label}`;
const rageStepHtml = (rank: number): string => `${RAGE[rank].label} · ${laurelCost(RAGE[rank].cost)}`;
const vigorStepHtml = (level: number): string => `×${VIGOR.mult} · ${laurelCost(vigorCost(level))}`;
const vigorLevelText = (level: number): string => `${level}/${VIGOR.max}`;
const vigorMultHtml = (x: number): string => times(x, 2);
const restText = (sec: number): string => (sec > 0 ? `${sec} s` : "Duel");

function tierHtml(spec: OpponentSpec, tier: number): string {
  const goal = spec.tiers[tier];
  if (!goal) return "✓";
  const perk = goal.perk ? ` · ${ICON.gem}${PERKS[goal.perk].name}` : "";
  return `≥ <span class="label strong">${strengthHtml(goalStrength(goal.goal), 10)}</span> · +${laurelCost(goal.laurels)}${perk}`;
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

/** Creates the Arena tab: regrowth, charms, Rage, Vigor, opponents, and perks. */
export function arenaPage(game: Game): Page {
  const root = h("section", "page");
  const regrowth = section(root, "Regrowth");
  const steady = rungRow(regrowth.box, 0, STEADY.length, game, () => game.buySteady());
  const growing = rungRow(regrowth.box, STEADY.length, GROWING.length, game, () => game.buyGrowing());
  const growingRow = growing[0].b.parentElement!;
  const charmBox = section(root, "Charms");
  charmBox.value.textContent = CHARM_COST_TEXT;
  charmBox.value.classList.add("faint");
  const charms = CHARMS.map((spec, i) => {
    const sw = toggle(() => game.useCharm(i));
    const row = faint(line(charmBox.box, spec.name, sw));
    row.value.innerHTML = prose(spec.text);
    return { spec, sw, row, priced: laurelCost(spec.cost) };
  });
  const rageButton = button("", () => game.buyRage());
  const vigorButton = button("", () => game.buyVigor());
  const rage = line(root, "Rage", rageButton);
  const vigor = line(root, "Vigor", vigorButton);
  const vigorLevel = vigor.value.appendChild(h("span"));
  const vigorEffect = vigor.value.appendChild(h("span", "faint rate"));
  const foes = h("div", "sec");
  root.append(foes);
  const cards = OPPONENTS.map((spec) => {
    const c = card(foes, `<i class="disc ${spec.id}"></i>${spec.name}`, "foe");
    const ruleIds = Object.keys(spec.rules) as RuleId[];
    if (ruleIds.length) tags(c.el, ruleIds.length).forEach((tag, k) => (tag.textContent = RULE_TEXT[ruleIds[k]]));
    const pips = h("div", "pips");
    const dots = spec.tiers.map((t) => {
      const dot = h("i", t.perk ? "gem" : "");
      dot.title = t.perk ? PERKS[t.perk].name : "";
      return pips.appendChild(dot);
    });
    const next = h("span", "grow");
    const duel = button("Duel", () => game.duel(spec.id), "primary", hint("duel"));
    put(c.el, pips, put(h("div", "row"), next, duel));
    const recordText = (tier: number): string => `${tier}/${spec.tiers.length}`;
    const nextHtml = (tier: number): string => tierHtml(spec, tier);
    return { spec, c, dots, next, duel, recordText, nextHtml };
  });
  const perks = section(root, "Perks");
  const perkRows = PERK_IDS.map((id) => {
    const row = h("div", "perk");
    const text = h("span");
    text.innerHTML = prose(PERKS[id].text);
    put(row, h("b", "", PERKS[id].name), text);
    perks.box.append(row);
    return { id, row };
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
    for (const { spec, sw, row, priced } of charms) {
      const i = CHARMS.indexOf(spec);
      const owned = s.arena.charms[i];
      const open = owned || gateMet(s, spec.gate);
      any ||= open;
      setShown(row.el, open);
      if (!open) continue;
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
    setShown(rage.el, rank > 0 || open);
    setTextOf(rage.value, rank, rageText);
    setShown(rageButton, open);
    if (up) setHtmlOf(rageButton, rank + 1, rageStepHtml);
    setOff(rageButton, !up || !open || have < up.cost);
  };

  const updateVigor = (s: State, have: number): void => {
    const level = s.arena.vigor;
    const maxed = level >= VIGOR.max;
    setShown(vigor.el, laurelsEarned(s) > 0 || level > 0);
    setTextOf(vigorLevel, level, vigorLevelText);
    setHtmlOf(vigorEffect, vigorMult(s), vigorMultHtml);
    setShown(vigorButton, !maxed);
    setHtmlOf(vigorButton, level, vigorStepHtml);
    setOff(vigorButton, maxed || have < vigorCost(level));
  };

  const updateFoes = (s: State): void => {
    const dueling = game.dueling();
    for (const { spec, c, dots, next, duel, recordText, nextHtml } of cards) {
      const open = gateMet(s, spec.gate);
      setShown(c.el, open);
      if (!open) continue;
      const tier = s.arena.tiers[spec.id];
      const rest = Math.ceil(restLeft(s, spec.id as Style) / 1000);
      setTextOf(c.side, tier, recordText);
      for (let i = 0; i < dots.length; i++) setClass(dots[i], "won", i < tier);
      setHtmlOf(next, tier, nextHtml);
      setTextOf(duel, rest, restText);
      setOff(duel, dueling || rest > 0);
    }
  };

  const updatePerks = (s: State): void => {
    let any = false;
    for (const { id, row } of perkRows) {
      const on = hasPerk(s, id);
      any ||= on;
      setShown(row, on);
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
      updateCharms(s, have);
      updateRage(s, have);
      updateVigor(s, have);
      updateFoes(s);
      updatePerks(s);
    },
  };
}
