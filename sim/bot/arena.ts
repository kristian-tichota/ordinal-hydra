import { BOON, BOONS, CHARMS, GROWING, OPPONENTS, RAGE, REGROWTH, STEADY } from "../../src/config";
import { buyGrowing, buyRage, buySteady, canDuel, fight, gateMet, goalStrength, lowerBoon, opponent, ownsRung, pickRegrowth, raiseBoon, strengthVs, useCharm } from "../../src/game/arena";
import { psiMode } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { type Strength, cmpStrength, strengthText } from "../../src/math/battle";
import type { Journal } from "./journal";

const PRIORITY = [BOON.sandals, BOON.chariot, BOON.thread, BOON.vigor, BOON.fleece, BOON.ambrosia, BOON.crown];

/** Tries every owned rung and charm set and leaves the strongest loadout against an opponent equipped. */
function equipBest(s: State, id: (typeof OPPONENTS)[number]["id"]): Strength {
  let best: Strength | null = null;
  let pick = s.arena.pick;
  let worn = s.arena.worn.slice();
  for (let r = 0; r < REGROWTH.length; r++) {
    if (!ownsRung(s, r)) continue;
    for (let mask = 0; mask < 1 << CHARMS.length; mask++) {
      if (CHARMS.some((c, i) => (mask >> i) & 1 && (!s.arena.charms[i] || !opponent(id).rules[c.cancels]))) continue;
      s.arena.pick = r;
      s.arena.worn = CHARMS.map((_, i) => ((mask >> i) & 1) === 1);
      const x = strengthVs(s, id);
      if (!best || cmpStrength(x, best) > 0) {
        best = x;
        pick = r;
        worn = s.arena.worn.slice();
      }
    }
  }
  s.arena.pick = pick;
  s.arena.worn = worn;
  return best!;
}

/** Equips the top owned rung without charms. */
function equipTop(s: State, id: (typeof OPPONENTS)[number]["id"]): Strength {
  let top = 0;
  for (let r = 0; r < REGROWTH.length; r++) if (ownsRung(s, r)) top = r;
  s.arena.pick = top;
  s.arena.worn = CHARMS.map(() => false);
  return strengthVs(s, id);
}

/** Duels each opponent when its loadout wins a tier, then spends Laurels. */
export function duelAll(s: State, journal: Journal, tuned = true): void {
  const pick = s.arena.pick;
  const worn = s.arena.worn.slice();
  const psi = psiMode(s);
  for (const o of OPPONENTS) {
    for (;;) {
      if (!canDuel(s, o.id)) break;
      const goals = [o.tiers[s.arena.tiers[o.id]], psi ? o.psiTiers[s.arena.psiTiers[o.id]] : undefined].filter((g) => g !== undefined);
      if (goals.length === 0) break;
      const x = (tuned ? equipBest : equipTop)(s, o.id);
      if (goals.every((g) => cmpStrength(x, goalStrength(g.goal)) < 0)) break;
      const r = fight(s, o.id)!;
      const charms = CHARMS.filter((_, i) => s.arena.worn[i]).map((c) => c.name);
      const perks = r.perks.length ? ` · ${r.perks.join(" ")}` : "";
      journal.note(s.playedMs, "arena", `${o.name} ${r.after}${r.psiAfter ? ` ψ${r.psiAfter}` : ""} (+${r.laurels}) r=${REGROWTH[s.arena.pick].label}${charms.length ? "+" + charms.join("+") : ""}: ${strengthText(r.strength)}${perks}`);
      for (const p of r.perks) journal.first(s.playedMs, `perk ${p}`);
      if (r.after === r.before && r.psiAfter === r.psiBefore) break;
    }
  }
  s.arena.pick = pick;
  s.arena.worn = worn;
  spend(s, journal);
}

function cheapest(s: State): (() => boolean) | null {
  const options: [number, () => boolean][] = [];
  const add = (step: { cost: number; gate: Parameters<typeof gateMet>[1] } | undefined, act: () => boolean): void => {
    if (step && gateMet(s, step.gate)) options.push([step.cost, act]);
  };
  add(STEADY[s.arena.steady + 1], () => buySteady(s));
  add(GROWING[s.arena.growing], () => buyGrowing(s));
  add(RAGE[s.arena.rage + 1], () => buyRage(s));
  CHARMS.forEach((c, i) => {
    if (!s.arena.charms[i]) add(c, () => useCharm(s, i));
  });
  options.sort((a, b) => a[0] - b[0]);
  return options.length ? options[0][1] : null;
}

/** Moves every Golden Apple into the open boons in priority order; a plan that only adds levels rests no opponent. */
function assignBoons(s: State): void {
  const held = s.arena.boons.slice();
  const rest = { ...s.arena.rest };
  for (let i = 0; i < BOONS.length; i++) while (lowerBoon(s, i));
  for (const i of PRIORITY) while (raiseBoon(s, i));
  if (held.every((n, i) => s.arena.boons[i] >= n)) s.arena.rest = rest;
}

function spend(s: State, journal: Journal): void {
  for (let next = cheapest(s); next && next(); next = cheapest(s)) journal.note(s.playedMs, "ability", `steady ${STEADY[s.arena.steady].label}, growing ${s.arena.growing}, rage ${s.arena.rage}, charms ${s.arena.charms.map(Number).join("")}`);
  assignBoons(s);
  pickRegrowth(s, s.arena.pick);
}
