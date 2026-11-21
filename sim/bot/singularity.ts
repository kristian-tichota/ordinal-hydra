import { DARK_UPGRADES, FUNCTIONS } from "../../src/config";
import { canEnter, enterChallenge, exitChallenge, markup, maxAll } from "../../src/game/actions";
import { base, canMarkup, singLevel } from "../../src/game/rules";
import { buyDark, buyFunction, canRaise, darkUnlocked, getDarkManifolds, raiseSingularity, singularityUnlocked } from "../../src/game/singularity";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const EIGHT = 8;
const FARM_MS = 8 * 3600e3;
const REST_MS = 30 * 60_000;
const STALLED = 3;

/** Plays the Dark layer and the Singularity, farming decrementy in Challenge 8 for Dark Manifolds. */
export class SingularityPolicy {
  private shownLevel = 1;
  private farmSince = -1;
  private restUntil = 0;

  constructor(private readonly journal: Journal) {}

  get farming(): boolean {
    return this.farmSince >= 0;
  }

  step(s: State): void {
    if (darkUnlocked(s)) {
      s.dark.max = true;
      for (let i = 0; i < DARK_UPGRADES.length; i++) while (buyDark(s, i)) this.journal.note(s.playedMs, "dark", `upgrade ${i + 1} → ${s.dark.ups[i]}`);
      getDarkManifolds(s);
    }
    if (!singularityUnlocked(s)) return;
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

  private farm(s: State): void {
    if (this.farming) {
      if (s.challenge === EIGHT && !canRaise(s, "dm") && s.playedMs - this.farmSince < FARM_MS) {
        const b = base(s);
        const capped = s.ord >= b ** (3 * b);
        if (!capped && s.decrementy > STALLED && canMarkup(s)) markup(s);
        if (!capped) maxAll(s);
        return;
      }
      if (s.challenge === EIGHT) exitChallenge(s);
      this.journal.note(s.playedMs, "unfarm", `${s.dark.manifolds} Dark Manifolds`);
      this.farmSince = -1;
      this.restUntil = s.playedMs + REST_MS;
      s.collapse.qol.autoComplete = true;
      return;
    }
    if (!darkUnlocked(s) || s.challenge !== 0 || s.playedMs < this.restUntil || !canEnter(s, EIGHT)) return;
    s.collapse.qol.autoComplete = false;
    enterChallenge(s, EIGHT);
    this.farmSince = s.playedMs;
    this.journal.note(s.playedMs, "farm", "decrementy in Challenge 8");
  }
}
