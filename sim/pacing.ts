import { OPPONENTS, REGROWTH } from "../src/config";
import { buyUpgrade, canBoost, canManifold, manifold, maxIncrementy, canComplete, canEnter, canMaximize, completeChallenge, enterChallenge, exitChallenge, factorBoost, factorShift, markup, maxAll, maximize, refund, successor } from "../src/game/actions";
import { buyRage, buyRegrowth, buyVigor, fight, hydraNumber, hydraOrd, pickRegrowth, strengthVs } from "../src/game/arena";
import { base, boosters, canMarkup, challengeGoal, has, inChal, markupGain, psiMode, shiftAllowed, shiftCost, tier1Mult } from "../src/game/rules";
import { State, fresh } from "../src/game/state";
import { tick } from "../src/game/tick";
import { strengthText } from "../src/math/battle";
import { toText } from "../src/math/ordinal";
import { psiHtml } from "../src/math/psi";

const DT = 50;
const CLICKS_PER_SECOND = 6;
const LIMIT_HOURS = Number(process.argv[2] ?? 72);
const TABLE = process.argv[3] === "table";
const LOADOUT = [4, 8, 12, 2, 3, 1, 6, 5, 7, 11];
const LOADOUTS: Record<number, readonly number[]> = {
  3: [4, 8, 12, 1, 5, 9, 2, 3, 6, 7, 13, 11, 15],
  4: [4, 8, 12, 2, 6, 10, 1, 3, 5, 7, 11, 15, 9, 13],
  5: [4, 8, 12, 1, 5, 9, 2, 3, 6, 7, 13, 11, 15],
  6: [4, 8, 12, 2, 6, 10, 14, 1, 3, 5, 7, 11, 15, 9, 13],
  7: [4, 8, 12, 2, 6, 10, 14, 1, 5, 9, 13, 3, 7, 11, 15],
};
const STALL_MS = 15 * 60e3;
const ATTEMPT_MS = 4 * 3600e3;
const NEEDS: Record<number, readonly number[]> = { 3: [9], 4: [10], 5: [9], 6: [14], 7: [14, 5, 7] };

const clock = (ms: number) => {
  const sec = Math.floor(ms / 1000);
  return `${String(Math.floor(sec / 3600)).padStart(3)}:${String(Math.floor(sec / 60) % 60).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
};
const plain = (html: string) => html.replace(/<su[pb]>/g, "^(").replace(/<\/su[pb]>/g, ")");
const label = (s: State) => (psiMode(s) ? plain(psiHtml(s.ord)) : toText(hydraOrd(s), 4));
const log = (s: State, event: string) => console.log(`${clock(s.playedMs)}  ${event.padEnd(22)} base ${String(base(s)).padStart(2)}  ${label(s)}`);

function arenaRow(s: State): void {
  const saved = { ...s.arena };
  for (const o of OPPONENTS) {
    const cells = REGROWTH.map((_, rank) => {
      s.arena.regrowth = rank;
      s.arena.pick = rank;
      s.arena.rage = 0;
      return strengthText(strengthVs(s, o.id));
    });
    console.log(`            ${o.name.padEnd(9)} ${cells.join(" | ")}`);
  }
  Object.assign(s.arena, saved);
}

function duelAll(s: State): void {
  for (const o of OPPONENTS) {
    for (let rank = 0; rank <= s.arena.regrowth; rank++) {
      pickRegrowth(s, rank);
      const r = fight(s, o.id);
      if (!r || r.after === r.before) continue;
      const perks = r.perks.length ? `, perk ${r.perks.join(" ")}` : "";
      console.log(`${clock(s.playedMs)}  arena ${o.name} tier ${r.after} (+${r.laurels})${perks} with r=${REGROWTH[rank].label}: ${strengthText(r.strength)}`);
    }
  }
  while (buyRegrowth(s) || buyRage(s)) console.log(`${clock(s.playedMs)}  ability regrowth ${REGROWTH[s.arena.regrowth].label}, rage ${s.arena.rage}`);
  while (s.arena.regrowth >= 4 && buyVigor(s));
}

const failed = [-1, -1, -1, -1, -1, -1, -1, -1];
const attempt = { start: 0, best: 0, bestAt: 0 };
const plateau = { gain: 0, since: 0, last: 0 };
let loadout: number[] = [...LOADOUT];

function equip(s: State, list: readonly number[]): void {
  loadout = [...list];
  refund(s);
  for (const u of list) buyUpgrade(s, u);
}

function nextChallenge(s: State): void {
  Object.assign(plateau, { gain: 0, since: s.playedMs, last: 0 });
  for (let c = 1; c <= 8; c++) {
    if (!canEnter(s, c) || failed[c - 1] >= s.boosts) continue;
    equip(s, LOADOUTS[c] ?? LOADOUT);
    if (NEEDS[c] && !NEEDS[c].every((u) => has(s, u))) continue;
    enterChallenge(s, c);
    Object.assign(attempt, { start: s.playedMs, best: 0, bestAt: s.playedMs });
    log(s, `enter challenge ${c}`);
    return;
  }
  equip(s, LOADOUT);
}

function challengeStep(s: State): boolean {
  if (s.challenge === 0) return false;
  const c = s.challenge;
  if (canComplete(s)) {
    completeChallenge(s);
    log(s, `complete ${c}, now ${s.completions[c - 1]}`);
    nextChallenge(s);
    return true;
  }
  if (s.op > attempt.best) Object.assign(attempt, { best: s.op, bestAt: s.playedMs });
  if (s.playedMs - attempt.bestAt < STALL_MS && s.playedMs - attempt.start < ATTEMPT_MS) return false;
  console.log(`${clock(s.playedMs)}  fail challenge ${c}: best ${attempt.best.toExponential(2)} of ${challengeGoal(s).toExponential(2)}`);
  failed[c - 1] = s.boosts;
  exitChallenge(s);
  nextChallenge(s);
  return true;
}

function act(s: State, clicks: number): void {
  maxIncrementy(s);
  if (canManifold(s)) manifold(s);
  if (challengeStep(s)) return;
  if (s.boostUnlocked) for (const u of loadout) buyUpgrade(s, u);
  if (canBoost(s)) {
    log(s, `boost ${s.boosts + 1}`);
    duelAll(s);
    factorBoost(s);
    nextChallenge(s);
    return;
  }
  if (s.op >= shiftCost(s) && shiftAllowed(s)) {
    const first = s.shifts >= s.best.shifts && !s.boostUnlocked;
    const before = s.shifts;
    if (first) {
      log(s, `shift ${s.shifts + 1} ready, op ${s.op.toExponential(2)}`);
      console.log(`            number ${strengthText(hydraNumber(s))}`);
    }
    if (factorShift(s) && first && before === 7) log(s, "first boost");
    return;
  }
  maxAll(s);
  if (s.playedMs % 20000 < DT) duelAll(s);
  if (canMarkup(s)) {
    const gain = markupGain(s);
    const keeps = !inChal(s, 6) && s.challenge !== 8;
    if (gain > plateau.gain * 1.01) Object.assign(plateau, { gain, since: s.playedMs });
    const flat = s.playedMs - plateau.since > 5000 && gain > plateau.last;
    const ready = keeps ? gain + s.op >= shiftCost(s) || gain >= Math.max(100, s.op) : gain >= Math.max(100, 2 * plateau.last) || flat;
    if (ready || s.op >= 1e265) {
      Object.assign(plateau, { gain: 0, since: s.playedMs, last: gain });
      if (!s.markupUnlocked) log(s, "first markup");
      if (TABLE && !s.boostUnlocked && s.best.markups % 8 === 0) arenaRow(s);
      duelAll(s);
      markup(s);
      return;
    }
  }
  if (s.succAuto * tier1Mult(s) < CLICKS_PER_SECOND) {
    for (let i = 0; i < clicks; i++) if (!(canMaximize(s) && maximize(s))) successor(s, true);
  } else if (s.limAuto === 0 && canMaximize(s)) {
    maximize(s);
  }
}

const s = fresh();
let carry = 0;
let lastBoosts = 0;
while (s.playedMs < LIMIT_HOURS * 3600e3 && !s.ended) {
  tick(s, DT);
  carry += (DT / 1000) * CLICKS_PER_SECOND;
  const clicks = Math.floor(carry);
  carry -= clicks;
  act(s, clicks);
  if (s.boosts !== lastBoosts) {
    lastBoosts = s.boosts;
    console.log(`${clock(s.playedMs)}  boosts ${s.boosts}, boosters ${boosters(s)}, upgrades [${s.upgrades.join(",")}], manifolds ${s.manifolds}, iups [${s.iups.join(",")}]`);
  }
}
console.log(`${clock(s.playedMs)}  end: boosts ${s.boosts}, op ${s.op.toExponential(3)}, completions [${s.completions.join(",")}], ended ${s.ended}`);
