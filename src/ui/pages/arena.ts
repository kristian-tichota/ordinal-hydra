import { OPPONENTS, type OpponentSpec, PERKS, RAGE, REGROWTH, VIGOR } from "../../config";
import { PERK_IDS, gateMet, goalStrength, hasPerk, laurels, laurelsEarned, vigorCost } from "../../game/arena";
import { vigorMult } from "../../game/rules";
import type { State } from "../../game/state";
import { strengthHtml } from "../../math/battle";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, laurelCost, prose, times } from "../format";
import { hint } from "../keys";
import { card, line, section, setPicked } from "../kit";
import type { Page } from "../tabs";

const regrowthHtml = (pick: number): string => `r(n) = ${REGROWTH[pick].label}`;
const rageText = (rank: number): string => `n₀ = base ${RAGE[rank].label}`;
const rageStepHtml = (rank: number): string => `${RAGE[rank].label} · ${laurelCost(RAGE[rank].cost)}`;
const vigorStepHtml = (level: number): string => `×${VIGOR.mult} · ${laurelCost(vigorCost(level))}`;
const vigorLevelText = (level: number): string => `${level}/${VIGOR.max}`;
const vigorMultHtml = (x: number): string => times(x, 2);

function tierHtml(spec: OpponentSpec, tier: number): string {
  const goal = spec.tiers[tier];
  if (!goal) return "✓";
  const perk = goal.perk ? ` · ${ICON.gem}${PERKS[goal.perk].name}` : "";
  return `≥ <span class="label strong">${strengthHtml(goalStrength(goal.goal), 10)}</span> · +${laurelCost(goal.laurels)}${perk}`;
}

/** Creates the Arena tab: regrowth ladder, Rage, Vigor, opponents, and perks. */
export function arenaPage(game: Game): Page {
  const root = h("section", "page");
  const regrowth = section(root, "Regrowth");
  const ladder = h("div", "picks");
  const rungs = REGROWTH.map((step, i) => {
    const b = button("", () => (i <= game.s.arena.regrowth ? game.pickRegrowth(i) : game.buyRegrowth()));
    b.innerHTML = step.label;
    b.setAttribute("aria-pressed", "false");
    ladder.append(b);
    return { b, plain: step.label, priced: `${step.label}<small>${laurelCost(step.cost)}</small>` };
  });
  regrowth.box.append(ladder);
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

  const updateRegrowth = (s: State, have: number): void => {
    const owned = s.arena.regrowth;
    const pick = Math.min(s.arena.pick, owned);
    setHtmlOf(regrowth.value, pick, regrowthHtml);
    for (let i = 0; i < rungs.length; i++) {
      const { b, plain, priced } = rungs[i];
      const next = i === owned + 1;
      setShown(b, i <= owned || (next && gateMet(s, REGROWTH[i].gate)));
      setClass(b, "owned", i <= owned);
      setPicked(b, i === pick);
      setHtml(b, next ? priced : plain);
      setOff(b, next && have < REGROWTH[i].cost);
    }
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
      setTextOf(c.side, tier, recordText);
      for (let i = 0; i < dots.length; i++) setClass(dots[i], "won", i < tier);
      setHtmlOf(next, tier, nextHtml);
      setOff(duel, dueling);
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
      updateRegrowth(s, have);
      updateRage(s, have);
      updateVigor(s, have);
      updateFoes(s);
      updatePerks(s);
    },
  };
}
