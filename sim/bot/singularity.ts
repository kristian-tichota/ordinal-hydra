import { CORE, DARK_UPGRADES, FUNCTIONS } from "../../src/config";
import { canEnter, enterChallenge, exitChallenge, markup, maxAll } from "../../src/game/actions";
import { base, canMarkup, ordPoints, singLevel } from "../../src/game/rules";
import { buyDark, buyFunction, canRaise, darkUnlocked, getDarkManifolds, raiseSingularity, singularityUnlocked } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const EIGHT = 8;
const GROWTH = 1;
const FARM_MS = 8 * 3600e3;
const REST_MS = 30 * 60_000;
const STALLED = 3;
const FLAT_MARKUPS = 3;
const WANT_MS = 3600e3;

/** Plays the Dark layer and the Singularity, farming decrementy in Challenge 8 for Dark Manifolds. */
export class SingularityPolicy {
  private shownLevel = 1;
  private farmSince = -1;
  private restUntil = 0;
  private wantUntil = -Infinity;
  private push = { best: 0, flat: 0, idle: false };
  private high = false;

  constructor(private readonly journal: Journal) {}

  get farming(): boolean {
    return this.farmSince >= 0;
  }

  /** Asks for one farming session before the Singularity, to start within the next hour. */
  want(s: State): void {
    this.wantUntil = s.playedMs + WANT_MS;
  }

  step(s: State): void {
    if (darkUnlocked(s)) {
      s.dark.max = true;
      for (let i = 0; i < DARK_UPGRADES.length; i++) {
        if (i === GROWTH && !this.high) continue;
        while (buyDark(s, i)) this.journal.note(s.playedMs, "dark", `upgrade ${i + 1} → ${s.dark.ups[i]}`);
      }
      getDarkManifolds(s);
    }
    if (!singularityUnlocked(s)) return this.farm(s);
    while (raiseSingularity(s, "dm"));
    while (raiseSingularity(s, "nw"));
    const level = singLevel(s);
    if (level > this.shownLevel) {
      this.shownLevel = level;
      this.journal.note(s.playedMs, "singularity", `level ${level}`);
      this.journal.first(s.playedMs, `singularity ${level}`);
    }
    for (const f of FUNCTIONS) if (buyFunction(s, f.id)) this.journal.note(s.playedMs, "function", `${f.id}: ${f.text}`);
    this.farm(s);
  }

  /** Farms decrementy in Challenge 8: Marks up while the ordinal still climbs, then idles at the stalled ordinal. */
  private farm(s: State): void {
    if (this.farming) {
      if (s.challenge === EIGHT && !canRaise(s, "dm") && s.gameMs - this.farmSince < FARM_MS) {
        if (!this.push.idle) this.climb(s);
        return;
      }
      if (s.challenge === EIGHT) exitChallenge(s);
      this.journal.note(s.playedMs, "unfarm", `${s.dark.manifolds} Dark Manifolds`);
      this.farmSince = -1;
      this.restUntil = s.gameMs + REST_MS;
      s.collapse.qol.autoComplete = true;
      return;
    }
    if (!darkUnlocked(s) || s.challenge !== 0 || s.gameMs < this.restUntil || !canEnter(s, EIGHT)) return;
    if (!singularityUnlocked(s) && s.playedMs > this.wantUntil) return;
    this.wantUntil = -Infinity;
    s.collapse.qol.autoComplete = false;
    enterChallenge(s, EIGHT);
    this.farmSince = s.gameMs;
    this.push = { best: 0, flat: 0, idle: false };
    this.journal.note(s.playedMs, "farm", "decrementy in Challenge 8");
  }

  private climb(s: State): void {
    const b = base(s);
    const p = this.push;
    if (s.ord >= b ** (3 * b)) p.idle = true;
    else if (s.decrementy > STALLED && canMarkup(s)) {
      if (s.ord > p.best * 1.01) {
        p.best = s.ord;
        p.flat = 0;
      } else p.idle = ++p.flat >= FLAT_MARKUPS;
      if (!p.idle) markup(s);
    }
    if (p.idle) this.high = this.high || ordPoints(s.ord, b, s.over) >= CORE.challengeEightCapOp;
    else maxAll(s);
  }
}
