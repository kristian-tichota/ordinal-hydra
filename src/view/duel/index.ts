import Decimal from "break_eternity.js";
import type { Container } from "pixi.js";
import { ABILITY_CUES, type OpponentSpec, PERKS, ROLE, type RuleId, VIEW, opponentSigns } from "../../config";
import { type DuelResult, goalStrength, opponent } from "../../game/arena";
import { type Battle, cmpStrength, seek } from "../../math/battle";
import { numText } from "../../math/magnitude";
import { cmp, isZero } from "../../math/ordinal";
import { ICON, goalHtml, prose, rewardHtml } from "../../ui/format";
import { formulaHtml } from "../../ui/tex";
import { replayAnim } from "../anim";
import { SOW, WILT } from "../frond";
import type { HydraView } from "../hydra";
import { approach } from "../num";
import { WASH_W } from "../palette";
import type { Textures } from "../textures";
import { BLOWS, CUE_S, DuelBeats, FINISH, HOLD, STAND_S } from "./beats";
import { COUNT_PAD, type DuelUi, ENTER_S, FADE, IN, OUT } from "./stage";

/** Header lines of a lesson: its name and the rule it shows. */
export interface LessonCaption {
  who: string;
  text: string;
}

const RULES: readonly RuleId[] = ["hubris", "blood", "lull", "volley"];
const LEAD_S = 1.15;
const WILT_RATE = 3;
const CLOSE_RATE = 3;
const ARRIVE: Keyframe[] = [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }];
const FIT_W_S = 5;
const PULSE_W = 9;
const CLEAR_S = 1.9;
const HURRY_S = 3.5;
const LESSON_MAX_S = 600;
const LESSON_BEATS = 64;
const LESSON_LEAD_S = 1.3;
const DROP_LEAD_S = 0.6;

/** Plays a resolved Arena duel as a frond hydra on its own layer. */
export class DuelShow extends DuelBeats {
  private hurried = false;

  constructor(view: HydraView, tex: Textures, ui: DuelUi, parent: Container) {
    super(view, tex, ui, parent);
    ui.duel.end.addEventListener("click", () => this.skip());
  }

  /** Starts a duel; a lesson plays every cut at the base rate under its caption. */
  start(result: DuelResult, onDone: () => void, lesson: LessonCaption | null = null): void {
    this.begin(result, onDone, lesson, 0);
  }

  /** Starts a duel without an opponent whose beats end within the given seconds. */
  play(result: DuelResult, seconds: number, onDone: () => void): void {
    this.begin(result, onDone, null, seconds);
  }

  /** Ends the playback and hides it at once, without a change back. */
  halt(): void {
    if (this.active) this.end(true);
    this.settle();
  }

  private begin(result: DuelResult, onDone: () => void, lesson: LessonCaption | null, seconds: number): void {
    if (this.active) this.end();
    this.solo = seconds > 0;
    this.fromView = !this.layer.visible || this.shift === FADE;
    if (this.fromView) {
      this.flying = false;
      this.view.pose(this.here);
    } else if (this.shift === OUT && this.aimed) this.bake();
    this.closing = false;
    const spec = opponent(result.style);
    this.arm(result, onDone, lesson, spec);
    const over = this.slain();
    this.header(result, lesson, spec, over);
    this.prepare(result, lesson, spec, over);
    this.restart(result, lesson, over, seconds);
    this.launch(result);
  }

  /** Sets the battle, plan, goal ladder, and result line of a duel. */
  private arm(result: DuelResult, onDone: () => void, lesson: LessonCaption | null, spec: OpponentSpec): void {
    this.lesson = lesson !== null;
    this.plan.literal = this.lesson;
    const f = result.fighter;
    this.rules = result.rules;
    this.fighter = f;
    this.n0 = f.n0;
    this.prevLiveN = f.n0;
    this.collapsed = false;
    const tier = result.after > result.before ? spec.tiers[result.before] : undefined;
    this.target = tier ? goalStrength(tier.goal) : null;
    const first: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    this.plan.start(f, this.rules, this.target, this.target?.kind === "num" ? seek(first, this.rules, f, this.target.mag) : null);
    this.scout.copy(this.plan);
    this.goals = [];
    this.won = [];
    if (!lesson && !this.solo) this.ladderGoals(spec.tiers, result.before, result.after);
    this.goalAt = 0;
    const end = this.target ?? result.strength;
    this.reachCount = this.goals.filter((g) => cmpStrength(end, g) >= 0).length;
    this.onDone = onDone;
    this.finalHtml = this.countHtml(end);
    const gained = result.after > result.before;
    this.gained = gained;
    const perk = result.perks.length ? ` ${ICON.perk}${PERKS[result.perks[0]].name}` : "";
    this.verdict = lesson || this.solo ? "" : gained ? `${result.after}/${spec.tiers.length} ${rewardHtml(result.laurels, result.apples)}${perk}` : `<b class="lost">Lost</b>, ${Math.ceil(result.restMs / 1000)} s cooldown`;
    this.tint = ROLE.foe;
  }

  /** Writes the duel header, counter, and opening cues. */
  private header(result: DuelResult, lesson: LessonCaption | null, spec: OpponentSpec, over: boolean): void {
    const f = result.fighter;
    const aimed = spec.tiers[result.before];
    const targetText = aimed ? goalHtml(aimed.goal) : "";
    const duel = this.ui.duel;
    this.rootAnim?.cancel();
    duel.root.hidden = false;
    duel.root.classList.toggle("lesson", this.lesson);
    const allies = (aimed?.allies ?? []).map((id) => `, ${opponent(id).name}`).join("");
    duel.who.textContent = lesson ? lesson.who : this.solo ? "" : `${spec.name}${allies}`;
    if (lesson) duel.goal.innerHTML = prose(lesson.text);
    else duel.goal.innerHTML = targetText && !this.solo ? `Score ≥ <b>${formulaHtml(targetText)}</b>` : "";
    duel.goal.classList.remove("won");
    duel.end.hidden = over || this.solo;
    const from = f.rawN0 + (lesson ? f.brood : 0);
    this.sumShown = from === f.n0;
    duel.total.textContent = this.sumShown && (this.rules.lull || this.rules.blood) ? `Score ${numText(f.n0)}` : "";
    duel.verdict.textContent = "";
    duel.mark(0, 0, "");
    duel.count.classList.toggle("frozen", f.canopy && !f.pulse && !this.rules.blood);
    duel.count.classList.remove("lost");
    this.sum = "";
    this.cues.length = 0;
    if (f.aspects.length > 0) this.cues.push("ward");
    for (const rule of RULES) if (this.rules[rule]) this.cues.push(ABILITY_CUES[rule]);
    this.cueIn = CUE_S;
    this.lullIn = 0;
  }

  /** Poses the duel hydra, its shadow, and its token for the first beat. */
  private prepare(result: DuelResult, lesson: LessonCaption | null, spec: OpponentSpec, over: boolean): void {
    const f = result.fighter;
    const fronds = this.fronds;
    for (const stage of [fronds, this.shadow]) {
      this.plan.pose(stage);
      stage.reset();
      stage.hydria = f.pulse;
      stage.aegis = f.aspects.includes("aegis");
      stage.foe = !this.solo;
    }
    fronds.armed = !over;
    this.plan.still(fronds);
    this.intro = lesson && cmp(result.raw.ord, f.ord) !== 0 ? result.raw.ord : null;
    this.gift = this.intro ? f.brood : 0;
    this.lifting = false;
    if (this.intro) {
      fronds.armed = false;
      fronds.rest(this.intro);
    }
    fronds.poise();
    const signs = opponentSigns(spec);
    this.signs = signs.length;
    for (let i = 0; i < this.discs.length; i++) {
      const sign = signs[i];
      this.discs[i].visible = this.glyphs[i].visible = sign !== undefined;
      this.discs[i].tint = this.tint;
      if (sign) this.glyphs[i].texture = this.tex.emblems[sign];
    }
    this.token.visible = !this.solo && (!lesson || spec.text !== undefined);
    this.tokenPulse = 0;
    this.token.scale.set(1);
    this.pale = 0;
    this.wash = 0;
    this.paint();
  }

  /** Resets the beat clock, the pacing look-ahead, and the counter. */
  private restart(result: DuelResult, lesson: LessonCaption | null, over: boolean, seconds: number): void {
    const f = result.fighter;
    const from = f.rawN0 + (lesson ? f.brood : 0);
    this.active = true;
    this.phase = over ? FINISH : BLOWS;
    this.span = STAND_S;
    this.clock = 0;
    this.last = 0;
    this.wait = lesson ? LESSON_LEAD_S : LEAD_S;
    this.dropLate = from !== f.n0 && this.intro !== null;
    this.dropIn = from === f.n0 || this.dropLate ? 0 : Math.max(0.05, this.wait - DROP_LEAD_S);
    this.rest = 0;
    this.early = false;
    this.elapsed = 0;
    this.endAt = lesson ? LESSON_MAX_S : this.solo ? seconds : VIEW.duelMaxMs / 1000 - CLEAR_S;
    this.hurried = false;
    this.judged = over || this.lesson || this.solo;
    this.soloPace.reset();
    this.beat = 0;
    this.sweepFrom = this.sweepTo = null;
    this.paused = this.stopped = false;
    this.stopAt = null;
    this.lone = null;
    this.fits = this.lesson;
    this.total = 0;
    this.played = 0;
    this.scoutMs = 0;
    this.scoutBeats = 0;
    this.fronds.hold = 0;
    this.rate = 1;
    this.refit = false;
    this.quiet = 0;
    this.beating = false;
    this.climbFrom = 0;
    this.room = this.ui.viewport().w - COUNT_PAD;
    this.live = numText(from);
    this.write(this.live);
    if (lesson) this.frame();
  }

  /** Starts the change from the main hydra into the duel hydra. */
  private launch(result: DuelResult): void {
    const duel = this.ui.duel;
    const f = result.fighter;
    this.lifted = !this.intro && f.aspects.includes("spire");
    this.boxed = this.lesson;
    this.aimS = NaN;
    if (this.fromView) this.rootAnim = replayAnim(duel.root, this.rootAnim, ARRIVE, ENTER_S * 1000);
    this.shift = IN;
    this.shifted = 0;
    this.held = true;
    this.layer.visible = true;
    this.layer.alpha = 1;
    this.token.alpha = 0;
    if (!this.fromView) this.view.world.alpha = 0;
    this.fit();
  }

  /** Sets one box around every state of a lesson, so its hydra stays put. */
  private frame(): void {
    const s = this.shadow;
    this.plan.still(s);
    s.poise();
    this.boxMinX = s.boxMinX;
    this.boxMaxX = s.boxMaxX;
    this.boxMinY = s.boxMinY;
    this.boxMaxY = s.boxMaxY;
    for (let i = 0; i < LESSON_BEATS && this.scout.step(s); i++) {
      s.poise();
      this.boxMinX = Math.min(this.boxMinX, s.boxMinX);
      this.boxMaxX = Math.max(this.boxMaxX, s.boxMaxX);
      this.boxMinY = Math.min(this.boxMinY, s.boxMinY);
      this.boxMaxY = Math.max(this.boxMaxY, s.boxMaxY);
    }
    if (!this.intro) return;
    s.rest(this.intro);
    s.poise();
    this.boxMinX = Math.min(this.boxMinX, s.boxMinX);
    this.boxMaxX = Math.max(this.boxMaxX, s.boxMaxX);
    this.boxMinY = Math.min(this.boxMinY, s.boxMinY);
    this.boxMaxY = Math.max(this.boxMaxY, s.boxMaxY);
  }

  /** Whether a lesson is playing. */
  get teaching(): boolean {
    return this.active && this.lesson;
  }

  /** Ends the playback at once. */
  stop(): void {
    if (this.active) this.end();
  }

  /** Shortens the rest of the duel; a second call cuts it short. */
  hurry(): void {
    if (!this.active || this.phase !== BLOWS) return;
    if (this.hurried) return this.cut();
    this.hurried = true;
    this.endAt = Math.min(this.endAt, this.elapsed / 1000 + HURRY_S);
  }

  /** Ends a lesson at once; ends the beats of a duel, then its result. */
  skip(): void {
    if (!this.active) return;
    if (this.lesson) this.end(true);
    else if (this.phase === BLOWS) this.cut();
    else if (this.phase === HOLD) this.clock = this.span;
  }

  /** Ends the beats at once, or after a sped-up death or lesson opening. */
  private cut(): void {
    const kind = this.fronds.kind;
    if (this.beating && kind === WILT) this.rate = WILT_RATE;
    else if (this.beating && (this.lifting || kind === SOW)) {
      this.rate = CLOSE_RATE;
      this.closing = true;
    } else this.finish();
  }

  update(dt: number): void {
    if (!this.active) return this.leaving(dt);
    const fronds = this.fronds;
    if (this.shift !== IN) {
      const near = 1 - Math.exp(-dt * FIT_W_S);
      this.atX += (this.goalX - this.atX) * near;
      this.atY += (this.goalY - this.atY) * near;
      fronds.scale += (this.goalS - fronds.scale) * near;
    }
    fronds.x = this.atX;
    fronds.y = this.atY;
    if (this.tokenPulse > 1e-3) {
      this.tokenPulse *= Math.exp(-dt * PULSE_W);
      this.token.scale.set(1 + 0.14 * this.tokenPulse);
    } else if (this.tokenPulse !== 0) {
      this.tokenPulse = 0;
      this.token.scale.set(1);
    }
    if (Math.abs(this.pale - this.wash) > 1e-3) {
      this.wash = approach(this.wash, this.pale, WASH_W, dt);
      this.paint();
    }
    const t = this.phase === BLOWS ? this.blows(dt) : this.phase === FINISH ? this.finishing(dt) : this.holding(dt);
    if (!this.active) return;
    this.last = t;
    this.pen.begin();
    if (this.shift === IN) this.entering(dt);
    else if (this.lifting) this.muster.draw(this.pen, (this.mustered = t));
    else {
      fronds.step(dt, t);
      fronds.draw(this.pen, t);
    }
    this.pen.end();
  }

  private slain(): boolean {
    return isZero(this.plan.battle.ord);
  }
}
