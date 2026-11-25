import { ASPECTS, BROOD, GIFT, LAWS, OPPONENTS, REGROWTH, STEADY, type Style } from "../../src/config";
import { buyBrood, buyGift, buyLaw, buySteady, canDuel, duelRules, fight, gateMet, goalStrength, ownsRung, pickRegrowth, strengthVs, useAspect } from "../../src/game/arena";
import { base, psiMode } from "../../src/game/rules";
import type { State } from "../../src/game/state";
import { type GiftMode, type Strength, cmpStrength, strengthText } from "../../src/math/battle";
import type { Journal } from "./journal";

const failedCache = new WeakMap<State, Map<Style, string>>();

/** Evaluates owned builds against an opponent and equips the strongest one. */
function equipBest(s: State, id: Style): Strength {
  let best: Strength | null = null;
  let pick = s.arena.pick;
  let worn = s.arena.worn;
  let giftPick = s.arena.giftPick;
  let giftMode: GiftMode = s.arena.giftMode;
  const rules = duelRules(s, id);
  const regrowthOpts: number[] = [];
  if (rules.blood) {
    for (let r = 0; r <= s.arena.steady; r++) if (r <= 2 || r === s.arena.steady) regrowthOpts.push(r);
  } else {
    regrowthOpts.push(s.arena.steady);
  }
  for (let i = 0; i < LAWS.length; i++) if (s.arena.laws[i]) regrowthOpts.push(STEADY.length + i);
  const aspectOpts: number[] = [0];
  const forms = ASPECTS.map((x, i) => (x.form && s.arena.aspects[i] ? 1 << i : 0)).reduce((a, b) => a | b, 0);
  for (let i = 0; i < ASPECTS.length; i++) {
    if (!s.arena.aspects[i] || ASPECTS[i].form) continue;
    if (ASPECTS[i].id === "aegis" && rules.volley) continue;
    aspectOpts.push(1 << i);
  }
  if (forms) for (const m of aspectOpts.slice()) aspectOpts.push(m | forms);
  const giftOpts: [GiftMode, number][] = [];
  if (s.arena.gift === 0 || rules.hubris || rules.lull) giftOpts.push(["rage", 0]);
  if (s.arena.gift > 0) {
    if (!rules.lull) giftOpts.push(["rage", s.arena.gift]);
    if (s.arena.brood) giftOpts.push(["brood", s.arena.gift]);
  }
  for (const r of regrowthOpts) {
    for (const a of aspectOpts) {
      for (const [mode, rank] of giftOpts) {
        s.arena.pick = r;
        s.arena.worn = a;
        s.arena.giftMode = mode;
        s.arena.giftPick = rank;
        const x = strengthVs(s, id);
        if (!best || cmpStrength(x, best) > 0) {
          best = x;
          pick = r;
          worn = a;
          giftMode = mode;
          giftPick = rank;
        }
      }
    }
  }
  s.arena.pick = pick;
  s.arena.worn = worn;
  s.arena.giftMode = giftMode;
  s.arena.giftPick = giftPick;
  return best!;
}

/** Equips the default naive build: Hardy or top Steady, max Rage, no Aspect. */
function equipTop(s: State, id: Style): Strength {
  s.arena.pick = s.arena.laws[0] ? STEADY.length : s.arena.steady;
  s.arena.worn = 0;
  s.arena.giftMode = "rage";
  s.arena.giftPick = s.arena.gift;
  return strengthVs(s, id);
}

function buildTag(s: State): string {
  const parts = [`r=${REGROWTH[s.arena.pick].label}`];
  ASPECTS.forEach((x, i) => s.arena.worn & (1 << i) && parts.push(x.name));
  if (s.arena.giftPick > 0) parts.push(`${GIFT[s.arena.giftPick].label}${s.arena.giftMode === "brood" ? "B" : "R"}`);
  return parts.join("+");
}

interface BuyOption {
  priority: number;
  cost: number;
  act: () => boolean;
}

const BUY_PLAN: readonly { kind: "steady" | "law" | "gift" | "brood" | "aspect"; index: number }[] = [
  { kind: "steady", index: 1 },
  { kind: "gift", index: 1 },
  { kind: "steady", index: 2 },
  { kind: "gift", index: 2 },
  { kind: "law", index: 0 },
  { kind: "aspect", index: 0 },
  { kind: "brood", index: 0 },
  { kind: "gift", index: 3 },
  { kind: "aspect", index: 1 },
  { kind: "law", index: 1 },
  { kind: "aspect", index: 2 },
  { kind: "steady", index: 3 },
  { kind: "gift", index: 4 },
  { kind: "gift", index: 5 },
  { kind: "gift", index: 6 },
  { kind: "gift", index: 7 },
];

function nextSmartBuy(s: State): (() => boolean) | null {
  for (const step of BUY_PLAN) {
    if (step.kind === "steady" && s.arena.steady + 1 === step.index && gateMet(s, STEADY[step.index].gate)) return () => buySteady(s);
    if (step.kind === "gift" && s.arena.gift + 1 === step.index && gateMet(s, GIFT[step.index].gate)) return () => buyGift(s);
    if (step.kind === "law" && !s.arena.laws[step.index] && gateMet(s, LAWS[step.index].gate)) return () => buyLaw(s, step.index);
    if (step.kind === "brood" && !s.arena.brood && gateMet(s, BROOD.gate)) return () => buyBrood(s);
    if (step.kind === "aspect" && !s.arena.aspects[step.index] && gateMet(s, ASPECTS[step.index].gate)) return () => useAspect(s, step.index);
  }
  return null;
}

function nextCheapBuy(s: State): (() => boolean) | null {
  const options: BuyOption[] = [];
  const add = (step: { cost: number; gate: Parameters<typeof gateMet>[1] } | undefined, priority: number, act: () => boolean): void => {
    if (step && gateMet(s, step.gate)) options.push({ priority, cost: step.cost, act });
  };
  add(STEADY[s.arena.steady + 1], 0, () => buySteady(s));
  add(GIFT[s.arena.gift + 1], 1, () => buyGift(s));
  LAWS.forEach((l, i) => {
    if (!s.arena.laws[i]) add(l, 2 + i, () => buyLaw(s, i));
  });
  if (!s.arena.brood) add(BROOD, 4, () => buyBrood(s));
  ASPECTS.forEach((a, i) => {
    if (!s.arena.aspects[i]) add(a, 5 + i, () => useAspect(s, i));
  });
  options.sort((a, b) => a.cost - b.cost || a.priority - b.priority);
  return options.length ? options[0].act : null;
}

function spend(s: State, journal: Journal, tuned: boolean): boolean {
  let bought = false;
  const pickNext = tuned ? nextSmartBuy : nextCheapBuy;
  for (let next = pickNext(s); next && next(); next = pickNext(s)) {
    bought = true;
    journal.note(
      s.playedMs,
      "ability",
      `steady ${STEADY[s.arena.steady].label}, laws ${s.arena.laws.map(Number).join("")}, gift ${GIFT[s.arena.gift].label}${s.arena.brood ? "+B" : ""}, aspects ${s.arena.aspects.map(Number).join("")}`,
    );
  }
  pickRegrowth(s, s.arena.pick);
  return bought;
}

/** Duels each opponent when its loadout wins a tier, then spends Laurels. */
export function duelAll(s: State, journal: Journal, tuned = true): void {
  const pick = s.arena.pick;
  const worn = s.arena.worn;
  const giftPick = s.arena.giftPick;
  const giftMode = s.arena.giftMode;
  const psi = psiMode(s);
  let cache = failedCache.get(s);
  if (!cache) failedCache.set(s, (cache = new Map()));
  for (let pass = 0; pass < 4; pass++) {
    const abKey = `${tuned ? 1 : 0}|${s.ord}|${s.over}|${base(s)}|${psi ? 1 : 0}|${s.arena.steady}|${s.arena.laws.map(Number).join("")}|${s.arena.gift}|${Number(s.arena.brood)}|${s.arena.aspects.map(Number).join("")}`;
    for (const o of OPPONENTS) {
      for (;;) {
        if (!canDuel(s, o.id)) break;
        const goals = [o.tiers[s.arena.tiers[o.id]], psi ? o.psiTiers[s.arena.psiTiers[o.id]] : undefined].filter((g) => g !== undefined);
        if (goals.length === 0) break;
        const key = `${abKey}|${s.arena.tiers[o.id]}|${s.arena.psiTiers[o.id]}`;
        if (cache.get(o.id) === key) break;
        const x = (tuned ? equipBest : equipTop)(s, o.id);
        if (goals.every((g) => cmpStrength(x, goalStrength(g.goal)) < 0)) {
          cache.set(o.id, key);
          break;
        }
        cache.delete(o.id);
        const r = fight(s, o.id)!;
        const perks = r.perks.length ? ` · ${r.perks.join(" ")}` : "";
        journal.note(s.playedMs, "arena", `${o.name} ${r.after}${r.psiAfter ? ` ψ${r.psiAfter}` : ""} (+${r.laurels}) ${buildTag(s)}: ${strengthText(r.strength)}${perks}`);
        for (const p of r.perks) journal.first(s.playedMs, `perk ${p}`);
        if (r.after === r.before && r.psiAfter === r.psiBefore) break;
      }
    }
    if (!spend(s, journal, tuned)) break;
  }
  s.arena.pick = ownsRung(s, pick) ? pick : s.arena.pick;
  s.arena.worn = worn;
  s.arena.giftPick = Math.min(giftPick, s.arena.gift);
  s.arena.giftMode = s.arena.brood ? giftMode : "rage";
}
