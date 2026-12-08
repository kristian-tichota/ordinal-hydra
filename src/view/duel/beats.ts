import Decimal from "break_eternity.js";
import { sound } from "../../audio/sound";
import { ABILITY_CUES, type Cue } from "../../config";
import { BLOW, HEADS, type Strength, strengthHtml } from "../../math/battle";
import { numText } from "../../math/magnitude";
import { type Term, cmp, nat, natSum } from "../../math/ordinal";
import { towerStepHtml } from "../../math/tower";
import { DUEL_COUNTER, reducedMotion, replayAnim } from "../anim";
import { Fronds, IDLE, SOW, SWEEP } from "../frond";
import { SWEEP_BASE } from "../frond/consts";
import { sweepEase } from "../frond/runs";
import { EXACT, clamp, clamp01 } from "../num";
import { DuelBoard } from "./board";
import { FULL, Plan, RATE_MAX, WHOLE, paceRate } from "./plan";
import { FADE, IN, OUT } from "./stage";

export const BLOWS = 0;
export const FINISH = 1;
export const HOLD = 2;
const LIFT_S = 1.2;
const DEPART: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];
const DEPART_MS = 220;
export const STAND_S = 0.4;
const HOLD_S = 1.5;
const WON_HOLD_S = 2;
const LULL_S = 0.32;
export const CUE_S = 0.3;
const PALE = 1;
const SWEEP_S = 1.25;
const RATE_TAIL = 8;
const TAIL_S = 4;
const MIN_LEFT_S = 0.25;
const GRACE_S = 0.4;
const BEATS_PER_FRAME = 6;
const SCOUT_STEPS = 240;
const SCOUT_MS = 2;
const SCOUT_TOTAL_MS = 250;
const SCOUT_BEATS = 4000;
const HOLD_FROM = 6;
const HOLD_FULL = 12;
const QUIET_S = 0.07;
const LOUD_RATE = 4;
const CLIMB = 4;
const LESSON_REST_S = 0.5;
const SOLO_MID_S = 8;
const SOLO_GROWTH = 1.45;
const SOLO_FALL_GROWTH = 1.8;
const SOLO_CLOSE_RATE = 1;
const SOLO_FALL_S = 5;
const SOLO_SLOW_ROWS = 4;
const SOLO_SLOW_FALL = 2;

/** Paces a solo duel across whole-run sweeps and single root-copy drops. */
export class SoloPace {
  private midActive = false;
  private midFrom = -1;
  private midDone = false;
  private fallActive = false;
  private fallFrom = -1;
  private midBeats = 0;
  private fallBeats = 0;
  private midPeak = 1;
  private fallPeak = 1;

  reset(): void {
    this.midActive = this.midDone = this.fallActive = false;
    this.midFrom = this.fallFrom = -1;
    this.midBeats = this.fallBeats = 0;
    this.midPeak = this.fallPeak = 1;
  }

  /** Configures plan for the next solo beat and returns its playback rate. */
  step(plan: Plan, loneCoef: number, now: number, endAt: number): number {
    const n = plan.battle.n;
    const runs = plan.runs().length;
    if (!this.midActive && runs > 1 && !(n.isFinite() && n.lte(EXACT))) this.midActive = true;
    else if (this.midActive && runs < 2) this.midDone = true;
    if (this.midDone && !this.fallActive && runs === 1 && loneCoef > 0 && plan.battle.ord[0].coef < loneCoef - 1) this.fallActive = true;
    if (this.fallActive) {
      plan.level = FULL;
      plan.most = 1;
      if (this.fallBeats++ < SOLO_SLOW_FALL) return 1;
      if (this.fallFrom < 0) this.fallFrom = now;
      const left = runs === 1 ? plan.battle.ord[0].coef : 0;
      const fallEnd = Math.min(endAt, this.fallFrom + SOLO_FALL_S);
      this.fallPeak = Math.max(this.fallPeak, Math.min(this.fallPeak * SOLO_FALL_GROWTH, paceRate(left * SWEEP_BASE, Math.max(MIN_LEFT_S, fallEnd - now), Math.max(1, fallEnd - this.fallFrom))));
      return this.fallPeak;
    }
    if (!this.midActive || this.midDone) {
      plan.level = FULL;
      return this.midDone ? SOLO_CLOSE_RATE : 1;
    }
    plan.level = WHOLE;
    if (this.midBeats++ < SOLO_SLOW_ROWS) return 1;
    if (this.midFrom < 0) this.midFrom = now;
    const end = Math.min(endAt, this.midFrom + SOLO_MID_S);
    this.midPeak = Math.max(this.midPeak, Math.min(this.midPeak * SOLO_GROWTH, paceRate((runs - 1) * SWEEP_BASE, Math.max(MIN_LEFT_S, end - now), Math.max(1, end - this.midFrom))));
    return this.midPeak;
  }
}

/** Runs duel beats at a fitting rate, resolves each, then finishes and ends the duel. */
export class DuelBeats extends DuelBoard {
  protected readonly scout = new Plan();
  protected readonly shadow = new Fronds();
  /** Whether the running beat of a lesson is that change. */
  protected lifting = false;
  /** Units of the Gift that a lesson has yet to show, and those shown. */
  protected gift = 0;
  private paid = 0;
  /** Whether the running beat is the last. */
  protected closing = false;
  protected last = 0;
  protected readonly cues: Cue[] = [];
  protected phase = BLOWS;
  protected clock = 0;
  protected wait = 0;
  protected span = 0;
  protected elapsed = 0;
  protected endAt = 0;
  /** Whether the look-ahead has ended, and whether every beat fits the time left. */
  protected judged = false;
  protected fits = false;
  /** Beat seconds of the whole duel at rate 1, and of the beats begun. */
  protected total = 0;
  protected played = 0;
  protected scoutMs = 0;
  protected scoutBeats = 0;
  protected rate = 1;
  protected refit = false;
  protected quiet = 0;
  protected beating = false;
  private struck = false;
  private flipped = false;
  protected cueIn = 0;
  protected lullIn = 0;
  /** Whether the counter falls when the opening beat of a lesson ends. */
  protected dropLate = false;
  /** Pause after the running beat of a lesson. */
  protected rest = 0;
  /** Whether the running beat counts when the blade lands. */
  protected early = false;
  /** Hydra of a lesson before Brood and the Spire apply, until its opening beat. */
  protected intro: readonly Term[] | null = null;
  protected readonly soloPace = new SoloPace();
  protected beat = 0;
  protected sweepFrom: Strength | null = null;
  protected sweepTo: Strength | null = null;
  /** Whether the duel stops after the running beat, its clock still, until released. */
  paused = false;
  /** Stops the duel once a beat matches this predicate; null never stops. */
  stopAt: ((s: Strength | null, beat: number) => boolean) | null = null;
  /** Whether the duel stands at its stopAt test until released. */
  stopped = false;
  protected target: Strength | null = null;
  protected gained = false;
  protected collapsed = false;
  protected onDone: () => void = () => undefined;
  protected rootAnim: Animation | null = null;

  /** Whether the duel still plays beats. */
  get striking(): boolean {
    return this.active && this.phase === BLOWS;
  }

  /** Whether the duel shows its final counter or has ended. */
  get settled(): boolean {
    return !this.active || this.phase === HOLD;
  }

  private get still(): boolean {
    return this.paused || this.stopped;
  }

  /** Advances consecutive duel beats continuously at the playback rate. */
  protected blows(dt: number): number {
    const fronds = this.fronds;
    if (this.beating || !this.still) this.elapsed += dt * 1000;
    this.quiet -= dt;
    this.timers(dt);
    this.look();
    if (!this.beating) {
      if (!this.still && (this.wait -= dt) <= 0) this.next();
    } else this.clock += dt * this.rate;
    for (let i = 0; this.beating; i++) {
      const t = Math.min(1, this.clock / fronds.dur);
      if (fronds.kind === SOW) this.pay(fronds.sown(t));
      if (this.sweepFrom && this.sweepTo) this.sweepTick(t);
      if (!this.struck && t >= fronds.hit && fronds.kind !== IDLE) {
        this.struck = true;
        this.tokenPulse = 1;
        if (this.quiet <= 0) {
          this.quiet = QUIET_S;
          if (!this.solo) sound.play("strike", fronds.cutX, 0, fronds.kind >= SWEEP ? 0.97 : 0.91);
          sound.play("cut", fronds.cutX, this.plan.pitch);
        }
      }
      if (!this.flipped && t >= (this.early ? fronds.hit : fronds.flip)) {
        this.flipped = true;
        this.resolve();
      }
      if (this.clock < fronds.dur) break;
      if (this.sweepTo) {
        const html = this.countHtml(this.sweepTo);
        if (html !== this.live) this.setLive(html);
        this.sweepFrom = this.sweepTo = null;
      }
      this.lifting = false;
      if (this.closing) this.intro = null;
      if (this.closing && this.dropLate) {
        this.dropLate = false;
        this.fall();
      }
      if (this.plan.over || this.collapsed || this.closing) {
        this.beating = false;
        this.plan.still(fronds);
        this.finish();
        return 0;
      }
      if (this.dropLate && !this.intro) {
        this.dropLate = false;
        this.fall();
      }
      if (this.rest > 0 || this.still) {
        this.wait = this.rest;
        this.rest = 0;
        this.beating = false;
        if (this.intro) fronds.rest(this.intro);
        else this.plan.still(fronds);
        break;
      }
      this.next(i < BEATS_PER_FRAME ? this.clock - fronds.dur : 0);
    }
    if (this.refit) {
      this.refit = false;
      this.fit();
    }
    return this.beating && fronds.dur > 0 ? Math.min(1, this.clock / fronds.dur) : 0;
  }

  /** Updates the solo counter in real time as a swept row drains. */
  private sweepTick(t: number): void {
    const html = towerStepHtml(this.sweepFrom!, this.sweepTo!, sweepEase(clamp((t - 0.02) / 0.94, 0, 1)));
    if (!html || html === this.live) return;
    this.live = html;
    this.write(html);
  }

  /** Plays the opening cues in turn and lets a lulled counter fall. */
  private timers(dt: number): void {
    if (this.cues.length > 0 && (this.cueIn -= dt) <= 0) {
      sound.play(this.cues.shift()!);
      this.cueIn = CUE_S;
    }
    if (this.dropIn > 0 && (this.dropIn -= dt) <= 0) this.fall();
    if (this.lullIn > 0 && (this.lullIn -= dt) <= 0) this.lulled();
  }

  /** Looks ahead through the duel until it ends or cannot fit the time left. */
  private look(): void {
    if (this.judged) return;
    const horizon = RATE_MAX * (this.endAt - this.elapsed / 1000 - Math.max(0, this.wait));
    const from = performance.now();
    for (let i = 0; i < SCOUT_STEPS && !this.judged; i++) {
      if (!this.scout.step(this.shadow)) {
        this.judged = true;
        this.fits = this.total <= horizon;
      } else if ((this.total += this.shadow.dur) > horizon || ++this.scoutBeats > SCOUT_BEATS) this.judged = true;
      if ((i & 3) === 3 && performance.now() - from > SCOUT_MS) break;
    }
    this.scoutMs += performance.now() - from;
    if (this.scoutMs > SCOUT_TOTAL_MS) this.judged = true;
  }

  /** Advances the battle by one beat and starts its motion. */
  private next(carry = 0): void {
    const plan = this.plan;
    const fronds = this.fronds;
    if (this.intro) return this.open(this.intro, carry);
    const left = Math.max(this.endAt - this.elapsed / 1000, MIN_LEFT_S);
    const rest = this.total - this.played;
    if (this.fits && rest > left * RATE_MAX * 2) this.fits = false;
    let group = 1;
    const climb = 1 + (RATE_MAX - 1) * Math.min(1, this.elapsed / 1000 / Math.max(1, this.endAt - TAIL_S));
    this.rate = this.fits ? paceRate(rest, left, this.endAt) : this.judged ? climb : Math.min(climb, paceRate(rest, left, this.endAt));
    if (this.solo) this.pace();
    else if (this.judged && !this.fits) {
      const tail = (plan.cost() * SWEEP_S) / RATE_TAIL;
      plan.level = left <= Math.min(TAIL_S, tail) ? WHOLE : FULL;
      if (plan.level === WHOLE) {
        group = Math.max(1, Math.ceil(tail / left));
        this.rate = Math.max(1, (RATE_TAIL * tail) / group / left);
      }
    }
    if (this.lesson) fronds.armed = true;
    const beforeStrength = this.solo ? this.strength() : null;
    this.sweepFrom = this.sweepTo = null;
    if (this.endAt - this.elapsed / 1000 < -GRACE_S || !plan.step(fronds, group)) return this.finish();
    if (this.solo && fronds.kind === SWEEP && this.rate < 3 && beforeStrength) {
      const afterStrength = this.strength();
      if (afterStrength && towerStepHtml(beforeStrength, afterStrength, 0.5) !== null) {
        this.sweepFrom = beforeStrength;
        this.sweepTo = afterStrength;
      }
    }
    this.early = this.lesson && Boolean(plan.battle.collapsed);
    if (this.early) fronds.armed = true;
    if (plan.battle.collapsed) this.rate = 1;
    this.played += fronds.dur;
    fronds.hold = clamp01((this.rate - HOLD_FROM) / (HOLD_FULL - HOLD_FROM));
    if (plan.won) this.finalHtml = this.countHtml(plan.won);
    this.refit = true;
    this.beating = true;
    this.clock = carry;
    this.struck = false;
    this.flipped = false;
  }

  /** Paces a solo duel: whole runs, then single root copies, fall faster and faster. */
  private pace(): void {
    this.rate = this.soloPace.step(this.plan, this.lone?.coef ?? 0, this.elapsed / 1000, this.endAt);
  }

  /** Plays a lesson opening: the Gift as root heads, then the Spire lift. */
  private open(shown: readonly Term[], carry: number): void {
    const fronds = this.fronds;
    const f = this.fighter;
    fronds.armed = false;
    if (this.gift > 0) {
      const grown = natSum(shown, nat(this.gift));
      const box = this.ui.duel.count.getBoundingClientRect();
      fronds.sow(shown, grown, box.left + box.width / 2, box.bottom - box.height * 0.3);
      this.gift = 0;
      this.paid = 0;
      this.intro = cmp(grown, f.ord) === 0 ? null : grown;
    } else {
      this.trace(this.here, 0);
      fronds.rest(this.plan.runs());
      fronds.poise();
      fronds.dur = LIFT_S;
      this.trace(this.there, 0);
      this.muster.set(this.here, this.there, true);
      this.lifting = true;
      this.intro = null;
    }
    this.rest = LESSON_REST_S;
    this.refit = true;
    this.beating = true;
    this.clock = carry;
    this.struck = true;
    this.flipped = true;
  }

  /** Shows the counter after k units of the Gift have left it. */
  private pay(k: number): void {
    if (k === this.paid) return;
    this.paid = k;
    const html = numText(this.fighter.rawN0 + this.fighter.brood - k);
    this.live = html;
    this.write(html);
    this.countAnim = replayAnim(this.ui.duel.count, this.countAnim, DUEL_COUNTER.tick, DUEL_COUNTER.tickMs);
  }

  /** Counts the beat that landed and sounds the rules it set off. */
  private resolve(): void {
    const plan = this.plan;
    const before = plan.from!;
    const after = plan.battle;
    if (this.lesson) this.mark(before, after);
    if (after.collapsed) {
      this.collapsed = true;
      this.pale = PALE;
      this.count(new Decimal(0));
      return;
    }
    const rested = before.mark !== null && after.mark === null;
    const gained = new Decimal(after.gain).sub(before.gain);
    const neckDone = this.rules.lull ? gained.gt(0) && (rested || plan.kind !== HEADS) : plan.clean && plan.kind !== HEADS;
    const quiet = plan.reached || this.rate > LOUD_RATE;
    const lone = this.lesson && Boolean(this.rules.lull) && !before.mark && !after.mark && gained.gt(0);
    this.beat++;
    const liveSweep = this.sweepFrom !== null && this.sweepTo !== null;
    const s = this.count(rested || lone ? gained.add(this.n0) : null, liveSweep);
    if (this.stopAt?.(s, this.beat)) {
      this.stopAt = null;
      this.stopped = true;
    }
    if (quiet) return;
    if (this.fronds.kind >= SWEEP) sound.play("count", this.fronds.cutX);
    if (this.rules.torch && plan.stumped && plan.single && plan.kind === BLOW) sound.play(ABILITY_CUES.torch, this.fronds.cutX);
    if (this.rules.lull && (neckDone || lone)) {
      this.lullIn = LULL_S;
      if (this.lesson) this.rest = LESSON_REST_S;
    }
    if (this.rules.blood && after.regrew > 0) sound.play(ABILITY_CUES.blood);
  }

  /** Lets the counter fall back to its start under the lull cue. */
  private lulled(): void {
    this.lullIn = 0;
    sound.play(ABILITY_CUES.lull);
    this.fall();
  }

  /** Ends the beats: the hydra stands at the goal it reached, or drains whole. */
  protected finish(): void {
    const duel = this.ui.duel;
    const fronds = this.fronds;
    const plan = this.plan;
    duel.end.hidden = true;
    this.lullIn = 0;
    this.cues.length = 0;
    this.beating = false;
    this.closing = false;
    this.sweepFrom = this.sweepTo = null;
    const before = plan.battle;
    const shown = plan.runs();
    if (this.target && !plan.reached && !this.collapsed) {
      plan.forward();
      plan.pose(fronds);
      if (plan.reached) this.count(null);
    }
    const rest = plan.runs();
    const stands = plan.reached || rest.length === 0;
    this.sum = "";
    duel.total.textContent = "";
    duel.count.classList.remove("frozen");
    fronds.armed = false;
    fronds.hold = 0;
    if (this.shift === IN) {
      this.bake();
      this.shifted = 0;
      this.fromView = false;
      this.lifted = false;
      this.aimS = NaN;
      if (stands) plan.still(fronds);
      else fronds.empty();
    } else if (plan.reached && plan.battle !== before) {
      fronds.trunkFrom = fronds.trunkTo = 0;
      fronds.morph(shown, rest);
    } else if (!stands) {
      fronds.armed = true;
      plan.raze(fronds);
    } else plan.still(fronds);
    this.fit();
    this.phase = FINISH;
    this.clock = 0;
    this.span = fronds.kind === IDLE ? STAND_S : fronds.dur;
    if (plan.reached) this.reachCount = this.goalAt;
    this.climbFrom = this.goalAt;
  }

  /** Climbs the counter through the passed goals while the hydra drains, then shows the result. */
  protected finishing(dt: number): number {
    const duel = this.ui.duel;
    this.clock += dt;
    const t = Math.min(1, this.clock / this.span);
    const steps = Math.min(CLIMB, this.reachCount - this.climbFrom);
    const step = Math.min(steps, Math.floor(t * (steps + 1)));
    const until = this.climbFrom + Math.ceil((step * (this.reachCount - this.climbFrom)) / Math.max(1, steps));
    if (this.goalAt < until) {
      this.setLive(strengthHtml(this.goals[until - 1]));
      this.pass(this.goals[until - 1]);
    }
    if (t < 1) return t;
    this.phase = HOLD;
    this.clock = 0;
    this.span = this.plan.reached ? WON_HOLD_S : HOLD_S;
    this.write(this.solo ? this.finalHtml : `Σ ${this.finalHtml}`);
    const lost = !this.gained && !this.lesson && !this.solo;
    duel.count.classList.toggle("lost", lost);
    this.countAnim = replayAnim(duel.count, this.countAnim, DUEL_COUNTER.bump, DUEL_COUNTER.bumpMs);
    if (this.gained) duel.goal.classList.add("won");
    duel.verdict.innerHTML = this.verdict;
    if (lost) sound.play("miss");
    return 1;
  }

  protected holding(dt: number): number {
    if (!this.still) this.clock += dt;
    if (this.clock >= this.span) this.end();
    return 1;
  }

  /** Ends the duel; the hydra changes back, or fades when fast. */
  protected end(fast = false): void {
    const root = this.ui.duel.root;
    this.active = false;
    this.ui.duel.end.hidden = true;
    this.rootAnim?.cancel();
    this.rootAnim = fast || reducedMotion() ? null : root.animate(DEPART, DEPART_MS);
    if (this.rootAnim) this.rootAnim.onfinish = () => (root.hidden = true);
    else root.hidden = true;
    this.flying = false;
    if (fast) {
      this.shift = FADE;
      this.held = false;
    } else {
      if (this.shift === IN || this.lifting) this.bake();
      else this.trace(this.here, this.last);
      this.shift = OUT;
      this.aimed = false;
    }
    this.lifting = false;
    this.shifted = 0;
    this.onDone();
  }
}
