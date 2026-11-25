import { ASPECTS, BROOD, GIFT, LAWS, OPPONENTS, REGROWTH, STEADY, type Style } from "../../src/config";
import { buyBrood, buyGift, buyLaw, buySteady, canDuel, duelRules, fight, gateMet, goalStrength, laurels, laurelsEarned, nextTier, ownsRung, pickRegrowth, refundAbility, strengthVs, useAspect, weighIn } from "../../src/game/arena";
import type { State } from "../../src/game/state";
import { type GiftMode, cmpStrength, strengthText } from "../../src/math/battle";
import { type Ord, cmp } from "../../src/math/ordinal";
import type { Journal } from "./journal";

/** A loadout: a regrowth rung, worn Aspects as a mask, a Gift rank, and its mode. */
interface Build {
  rung: number;
  worn: number;
  rank: number;
  mode: GiftMode;
}

const giftCost = (rank: number): number => GIFT.slice(1, rank + 1).reduce((a, g) => a + g.cost, 0);
const steadyCost = (rung: number): number => STEADY.slice(1, rung + 1).reduce((a, g) => a + g.cost, 0);

/** Returns the Laurels the abilities of a build cost when bought from nothing. */
function buildCost(b: Build): number {
  let c = b.rung < STEADY.length ? steadyCost(b.rung) : LAWS[b.rung - STEADY.length].cost;
  ASPECTS.forEach((a, i) => b.worn & (1 << i) && (c += a.cost));
  return c + giftCost(b.rank) + (b.mode === "brood" ? BROOD.cost : 0);
}

/** Lists builds whose abilities pass their gates, with the largest Gift rank a budget allows unless the rules punish Rage. */
function builds(s: State, budget: number, rageLadder: boolean): Build[] {
  const out: Build[] = [];
  const rungs = REGROWTH.map((_, i) => i).filter((i) => (i < STEADY.length ? STEADY.slice(1, i + 1).every((x) => gateMet(s, x.gate)) : gateMet(s, LAWS[i - STEADY.length].gate)));
  const charms = [0, ...ASPECTS.map((a, i) => (!a.form && gateMet(s, a.gate) ? 1 << i : 0)).filter(Boolean)];
  const form = ASPECTS.findIndex((a) => a.form);
  const worn = gateMet(s, ASPECTS[form].gate) ? [...charms, ...charms.map((m) => m | (1 << form))] : charms;
  let ranks = 0;
  while (ranks + 1 < GIFT.length && gateMet(s, GIFT[ranks + 1].gate)) ranks++;
  for (const rung of rungs) {
    for (const w of worn) {
      const base: Build = { rung, worn: w, rank: 0, mode: "rage" };
      if (buildCost(base) > budget) continue;
      const modes: GiftMode[] = gateMet(s, BROOD.gate) ? ["rage", "brood"] : ["rage"];
      for (const mode of modes) {
        let top = mode === "brood" ? 1 : 0;
        while (top + 1 <= ranks && buildCost({ ...base, rank: top + 1, mode }) <= budget) top++;
        if (buildCost({ ...base, rank: top, mode }) > budget) continue;
        if (mode === "rage" && rageLadder) for (let r = 0; r <= top; r++) out.push({ ...base, rank: r, mode });
        else out.push({ ...base, rank: top, mode: top > 0 ? mode : "rage" });
      }
    }
  }
  return out;
}

/** Evaluates a build by owning exactly its abilities, then restores the arena state. */
function trial(s: State, id: Style, b: Build): ReturnType<typeof strengthVs> {
  const a = s.arena;
  const saved = { steady: a.steady, laws: a.laws, aspects: a.aspects, gift: a.gift, brood: a.brood, pick: a.pick, worn: a.worn, giftPick: a.giftPick, giftMode: a.giftMode };
  own(s, b);
  const x = strengthVs(s, id);
  Object.assign(a, saved);
  return x;
}

/** Sets ownership to exactly the abilities of a build and wears it, without Laurel checks. */
function own(s: State, b: Build): void {
  const a = s.arena;
  a.steady = b.rung < STEADY.length ? b.rung : 0;
  a.laws = LAWS.map((_, i) => b.rung === STEADY.length + i);
  a.aspects = ASPECTS.map((_, i) => (b.worn & (1 << i)) !== 0);
  a.gift = b.rank;
  a.brood = b.mode === "brood";
  wear(s, b);
}

function wear(s: State, b: Build): void {
  const a = s.arena;
  a.pick = b.rung;
  a.worn = b.worn;
  a.giftPick = b.rank;
  a.giftMode = b.mode;
}

const owns = (s: State, b: Build): boolean => {
  const a = s.arena;
  return ownsRung(s, b.rung) && ASPECTS.every((_, i) => !(b.worn & (1 << i)) || a.aspects[i]) && a.gift >= b.rank && (b.mode === "rage" || a.brood);
};

/** Laurels still needed to own a build on top of current ownership. */
function extraCost(s: State, b: Build): number {
  const a = s.arena;
  let c = 0;
  if (b.rung < STEADY.length) c += Math.max(0, steadyCost(b.rung) - steadyCost(a.steady));
  else if (!a.laws[b.rung - STEADY.length]) c += LAWS[b.rung - STEADY.length].cost;
  ASPECTS.forEach((x, i) => b.worn & (1 << i) && !a.aspects[i] && (c += x.cost));
  c += Math.max(0, giftCost(b.rank) - giftCost(a.gift));
  if (b.mode === "brood" && !a.brood) c += BROOD.cost;
  return c;
}

/** Buys the missing abilities of a build in ladder order. */
function buyInto(s: State, b: Build): void {
  while (b.rung < STEADY.length && s.arena.steady < b.rung && buySteady(s));
  if (b.rung >= STEADY.length) buyLaw(s, b.rung - STEADY.length);
  ASPECTS.forEach((_, i) => b.worn & (1 << i) && !s.arena.aspects[i] && useAspect(s, i));
  while (s.arena.gift < b.rank && buyGift(s));
  if (b.mode === "brood" && !s.arena.brood) buyBrood(s);
  wear(s, b);
}

/** Refunds every owned ability, which rests every opponent. */
function refundAll(s: State): void {
  while (refundAbility(s, "steady"));
  while (refundAbility(s, "gift"));
  refundAbility(s, "brood");
  LAWS.forEach((_, i) => refundAbility(s, "law", i));
  ASPECTS.forEach((_, i) => refundAbility(s, "aspect", i));
}

const searched = new WeakMap<State, Map<Style, { ord: Ord | null; key: string; at: number }>>();
const RESEARCH_MS = 300_000;

/** Finds the cheapest build within the earned Laurels that wins an opponent's next tier. */
function winningBuild(s: State, id: Style): Build | null {
  const tier = nextTier(s, id)!;
  const goal = goalStrength(tier.goal);
  const rules = duelRules(s, id);
  const list = builds(s, laurelsEarned(s), Boolean(rules.hubris || rules.lull));
  let best: Build | null = null;
  let bestCost = Infinity;
  for (const b of list) {
    const c = owns(s, b) ? 0 : extraCost(s, b) <= laurels(s) ? extraCost(s, b) : 1000 + buildCost(b);
    if (c >= bestCost) continue;
    if (cmpStrength(trial(s, id, b), goal) >= 0) {
      best = b;
      bestCost = c;
    }
  }
  return best;
}

/** Equips the default naive build: Hardy or top Steady, max Rage, no Aspect. */
function equipTop(s: State): void {
  s.arena.pick = s.arena.laws[0] ? STEADY.length : s.arena.steady;
  s.arena.worn = 0;
  s.arena.giftMode = "rage";
  s.arena.giftPick = s.arena.gift;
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

function note(s: State, journal: Journal): void {
  journal.note(s.playedMs, "ability", `steady ${STEADY[s.arena.steady].label}, laws ${s.arena.laws.map(Number).join("")}, gift ${GIFT[s.arena.gift].label}${s.arena.brood ? "+B" : ""}, aspects ${s.arena.aspects.map(Number).join("")}`);
}

/** Casual play: spends Laurels on the cheapest ability and duels with the naive build. */
function casual(s: State, journal: Journal): void {
  let bought = false;
  for (let next = nextCheapBuy(s); next && next(); next = nextCheapBuy(s)) bought = true;
  if (bought) note(s, journal);
  pickRegrowth(s, s.arena.pick);
  for (const o of OPPONENTS) {
    if (!canDuel(s, o.id)) continue;
    equipTop(s);
    const tier = nextTier(s, o.id)!;
    if (cmpStrength(strengthVs(s, o.id), goalStrength(tier.goal)) < 0) continue;
    record(s, o.id, journal);
  }
}

function record(s: State, id: Style, journal: Journal): void {
  const r = fight(s, id)!;
  const perks = r.perks.length ? ` · ${r.perks.join(" ")}` : "";
  journal.note(s.playedMs, "arena", `${OPPONENTS.find((o) => o.id === id)!.name} ${r.after}${r.trimmed ? "*" : ""} (+${r.laurels}) ${buildTag(s)}: ${strengthText(r.strength)}${perks}`);
  for (const p of r.perks) journal.first(s.playedMs, `perk ${p}`);
}

/** Tuned play: for each open tier, wins with owned abilities, buys into a winning build, or respecs into one within the earned Laurels. */
function tuned(s: State, journal: Journal): void {
  let memo = searched.get(s);
  if (!memo) searched.set(s, (memo = new Map()));
  for (let progress = true; progress; ) {
    progress = false;
    for (const o of OPPONENTS) {
      if (!canDuel(s, o.id)) continue;
      const tier = nextTier(s, o.id)!;
      const w = weighIn(s, tier.cls);
      const key = `${s.arena.tiers[o.id]}|${laurelsEarned(s)}|${s.best.shifts}|${s.best.markups}|${w.base}|${w.trimmed ? 1 : 0}`;
      const last = memo.get(o.id);
      if (last && last.key === key && (w.trimmed || s.playedMs < last.at + RESEARCH_MS || (last.ord && cmp(w.ord, last.ord) <= 0))) continue;
      const b = winningBuild(s, o.id);
      if (!b) {
        memo.set(o.id, { ord: w.ord, key, at: s.playedMs });
        continue;
      }
      memo.delete(o.id);
      if (owns(s, b)) wear(s, b);
      else if (extraCost(s, b) <= laurels(s)) {
        buyInto(s, b);
        note(s, journal);
      } else {
        refundAll(s);
        buyInto(s, b);
        note(s, journal);
        continue;
      }
      record(s, o.id, journal);
      progress = true;
    }
  }
}

/** Duels each opponent whose next tier a reachable build wins. */
export function duelAll(s: State, journal: Journal, isTuned = true): void {
  if (isTuned) tuned(s, journal);
  else casual(s, journal);
}
