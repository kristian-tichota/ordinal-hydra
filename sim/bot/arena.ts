import { OPPONENTS, REGROWTH } from "../../src/config";
import { buyRage, buyRegrowth, buyVigor, fight, pickRegrowth } from "../../src/game/arena";
import type { State } from "../../src/game/state";
import { strengthText } from "../../src/math/battle";
import type { Journal } from "./journal";

const VIGOR_FROM_RUNG = 4;

/** Duels every opponent at every owned regrowth rung and spends Laurels. */
export function duelAll(s: State, journal: Journal): void {
  const pick = s.arena.pick;
  for (const o of OPPONENTS) {
    for (let rank = 0; rank <= s.arena.regrowth; rank++) {
      pickRegrowth(s, rank);
      const r = fight(s, o.id);
      if (!r || r.after === r.before) continue;
      const perks = r.perks.length ? ` · ${r.perks.join(" ")}` : "";
      journal.note(s.playedMs, "arena", `${o.name} ${r.after} (+${r.laurels}) r=${REGROWTH[rank].label}: ${strengthText(r.strength)}${perks}`);
      for (const p of r.perks) journal.first(s.playedMs, `perk ${p}`);
    }
  }
  pickRegrowth(s, pick);
  while (buyRegrowth(s) || buyRage(s)) journal.note(s.playedMs, "ability", `regrowth ${REGROWTH[s.arena.regrowth].label}, rage ${s.arena.rage}`);
  while (s.arena.regrowth >= VIGOR_FROM_RUNG && buyVigor(s));
}
