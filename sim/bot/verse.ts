import { FRACTAL_UPGRADES, FUNCTIONS, PORTAL_ACHIEVEMENTS, VERSE, VERSE_UPGRADES } from "../../src/config";
import { hadFunction, hasFunction } from "../../src/game/rules";
import { buyFunction, canBuyFunction, raiseSingularity } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import {
  buyFractalUpgrade,
  buyMachine,
  buyVerseUpgrade,
  canBuyMachine,
  canEnterVerse,
  portalOpen,
  canFractalShift,
  enterVerse,
  fractalShift,
  functionPrice,
  hasVerseUpgrade,
  isVerseFunction,
  orbCount,
  toggleOrb,
  toggleVerseAuto,
  verseFunctions,
  verseOrdinalLevel,
} from "../../src/game/verse";
import { topArrow } from "../../src/math/hyper";
import type { Journal } from "./journal";
import { gateReached } from "./shared";

/** Unspent Functions that keep Function 101's doubler factor above the Doubler's ×1000 cost step. */
const KEEP = 1503;
const ORDER = [81, 91, 101, 111, 113, 92, 102, 112, 114, 93, 103, 115, 121, 131, 132, 141];
const BEFORE_LOCK = ORDER.slice(0, ORDER.indexOf(VERSE.rowLock));
const DOUBLER_BOOST = 101;
const MULTIPLIER = 92;
const ORBLESS = 131;
const ORB_SPEED = 132;
const ALL_FUNCTIONS = FUNCTIONS.filter((f) => isVerseFunction(f.id)).map((f) => f.id);
const ACHIEVEMENTS = PORTAL_ACHIEVEMENTS + 1 + VERSE.achievementIncrementy.length;
const DISCOUNT = FRACTAL_UPGRADES.length - 1;
const FRACTAL_ORDER = [DISCOUNT, ...Array.from({ length: DISCOUNT }, (_, i) => i)];
const ORB_AUTO = 0;
const ORB_ODD = 1;
const ORB_EVEN = 2;

/** Plays the Incrementyverse until every achievement, upgrade, Function, and Fractal Upgrade was owned. */
export class VersePolicy {
  private done = false;
  private seen = 0;
  private top = 0;
  private readonly fractal = FRACTAL_UPGRADES.map(() => false);

  constructor(
    private readonly journal: Journal,
    private readonly clicks: number,
  ) {}

  /** True once nothing purchasable is left that the end needs. */
  get ended(): boolean {
    return this.done;
  }

  /** Returns true while the main game is frozen. */
  step(s: State): boolean {
    if (!s.verse.active) {
      if (!portalOpen(s) || s.omega.active !== 0 || !gateReached(s)) return false;
      while (raiseSingularity(s, "dm"));
      while (raiseSingularity(s, "nw"));
      if (!canEnterVerse(s)) return false;
      enterVerse(s);
      this.journal.first(s.playedMs, "incrementyverse");
    }
    this.automate(s);
    this.upgrades(s);
    this.functions(s);
    this.machines(s);
    this.fractalUpgrades(s);
    this.aim(s);
    this.shift(s);
    this.record(s);
    return true;
  }

  /** Keeps every Incrementy autobuyer on: each level raises production for good. */
  private automate(s: State): void {
    for (let i = 0; i < s.verse.auto.length; i++) if (!s.verse.auto[i]) toggleVerseAuto(s, i);
  }

  private upgrades(s: State): void {
    for (const u of VERSE_UPGRADES) if (!hasVerseUpgrade(s, u.id) && buyVerseUpgrade(s, u.id)) this.journal.first(s.playedMs, `verse upgrade ${u.id}`);
  }

  private functions(s: State): void {
    for (const id of ORDER) {
      if (hasFunction(s, id) || !canBuyFunction(s, id) || !this.worth(s, id)) continue;
      buyFunction(s, id);
      this.journal.first(s.playedMs, `function ${id}`);
    }
  }

  /** Whether Function id is worth buying now; until Function 92, unspent Functions stay above KEEP. */
  private worth(s: State, id: number): boolean {
    if (id === VERSE.rowLock) return BEFORE_LOCK.every((f) => hasFunction(s, f));
    if (id === ORBLESS) return !this.wantsOrbSpeed(s);
    if (id === MULTIPLIER || !hasFunction(s, DOUBLER_BOOST) || hasFunction(s, MULTIPLIER)) return true;
    const price = functionPrice(id);
    return price.eq(0) || verseFunctions(s).sub(price).gte(KEEP);
  }

  /** Whether this run skips Function 131, worthless without orbless Fractal Shifts, for Function 132. */
  private wantsOrbSpeed(s: State): boolean {
    const fs = s.verse.shifts;
    return !hadFunction(s, ORB_SPEED) && fs >= 2 && fs === orbCount(fs);
  }

  /** Clicks the highest affordable Fractal Engine, which also opens the next level. */
  private machines(s: State): void {
    const e = s.verse.engine;
    for (let i = e.length - 1; i >= 0; i--) {
      if (!canBuyMachine(s, i)) continue;
      for (let n = 0; n < this.clicks && buyMachine(s, i); n++);
      return;
    }
  }

  /** Raises the discount first, then every other Fractal Upgrade; none of them spends Incrementy. */
  private fractalUpgrades(s: State): void {
    for (const i of FRACTAL_ORDER) {
      while (buyFractalUpgrade(s, i));
      if (s.verse.feups[i] === 0 || this.fractal[i]) continue;
      this.fractal[i] = true;
      this.journal.first(s.playedMs, `fractal upgrade ${i + 1}`);
    }
  }

  /** Aims Energy Orbs at autobuyers until an engine runs, then at its top level's parity. */
  private aim(s: State): void {
    const v = s.verse;
    if (v.shifts < 1) return;
    let level = 0;
    for (const m of v.engine) if (!m.own.eq(0)) level = Math.max(level, m.level);
    const want = level === 0 ? ORB_AUTO : level % 2 === 1 ? ORB_ODD : ORB_EVEN;
    for (let i = 0; i < v.orbs.length; i++) if (v.orbs[i] !== (i === want)) toggleOrb(s, i);
  }

  /** Shifts as soon as allowed; Incrementy below s + 1 top arrows cannot pay 10{s+2}1000. */
  private shift(s: State): void {
    if (topArrow(s.verse.incrementy) <= s.verse.shifts || !canFractalShift(s) || this.wantsOrbSpeed(s)) return;
    fractalShift(s);
    this.journal.first(s.playedMs, `fractal shift ${s.verse.shifts}`);
  }

  private record(s: State): void {
    const a = s.records.achievements;
    for (; this.seen < a.length; this.seen++) if (a[this.seen] > PORTAL_ACHIEVEMENTS) this.journal.first(s.playedMs, `achievement ${a[this.seen]}`);
    for (const m of s.verse.engine) {
      if (m.level <= this.top || m.own.eq(0)) continue;
      this.top = m.level;
      this.journal.first(s.playedMs, `engine level ${m.level}`);
    }
    if (verseOrdinalLevel(s) > VERSE.levels[0]) this.journal.first(s.playedMs, `ordinal level ${verseOrdinalLevel(s)}`);
    if (this.done || a.length < ACHIEVEMENTS || !this.fractal.every(Boolean)) return;
    if (!VERSE_UPGRADES.every((u) => hasVerseUpgrade(s, u.id)) || !ALL_FUNCTIONS.every((id) => hadFunction(s, id))) return;
    this.done = true;
    this.journal.first(s.playedMs, "end");
  }
}
