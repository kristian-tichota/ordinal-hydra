import { OPPONENTS, type OpponentSpec, PERKS, RAGE, REGROWTH, VIGOR } from "../../config";
import { PERK_IDS, gateMet, goalStrength, hasPerk, laurels, laurelsEarned, vigorCost } from "../../game/arena";
import { vigorMult } from "../../game/rules";
import type { State } from "../../game/state";
import { strengthHtml } from "../../math/battle";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, prose } from "../format";
import { line, section } from "../kit";
import type { Page } from "../tabs";

const regrowthHtml = (pick: number): string => `r(n) = ${REGROWTH[pick].label}`;
const rageText = (rank: number): string => `n₀ = base ${RAGE[rank].label}`;
const rageStepHtml = (rank: number): string => `${RAGE[rank].label} · ${ICON.laurel}${RAGE[rank].cost}`;
const vigorStepHtml = (level: number): string => `×${VIGOR.mult} · ${ICON.laurel}${vigorCost(level)}`;

function tierHtml(spec: OpponentSpec, tier: number): string {
  const goal = spec.tiers[tier];
  if (!goal) return "✓";
  const perk = goal.perk ? ` · ${ICON.gem}${PERKS[goal.perk].name}` : "";
  return `≥ <span class="label strong">${strengthHtml(goalStrength(goal.goal), 10)}</span> · +${ICON.laurel}${goal.laurels}${perk}`;
}

/** Creates the Arena tab: regrowth ladder, Rage, Vigor, opponents, and perks. */
export function arenaPage(game: Game): Page {
  const root = h("section", "page");
  const regrowth = section(root, "Regrowth");
  const ladder = h("div", "ladder");
  const rungs = REGROWTH.map((step, i) => {
    const b = button("", () => (i <= game.s.arena.regrowth ? game.pickRegrowth(i) : game.buyRegrowth()));
    b.innerHTML = step.label;
    ladder.append(b);
    return { b, plain: step.label, priced: `${step.label}<small>${ICON.laurel}${step.cost}</small>` };
  });
  regrowth.box.append(ladder);
  const rageButton = button("", () => game.buyRage());
  const vigorButton = button("", () => game.buyVigor());
  const rage = line(root, "Rage", rageButton);
  const vigor = line(root, "Vigor", vigorButton);
  const foes = h("div", "sec");
  root.append(foes);
  const cards = OPPONENTS.map((spec) => {
    const card = h("div", "card foe");
    const title = h("div", "title");
    const name = h("span");
    name.innerHTML = `<i class="disc ${spec.id}"></i>${spec.name}`;
    const record = h("span");
    put(title, name, record);
    const pips = h("div", "pips");
    const dots = spec.tiers.map((t) => {
      const dot = h("i", t.perk ? "gem" : "");
      dot.title = t.perk ? PERKS[t.perk].name : "";
      return pips.appendChild(dot);
    });
    const next = h("span", "grow");
    const duel = button("Duel", () => game.duel(spec.id), "primary", "D");
    const foot = h("div", "row");
    put(foot, next, duel);
    put(card, title, pips, foot);
    foes.append(card);
    const recordText = (tier: number): string => `${tier}/${spec.tiers.length}`;
    const nextHtml = (tier: number): string => tierHtml(spec, tier);
    return { spec, card, record, dots, next, duel, recordText, nextHtml };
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
      setClass(b, "picked", i === pick);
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
    setHtml(vigor.value, `${level}/${VIGOR.max}<span class="faint"> · ×${vigorMult(s).toFixed(2)}</span>`);
    setShown(vigorButton, !maxed);
    setHtmlOf(vigorButton, level, vigorStepHtml);
    setOff(vigorButton, maxed || have < vigorCost(level));
  };

  const updateFoes = (s: State): void => {
    const dueling = game.dueling();
    for (const c of cards) {
      const open = gateMet(s, c.spec.gate);
      setShown(c.card, open);
      if (!open) continue;
      const tier = s.arena.tiers[c.spec.id];
      setTextOf(c.record, tier, c.recordText);
      for (let i = 0; i < c.dots.length; i++) setClass(c.dots[i], "won", i < tier);
      setHtmlOf(c.next, tier, c.nextHtml);
      setOff(c.duel, dueling);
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
