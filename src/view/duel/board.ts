import Decimal from "break_eternity.js";
import { sound } from "../../audio/sound";
import type { TierSpec } from "../../config";
import { goalStrength } from "../../game/arena";
import { type Battle, type Fighter, type Rules, type Strength, bloodDrain, cmpStrength, shown, strengthHtml, tally } from "../../math/battle";
import { bigText, numText } from "../../math/magnitude";
import { towerHtml } from "../../math/tower";
import { type Ord, cmp, isSucc, isZero } from "../../math/ordinal";
import { DUEL_COUNTER as PULSE, replayAnim } from "../anim";
import { Plan } from "./plan";
import { DuelStage } from "./stage";
import { formulaHtml } from "../../ui/tex";

const MARK_RISE = 62;
const MARK_BAND = 70;
const MARK_LEFT = 80;
const MARK_RIGHT = 170;

/** The duel counter, its score line, the goal ladder, and the labels of lesson cuts. */
export class DuelBoard extends DuelStage {
  protected readonly plan = new Plan();
  protected dropIn = 0;
  protected sumShown = true;
  protected fighter: Fighter = { ord: [], term: null, label: "", n0: 0, rawN0: 0, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
  protected n0 = 0;
  protected prevLiveN = 0;
  protected goals: Strength[] = [];
  protected won: boolean[] = [];
  protected goalAt = 0;
  protected reachCount = 0;
  protected climbFrom = 0;
  protected rules: Rules = {};
  protected live = "";
  protected sum = "";
  protected finalHtml = "";
  protected verdict = "";
  protected countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;
  /** Root run of a solo duel when it first stood alone: its exponent, copies, and counter. */
  protected lone: { exp: Ord; coef: number; n: Decimal } | null = null;

  protected ladderGoals(tiers: readonly TierSpec[], from: number, to: number): void {
    const start: Strength = { kind: "num", mag: new Decimal(this.n0) };
    tiers.forEach((tier, i) => {
      const goal = goalStrength(tier.goal);
      if (cmpStrength(goal, start) <= 0) return;
      this.goals.push(goal);
      this.won.push(i >= from && i < to);
    });
  }

  /** Labels the cut of a lesson beat with its effect on counter and neck. */
  protected mark(before: Battle, after: Battle): void {
    const top = before.ord[this.fighter.canopy ? 0 : before.ord.length - 1];
    if (!top) return;
    const up = shown(after, this.rules, this.n0).sub(shown(before, this.rules, this.n0)).toNumber();
    const neck = !isZero(top.exp);
    const seared = neck && Boolean(this.rules.torch) && isSucc(top.exp);
    const copies = seared ? 1 : this.plan.regrown(before);
    const drain = this.rules.blood && neck && !seared ? bloodDrain(copies) : 0;
    let html = after.collapsed || up <= 0 ? "" : `<b class="gain">+${up}</b>`;
    if (neck && !after.collapsed) html += `<b>×${copies}</b>`;
    if (drain > 0) html += `<b class="loss">−${drain}</b>`;
    const v = this.ui.viewport();
    const y = Math.max(this.fronds.cutY, this.stageTop + MARK_RISE);
    const banded = y - MARK_RISE < this.stageTop + MARK_BAND;
    const x = banded ? Math.max(v.x + MARK_LEFT, Math.min(v.x + v.w - MARK_RIGHT, this.fronds.cutX)) : this.fronds.cutX;
    this.ui.duel.mark(x, y, html);
  }

  /** Shows the counter falling to the value the duel starts from. */
  protected fall(): void {
    this.dropIn = 0;
    if (!this.sumShown) {
      this.sumShown = true;
      if (this.rules.lull || this.rules.blood) this.ui.duel.total.textContent = `Score ${numText(this.n0)}`;
    }
    const html = numText(this.n0);
    if (html === this.live) return;
    this.live = html;
    this.write(html);
    this.countAnim = replayAnim(this.ui.duel.count, this.countAnim, PULSE.fall, PULSE.fallMs);
  }

  /** Returns a count as text, or in a solo duel as a picture of powers of ten. */
  protected countHtml(s: Strength): string {
    return this.solo ? towerHtml(s) : strengthHtml(s);
  }

  protected strength(): Strength | null {
    const b = this.plan.battle;
    return (this.solo && this.layered(b)) || tally(this.rules, this.fighter, b);
  }

  /** Returns a solo count past exact counters once two copies of the lone root run fell: H of the fallen copies at the counter it began with. */
  private layered(b: Battle): Strength | null {
    if (b.ord.length !== 1 || b.collapsed) return null;
    const [t] = b.ord;
    if (!this.lone) {
      if (t.coef > 1) this.lone = { exp: t.exp, coef: t.coef, n: b.n };
      return null;
    }
    const gone = this.lone.coef - t.coef;
    if (gone < 2 || cmp(t.exp, this.lone.exp) !== 0 || b.n.isFinite()) return null;
    return { kind: "fgh", index: [{ exp: t.exp, coef: gone }], arg: this.lone.n, approx: true };
  }

  protected setLive(html: string, dropped = false): void {
    this.ui.duel.count.classList.remove("frozen");
    this.live = html;
    this.write(html);
    this.countAnim = replayAnim(this.ui.duel.count, this.countAnim, dropped ? PULSE.fall : PULSE.tick, dropped ? PULSE.fallMs : PULSE.tickMs);
  }

  private setSum(html: string): void {
    this.sum = html;
    this.ui.duel.total.innerHTML = `Score ${formulaHtml(html)}`;
    this.totalAnim = replayAnim(this.ui.duel.total, this.totalAnim, PULSE.tick, PULSE.tickMs);
  }

  protected write(html: string): void {
    const el = this.ui.duel.count;
    el.style.fontSize = "";
    el.innerHTML = html.replace(/^(Score )?([\s\S]*)$/, (_, lead: string | undefined, rest: string) => (lead ?? "") + formulaHtml(rest));
    const width = Math.max(el.offsetWidth, el.scrollWidth);
    if (width > this.room && this.room > 0) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * this.room) / width}px`;
    if (this.solo) this.fit();
  }

  /** Shows the counter, or a given peak, and returns the count. */
  protected count(peak: Decimal | null, silent = false): Strength | null {
    const s = this.strength();
    const html = s ? this.countHtml(s) : "…";
    const state = this.plan.battle;
    const split = Boolean(this.rules.lull || this.rules.blood);
    const curVal = peak ?? new Decimal(this.rules.lull && !state.mark ? this.n0 : state.n);
    const curNum = curVal.isFinite() ? curVal.toNumber() : Infinity;
    const dropped = Boolean(this.rules.blood && curNum < this.prevLiveN);
    this.prevLiveN = curNum;
    const live = !split ? html : curVal.isFinite() ? bigText(curVal) : this.live;
    const moved = html !== (split ? this.sum || numText(this.n0) : this.live);
    if (!silent && live !== this.live) this.setLive(live, dropped);
    if (!silent && split && moved) this.setSum(html);
    if (s) this.pass(s);
    return s;
  }

  protected pass(s: Strength): void {
    const from = this.goalAt;
    let fresh = false;
    for (; this.goalAt < this.goals.length && cmpStrength(s, this.goals[this.goalAt]) >= 0; this.goalAt++) fresh ||= this.won[this.goalAt];
    if (this.goalAt === from) return;
    if (fresh) this.ui.duel.goal.classList.add("won");
    sound.play(fresh ? "win" : "goal");
    if (this.sum) this.totalAnim = replayAnim(this.ui.duel.total, this.totalAnim, PULSE.bump, PULSE.bumpMs);
    else this.countAnim = replayAnim(this.ui.duel.count, this.countAnim, PULSE.bump, PULSE.bumpMs);
  }
}
