import Decimal from "break_eternity.js";
import { Container, type Sprite } from "pixi.js";
import { sound } from "../audio/sound";
import { ABILITY_CUES, type Cue, OPPONENTS, PERKS, ROLE, type RuleId, SOLARIZED, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent } from "../game/arena";
import { BLOW, type Battle, type Fighter, HEADS, type Rules, type Strength, bloodDrain, cmpStrength, seek, shown, strengthHtml, tally } from "../math/battle";
import { bigText, numText } from "../math/magnitude";
import { type Term, cmp, isSucc, isZero, nat, natSum } from "../math/ordinal";
import { ICON, goalHtml, rewardHtml } from "../ui/format";
import type { Ui } from "../ui/ui";
import { Fronds, IDLE, SOW, SWEEP, WILT } from "./frond";
import type { HydraView } from "./hydra";
import { Figure, Muster, Tracer } from "./muster";
import { Palette } from "./palette";
import { FULL, Plan, RATE_MAX, WHOLE, paceRate } from "./plan";
import { SpritePen } from "./pen";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered, mix } from "./textures";

const RULES: readonly RuleId[] = ["hubris", "blood", "lull", "volley"];

const BLOWS = 0;
const FINISH = 1;
const HOLD = 2;

const STILL = 0;
const IN = 1;
const OUT = 2;
const FADE = 3;

const BUMP: Keyframe[] = [{ transform: "scale(1.3)" }, { transform: "scale(1)" }];
const TICK: Keyframe[] = [{ transform: "scale(1.12)" }, { transform: "scale(1)" }];
const FALL: Keyframe[] = [
  { transform: "translateY(-0.15em) scale(1.25)", transformOrigin: "50% 0", opacity: 0.3 },
  { transform: "none", transformOrigin: "50% 0", opacity: 1 },
];
const BUMP_MS = 280;
const TICK_MS = 180;
const FALL_MS = 420;
const LEAD_S = 1.15;
const ENTER_S = 1;
const LEAVE_S = 0.85;
const EYES_S = 0.09;
const FADE_S = 0.14;
const LIFT_S = 1.2;
const WILT_RATE = 3;
const CLOSE_RATE = 3;
const ARRIVE: Keyframe[] = [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }];
const DEPART: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];
const DEPART_MS = 220;
const STAND_S = 0.4;
const HOLD_S = 1.5;
const WON_HOLD_S = 2;
const LULL_S = 0.32;
const CUE_S = 0.3;
const WASH_W = 7;
const FIT_W_S = 5;
const PULSE_W = 9;
const PALE = 1;
const SWEEP_S = 1.25;
const CLEAR_S = 1.9;
const HURRY_S = 3.5;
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
const COUNT_PAD = 28;
const FIT_W = 620;
const FIT_PAD = 20;
const TOKEN = 22;
const TOKEN_INSET = 46;
const GLYPH = 1.45;
const TONES = 5;
const LESSON_MAX_S = 600;
const LESSON_BEATS = 64;
const LESSON_LEAD_S = 1.3;
const LESSON_REST_S = 0.5;
const LESSON_FLOOR = 110;
const LESSON_PAD = 12;
const DROP_LEAD_S = 0.6;
const MARK_RISE = 62;
const MARK_BAND = 70;
const MARK_LEFT = 80;
const MARK_RIGHT = 170;

const LIGHT_NECK_INK = [0.58, 0.4, 0.22, 0.06, 0];
const LIGHT_NECK_BG = [0, 0, 0, 0, 0.12];
const LIGHT_HEAD_INK = [0.24, 0.12, 0, 0, 0];
const LIGHT_HEAD_BG = [0, 0, 0, 0.1, 0.18];
const DARK_NECK_INK = [0.28, 0.1, 0, 0, 0];
const DARK_NECK_HI = [0, 0, 0.12, 0.28, 0.42];
const DARK_HEAD_INK = [0.06, 0, 0, 0, 0];
const DARK_HEAD_HI = [0, 0.1, 0.22, 0.34, 0.46];

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Header lines of a lesson: its name and the rule it shows. */
export interface LessonCaption {
  who: string;
  text: string;
}

/** Plays a resolved Arena duel as a frond hydra on its own layer. */
export class DuelShow {
  active = false;
  /** Whether the duel holds the main hydra still. */
  held = false;
  private readonly layer = new Container();
  private readonly pen: SpritePen;
  private readonly fronds = new Fronds();
  private readonly palette = new Palette();
  private readonly neckTones = new Uint32Array(TONES);
  private readonly headTones = new Uint32Array(TONES);
  private readonly token = new Container();
  private readonly disc: Sprite;
  private readonly glyph: Sprite;
  private readonly plan = new Plan();
  private readonly scout = new Plan();
  private readonly shadow = new Fronds();
  private readonly muster = new Muster();
  private readonly tracer: Tracer;
  /** Figures that a change runs between, and a spare for the change in flight. */
  private here = new Figure();
  private there = new Figure();
  private spare = new Figure();
  /** Change in flight between main and duel hydra, its seconds, and its drawn share. */
  private shift = STILL;
  private shifted = 0;
  private mustered = 0;
  /** Whether the change starts from the main hydra, and whether its end is paired. */
  private fromView = false;
  private aimed = false;
  /** Whether the change in flight sets the hydra onto its Spire neck. */
  private lifted = false;
  /** Whether the running beat of a lesson is that change. */
  private lifting = false;
  /** Units of the Gift that a lesson has yet to show, and those shown. */
  private gift = 0;
  private paid = 0;
  /** Whether the change continues another, and whether the running beat is the last. */
  private flying = false;
  private closing = false;
  /** Goal that the change in flight was last paired for. */
  private aimX = 0;
  private aimY = 0;
  private aimS = 0;
  private boxed = false;
  private last = 0;
  private readonly cues: Cue[] = [];
  private dark = false;
  private wash = 0;
  private pale = 0;
  private tokenPulse = 0;
  private phase = BLOWS;
  private clock = 0;
  private wait = 0;
  private span = 0;
  private elapsed = 0;
  private endAt = 0;
  private hurried = false;
  /** Whether the look-ahead has ended, and whether every beat fits the time left. */
  private judged = false;
  private fits = false;
  /** Beat seconds of the whole duel at rate 1, and of the beats begun. */
  private total = 0;
  private played = 0;
  private scoutMs = 0;
  private scoutBeats = 0;
  private rate = 1;
  private refit = false;
  private quiet = 0;
  private beating = false;
  private struck = false;
  private flipped = false;
  private cueIn = 0;
  private lullIn = 0;
  private dropIn = 0;
  /** Whether the counter falls when the opening beat of a lesson ends. */
  private dropLate = false;
  /** Pause after the running beat of a lesson. */
  private rest = 0;
  /** Whether the running beat counts when the blade lands. */
  private early = false;
  private sumShown = true;
  /** Hydra of a lesson before Brood and the Spire apply, until its opening beat. */
  private intro: readonly Term[] | null = null;
  private fighter: Fighter = { ord: [], term: null, label: "", n0: 0, rawN0: 0, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
  private target: Strength | null = null;
  private n0 = 0;
  private prevLiveN = 0;
  private goals: Strength[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private reachCount = 0;
  private climbFrom = 0;
  private rules: Rules = {};
  private gained = false;
  private collapsed = false;
  private lesson = false;
  /** Frond-unit box around every state of a lesson. */
  /** Screen y below the duel header. */
  private stageTop = 0;
  private boxMinX = 0;
  private boxMaxX = 0;
  private boxMinY = 0;
  private boxMaxY = 0;
  private live = "";
  private sum = "";
  private finalHtml = "";
  private verdict = "";
  private tint: number = ROLE.foe;
  private onDone: () => void = () => undefined;
  private goalX = 0;
  private goalY = 0;
  private goalS = 1;
  private atX = 0;
  private atY = 0;
  private room = 0;
  private countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;
  private rootAnim: Animation | null = null;

  constructor(
    private readonly view: HydraView,
    private readonly tex: Textures,
    private readonly ui: Ui,
    parent: Container,
  ) {
    this.pen = new SpritePen(tex, view.headShapes);
    this.tracer = new Tracer((role, fade, depth) => this.pen.ink(role, fade, depth));
    this.disc = centered(tex.disc, this.token);
    this.glyph = centered(tex.emblems[0], this.token);
    this.layer.addChild(this.pen.layer, this.token);
    this.layer.visible = false;
    parent.addChild(this.layer);
    ui.duel.end.addEventListener("click", () => this.skip());
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.glyph.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.paint();
  }

  /** Starts a duel; a lesson plays every cut at the base rate under its caption. */
  start(result: DuelResult, onDone: () => void, lesson: LessonCaption | null = null): void {
    if (this.active) this.end();
    this.fromView = !this.layer.visible || this.shift === FADE;
    if (this.fromView) {
      this.flying = false;
      this.view.pose(this.here);
    } else if (this.shift === OUT && this.aimed) this.bake();
    this.closing = false;
    const spec = opponent(result.style);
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
    if (!lesson) this.ladderGoals(spec.tiers, result.before, result.after);
    this.goalAt = 0;
    const end = this.target ?? result.strength;
    this.reachCount = this.goals.filter((g) => cmpStrength(end, g) >= 0).length;
    this.onDone = onDone;
    this.finalHtml = strengthHtml(end);
    const gained = result.after > result.before;
    this.gained = gained;
    const aimed = spec.tiers[result.before];
    const targetText = aimed ? goalHtml(aimed.goal) : "";
    const perk = result.perks.length ? ` ${ICON.perk}${PERKS[result.perks[0]].name}` : "";
    this.verdict = lesson ? "" : gained ? `${result.after}/${spec.tiers.length} ${rewardHtml(result.laurels, result.apples)}${perk}` : `<b class="lost">Lost</b> · rest ${Math.ceil(result.restMs / 1000)} s`;
    this.tint = ROLE.foe;
    const over = this.slain();
    const duel = this.ui.duel;
    this.rootAnim?.cancel();
    duel.root.hidden = false;
    duel.root.classList.toggle("lesson", this.lesson);
    const allies = (aimed?.allies ?? []).map((id) => ` + ${opponent(id).name}`).join("");
    duel.who.textContent = lesson ? lesson.who : `${spec.name}${allies}`;
    if (lesson) duel.goal.textContent = lesson.text;
    else duel.goal.innerHTML = targetText ? `Σ ≥ <b>${targetText}</b>` : "";
    duel.goal.classList.remove("won");
    duel.end.hidden = over;
    const from = f.rawN0 + (lesson ? f.brood : 0);
    this.sumShown = from === f.n0;
    duel.total.textContent = this.sumShown && (this.rules.lull || this.rules.blood) ? `Σ ${numText(f.n0)}` : "";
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
    const fronds = this.fronds;
    for (const stage of [fronds, this.shadow]) {
      this.plan.pose(stage);
      stage.reset();
      stage.hydria = f.pulse;
      stage.aegis = f.aspects.includes("aegis");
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
    this.disc.tint = this.tint;
    this.glyph.texture = this.tex.emblems[OPPONENTS.indexOf(spec)];
    this.token.visible = !lesson || spec.text !== undefined;
    this.tokenPulse = 0;
    this.token.scale.set(1);
    this.pale = 0;
    this.wash = 0;
    this.paint();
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
    this.endAt = lesson ? LESSON_MAX_S : VIEW.duelMaxMs / 1000 - CLEAR_S;
    this.hurried = false;
    this.judged = over || this.lesson;
    this.fits = this.lesson;
    this.total = 0;
    this.played = 0;
    this.scoutMs = 0;
    this.scoutBeats = 0;
    fronds.hold = 0;
    this.rate = 1;
    this.refit = false;
    this.quiet = 0;
    this.beating = false;
    this.climbFrom = 0;
    this.room = this.ui.viewport().w - COUNT_PAD;
    this.live = numText(from);
    this.write(this.live);
    if (lesson) this.frame();
    this.lifted = !this.intro && f.aspects.includes("spire");
    this.boxed = this.lesson;
    this.aimS = NaN;
    if (this.fromView) this.rootAnim = this.playAnim(duel.root, this.rootAnim, ARRIVE, ENTER_S * 1000);
    this.shift = IN;
    this.shifted = 0;
    this.held = true;
    this.layer.visible = true;
    this.layer.alpha = 1;
    this.token.alpha = 0;
    if (!this.fromView) this.view.world.alpha = 0;
    this.fit();
  }

  /** Places the duel hydra and pairs it with the figure the change starts from. */
  private aim(): void {
    const f = this.fronds;
    this.atX = f.x = this.aimX = this.goalX;
    this.atY = f.y = this.aimY = this.goalY;
    f.scale = this.aimS = this.goalS;
    f.poise();
    this.trace(this.there, 0);
    this.muster.set(this.here, this.there, this.lifted, this.flying);
  }

  /** Records the duel hydra at share t of its beat as a figure. */
  private trace(fig: Figure, t: number): void {
    const f = this.fronds;
    f.step(0, t);
    this.tracer.begin(fig, f.x, f.y);
    f.draw(this.tracer, t);
    fig.link();
  }

  /** Makes the change as last drawn the figure the next change starts from. */
  private bake(): void {
    this.flying = true;
    this.muster.bake(this.spare, this.mustered);
    const fig = this.here;
    this.here = this.spare;
    this.spare = fig;
  }

  /** Sets one box around every state of a lesson, so that its hydra stays in place. */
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

  /** Lays the duel out from the live frond bounds below the duel header. */
  fit(): void {
    if (!this.active) return;
    const v = this.ui.viewport();
    const box = this.ui.duel.root;
    box.style.left = `${v.x}px`;
    box.style.width = `${v.w}px`;
    this.room = v.w - COUNT_PAD;
    const top = Math.min(v.y + v.h * 0.52, Math.max(v.y, box.getBoundingClientRect().bottom));
    this.stageTop = top;
    const h = Math.max(120, v.y + v.h - top);
    const f = this.fronds;
    if (!this.lesson && (f.spread || !this.boxed)) {
      this.boxed = true;
      this.boxMinX = f.boxMinX;
      this.boxMaxX = f.boxMaxX;
      this.boxMinY = f.boxMinY;
      this.boxMaxY = f.boxMaxY;
    }
    const minX = this.boxMinX;
    const maxX = this.boxMaxX;
    const minY = this.boxMinY;
    const maxY = this.boxMaxY;
    const pad = this.lesson ? LESSON_PAD : FIT_PAD;
    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(this.lesson ? LESSON_FLOOR : 180, maxY - minY);
    const scale = Math.max(0.12, Math.min(v.w / FIT_W, (v.w - pad * 2) / bw, (h - pad * 2) / bh));
    this.goalS = scale;
    this.goalX = v.x + v.w / 2 - ((minX + maxX) / 2) * scale;
    this.goalY = top + h - pad - maxY * scale;
    this.token.position.set(v.x + v.w - TOKEN_INSET, top + TOKEN_INSET);
    this.disc.scale.set(TOKEN / DISC_RADIUS);
    this.glyph.scale.set((TOKEN * GLYPH) / EMBLEM_SIZE);
    if (this.shift === IN && (this.goalX !== this.aimX || this.goalY !== this.aimY || this.goalS !== this.aimS)) this.aim();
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
      this.wash += (this.pale - this.wash) * (1 - Math.exp(-dt * WASH_W));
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

  /** Draws the hydra on the stage changing into the duel hydra. */
  private entering(dt: number): void {
    this.shifted += dt;
    const lead = this.fromView ? EYES_S : 0;
    const t = Math.max(0, Math.min(1, (this.shifted - lead) / (ENTER_S - lead)));
    this.view.world.alpha = this.fromView ? 1 - smooth(this.shifted / EYES_S) : 0;
    this.token.alpha = smooth(t * 2);
    this.muster.draw(this.pen, (this.mustered = t), this.view.world.alpha);
    if (t >= 1) this.shift = STILL;
  }

  /** Draws the duel hydra changing back into the main hydra, or fading over it. */
  private leaving(dt: number): void {
    if (this.shift === STILL) return;
    const world = this.view.world;
    this.shifted += dt;
    if (!world.visible) return this.settle();
    if (this.shift === FADE) {
      const k = smooth(this.shifted / FADE_S);
      this.layer.alpha = 1 - k;
      world.alpha = k;
      if (k >= 1) this.settle();
      return;
    }
    if (!this.aimed) {
      this.aimed = true;
      this.view.pose(this.there);
      this.muster.set(this.here, this.there, false, this.flying);
    }
    const t = Math.min(1, this.shifted / (LEAVE_S - EYES_S));
    world.alpha = smooth((this.shifted - LEAVE_S + EYES_S) / EYES_S);
    this.token.alpha = 1 - smooth(t * 2);
    this.pen.begin();
    this.muster.draw(this.pen, (this.mustered = t), world.alpha);
    this.pen.end();
    if (this.shifted >= LEAVE_S) this.settle();
  }

  /** Hands the stage back to the main hydra. */
  private settle(): void {
    this.shift = STILL;
    this.held = false;
    this.layer.visible = false;
    this.layer.alpha = 1;
    this.view.world.alpha = 1;
  }

  private paint(): void {
    const p = this.palette;
    p.set(this.dark, this.wash);
    const bg = p.bg;
    const hue = ROLE.hydra;
    const washMix = (this.dark ? 0.36 : 0.44) * this.wash;
    for (let i = 0; i < TONES; i++) {
      let n = this.dark ? mix(hue, SOLARIZED.base02, DARK_NECK_INK[i]) : mix(hue, SOLARIZED.base02, LIGHT_NECK_INK[i]);
      n = this.dark ? mix(n, SOLARIZED.base2, DARK_NECK_HI[i]) : mix(n, bg, LIGHT_NECK_BG[i]);
      let h = this.dark ? mix(hue, SOLARIZED.base02, DARK_HEAD_INK[i]) : mix(hue, SOLARIZED.base02, LIGHT_HEAD_INK[i]);
      h = this.dark ? mix(h, SOLARIZED.base2, DARK_HEAD_HI[i]) : mix(h, bg, LIGHT_HEAD_BG[i]);
      this.neckTones[i] = mix(n, bg, washMix);
      this.headTones[i] = mix(h, bg, washMix);
    }
    const pale = this.dark ? 0.34 : 0.42;
    this.pen.setColors(this.neckTones, this.headTones, mix(this.tint, bg, pale * this.wash), mix(ROLE.hydra, bg, this.dark ? 0.3 : 0.45), bg);
  }

  private ladderGoals(tiers: readonly TierSpec[], from: number, to: number): void {
    const start: Strength = { kind: "num", mag: new Decimal(this.n0) };
    tiers.forEach((tier, i) => {
      const goal = goalStrength(tier.goal);
      if (cmpStrength(goal, start) <= 0) return;
      this.goals.push(goal);
      this.won.push(i >= from && i < to);
    });
  }

  /** Advances consecutive duel beats continuously at the playback rate. */
  private blows(dt: number): number {
    const fronds = this.fronds;
    this.elapsed += dt * 1000;
    this.quiet -= dt;
    this.timers(dt);
    this.look();
    if (!this.beating) {
      this.wait -= dt;
      if (this.wait <= 0) this.next();
    } else this.clock += dt * this.rate;
    for (let i = 0; this.beating; i++) {
      const t = Math.min(1, this.clock / fronds.dur);
      if (fronds.kind === SOW) this.pay(fronds.sown(t));
      if (!this.struck && t >= fronds.hit && fronds.kind !== IDLE) {
        this.struck = true;
        this.tokenPulse = 1;
        if (this.quiet <= 0) {
          this.quiet = QUIET_S;
          sound.play("strike", fronds.cutX, 0, fronds.kind >= SWEEP ? 0.97 : 0.91);
          sound.play("cut", fronds.cutX, this.plan.pitch);
        }
      }
      if (!this.flipped && t >= (this.early ? fronds.hit : fronds.flip)) {
        this.flipped = true;
        this.resolve();
      }
      if (this.clock < fronds.dur) break;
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
      if (this.rest > 0) {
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
    if (this.judged && !this.fits) {
      const tail = (plan.cost() * SWEEP_S) / RATE_TAIL;
      plan.level = left <= Math.min(TAIL_S, tail) ? WHOLE : FULL;
      if (plan.level === WHOLE) {
        group = Math.max(1, Math.ceil(tail / left));
        this.rate = Math.max(1, (RATE_TAIL * tail) / group / left);
      }
    }
    if (this.lesson) fronds.armed = true;
    if (this.endAt - this.elapsed / 1000 < -GRACE_S || !plan.step(fronds, group)) return this.finish();
    this.early = this.lesson && Boolean(plan.battle.collapsed);
    if (this.early) fronds.armed = true;
    if (plan.battle.collapsed) this.rate = 1;
    this.played += fronds.dur;
    fronds.hold = Math.max(0, Math.min(1, (this.rate - HOLD_FROM) / (HOLD_FULL - HOLD_FROM)));
    if (plan.won) this.finalHtml = strengthHtml(plan.won);
    this.refit = true;
    this.beating = true;
    this.clock = carry;
    this.struck = false;
    this.flipped = false;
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
    this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, TICK, TICK_MS);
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
    this.count(rested || lone ? gained.add(this.n0) : null);
    if (quiet) return;
    if (this.fronds.kind >= SWEEP) sound.play("count", this.fronds.cutX);
    if (this.rules.torch && plan.stumped && plan.single && plan.kind === BLOW) sound.play(ABILITY_CUES.torch, this.fronds.cutX);
    if (this.rules.lull && (neckDone || lone)) {
      this.lullIn = LULL_S;
      if (this.lesson) this.rest = LESSON_REST_S;
    }
    if (this.rules.blood && after.regrew > 0) sound.play(ABILITY_CUES.blood);
  }

  /** Labels the cut of a lesson beat with its effect on the counter and on the neck. */
  private mark(before: Battle, after: Battle): void {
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

  /** Lets the counter fall back to its start under the lull cue. */
  private lulled(): void {
    this.lullIn = 0;
    sound.play(ABILITY_CUES.lull);
    this.fall();
  }

  /** Shows the counter falling to the value the duel starts from. */
  private fall(): void {
    this.dropIn = 0;
    if (!this.sumShown) {
      this.sumShown = true;
      if (this.rules.lull || this.rules.blood) this.ui.duel.total.textContent = `Σ ${numText(this.n0)}`;
    }
    const html = numText(this.n0);
    if (html === this.live) return;
    this.live = html;
    this.write(html);
    this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, FALL, FALL_MS);
  }

  private slain(): boolean {
    return isZero(this.plan.battle.ord);
  }

  /** Ends the beats: the hydra stands at the goal it reached, or drains whole. */
  private finish(): void {
    const duel = this.ui.duel;
    const fronds = this.fronds;
    const plan = this.plan;
    duel.end.hidden = true;
    this.lullIn = 0;
    this.cues.length = 0;
    this.beating = false;
    this.closing = false;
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
  private finishing(dt: number): number {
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
    this.write(`Σ ${this.finalHtml}`);
    duel.count.classList.toggle("lost", !this.gained && !this.lesson);
    this.countAnim = this.playAnim(duel.count, this.countAnim, BUMP, BUMP_MS);
    if (this.gained) duel.goal.classList.add("won");
    duel.verdict.innerHTML = this.verdict;
    if (!this.gained && !this.lesson) sound.play("miss");
    return 1;
  }

  private holding(dt: number): number {
    this.clock += dt;
    if (this.clock >= this.span) this.end();
    return 1;
  }

  /** Ends the duel; the hydra changes back, or fades when fast. */
  private end(fast = false): void {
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

  private strength(): Strength | null {
    return tally(this.rules, this.fighter, this.plan.battle);
  }

  private playAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
    prev?.cancel();
    return reducedMotion() ? null : el.animate(frames, ms);
  }

  private setLive(html: string, dropped = false): void {
    this.ui.duel.count.classList.remove("frozen");
    this.live = html;
    this.write(html);
    this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, dropped ? FALL : TICK, dropped ? FALL_MS : TICK_MS);
  }

  private setSum(html: string): void {
    this.sum = html;
    this.ui.duel.total.innerHTML = `Σ ${html}`;
    this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, TICK, TICK_MS);
  }

  private write(html: string): void {
    const el = this.ui.duel.count;
    el.style.fontSize = "";
    el.innerHTML = html;
    const width = Math.max(el.offsetWidth, el.scrollWidth);
    if (width > this.room && this.room > 0) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * this.room) / width}px`;
  }

  private count(peak: Decimal | null): void {
    const s = this.strength();
    const html = s ? strengthHtml(s) : "…";
    const state = this.plan.battle;
    const split = Boolean(this.rules.lull || this.rules.blood);
    const curVal = peak ?? new Decimal(this.rules.lull && !state.mark ? this.n0 : state.n);
    const curNum = curVal.isFinite() ? curVal.toNumber() : Infinity;
    const dropped = Boolean(this.rules.blood && curNum < this.prevLiveN);
    this.prevLiveN = curNum;
    const live = !split ? html : curVal.isFinite() ? bigText(curVal) : this.live;
    const moved = html !== (split ? this.sum || numText(this.n0) : this.live);
    if (live !== this.live) this.setLive(live, dropped);
    if (split && moved) this.setSum(html);
    if (s) this.pass(s);
  }

  private pass(s: Strength): void {
    const from = this.goalAt;
    let fresh = false;
    for (; this.goalAt < this.goals.length && cmpStrength(s, this.goals[this.goalAt]) >= 0; this.goalAt++) fresh ||= this.won[this.goalAt];
    if (this.goalAt === from) return;
    if (fresh) this.ui.duel.goal.classList.add("won");
    sound.play(fresh ? "win" : "goal");
    if (this.sum) this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, BUMP, BUMP_MS);
    else this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, BUMP, BUMP_MS);
  }
}
