import { OPPONENTS, REGROWTH } from "../src/config";
import { buyUpgrade, canBoost, canMaximize, factorBoost, factorShift, markup, maxAll, maximize, successor } from "../src/game/actions";
import { buyRage, buyRegrowth, buyVigor, fight, hydraNumber, hydraOrd, pickRegrowth, strengthVs } from "../src/game/arena";
import { base, boosters, canMarkup, markupGain, psiMode, shiftAllowed, shiftCost, tier1Mult } from "../src/game/rules";
import { State, fresh } from "../src/game/state";
import { tick } from "../src/game/tick";
import { strengthText } from "../src/math/battle";
import { toText } from "../src/math/ordinal";
import { psiHtml } from "../src/math/psi";

const DT = 50;
const CLICKS_PER_SECOND = 6;
const LIMIT_HOURS = Number(process.argv[2] ?? 72);
const TABLE = process.argv[3] === "table";
const UPGRADE_ORDER = [2, 3, 1, 6, 5, 4, 7, 11];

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

function act(s: State, clicks: number): void {
  if (s.boostUnlocked) for (const u of UPGRADE_ORDER) buyUpgrade(s, u);
  if (canBoost(s)) {
    log(s, `boost ${s.boosts + 1}`);
    duelAll(s);
    factorBoost(s);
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
    if (gain + s.op >= shiftCost(s) || gain >= Math.max(100, s.op) || s.op >= 1e265) {
      if (!s.markupUnlocked) log(s, "first markup");
      if (TABLE && !s.boostUnlocked && s.best.markups % 8 === 0) arenaRow(s);
      duelAll(s);
      markup(s);
      maxAll(s);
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
    console.log(`${clock(s.playedMs)}  boosts ${s.boosts}, boosters ${boosters(s)}, upgrades [${s.upgrades.join(",")}]`);
  }
}
console.log(`${clock(s.playedMs)}  end: boosts ${s.boosts}, op ${s.op.toExponential(3)}, ended ${s.ended}`);
