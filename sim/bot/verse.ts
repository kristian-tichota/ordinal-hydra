import { FRACTAL_UPGRADES, VERSE, VERSE_UPGRADES } from "../../src/config";
import { buyFractalUpgrade, buyMachine, buyVerseIncrementy, buyVerseUpgrade, canEnterVerse, canFractalShift, enterVerse, fractalShift } from "../../src/game/verse";
import type { State } from "../../src/game/state";
import type { Journal } from "./journal";

const MAX_BUYS = 200;

/** Enters the Incrementyverse when possible and spends there greedily. */
export class VersePolicy {
  constructor(private readonly journal: Journal) {}

  /** Returns true while the main game is frozen. */
  step(s: State): boolean {
    if (!s.verse.active) {
      if (!canEnterVerse(s)) return false;
      enterVerse(s);
      this.journal.first(s.playedMs, "incrementyverse");
    }
    for (const u of VERSE_UPGRADES) buyVerseUpgrade(s, u.id);
    for (let i = 0; i < VERSE.autoFunctions.length; i++) for (let n = 0; n < MAX_BUYS && buyVerseIncrementy(s, i); n++);
    for (let i = 0; i < s.verse.engine.length; i++) for (let n = 0; n < MAX_BUYS && buyMachine(s, i); n++);
    for (let i = 0; i < FRACTAL_UPGRADES.length; i++) for (let n = 0; n < MAX_BUYS && buyFractalUpgrade(s, i); n++);
    if (canFractalShift(s) && fractalShift(s)) this.journal.first(s.playedMs, `fractal shift ${s.verse.shifts}`);
    return true;
  }
}
