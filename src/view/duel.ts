import Decimal from "break_eternity.js";
import type { Container } from "pixi.js";
import { sound } from "../audio/sound";
import { ABILITY_CUES, ASPECTS, OPPONENTS, PERKS, ROLE, type RuleId, SOLARIZED, type Style, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent, regrowthLabel } from "../game/arena";
import { BLOW, type Battle, type Fighter, HEADS, type Rules, type Strength, type TermBattle, TermUnfold, Unfold, cmpStrength, cutDepth, seek, shaveTerm, shownTerm, strengthHtml, tally, termDepth } from "../math/battle";
import { bigText, numText } from "../math/magnitude";
import { type Term, cmp, isSucc, isZero, toHtml, toText } from "../math/ordinal";
import { cappedTree } from "../math/psi";
import { Stride, crown } from "../math/stride";
import { ICON, goalHtml, rewardHtml } from "../ui/format";
import type { Ui } from "../ui/ui";
import { Feats } from "./feats";
import { FoeToken } from "./foe";
import { CUT, DRAIN, Fronds, KEEP, STILL } from "./frond";
import { Lineage } from "./lineage";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { EXCITED, HAPPY, SAD, SCARED, SLEEPY } from "./mood";
import { BLOWS, FINISH, HOLD, Playback } from "./playback";
import { Spring } from "./spring";
import { HOVER, Strikes } from "./strikes";
import type { Textures } from "./textures";
import { TreeBuf, buildPsi } from "./tree";

const RULES: readonly RuleId[] = ["hubris", "blood", "lull", "volley", "torch"];

const HOME_INSET = 70;
const HOME_HEIGHT = 0.42;
const BUMP: Keyframe[] = [{ transform: "scale(1.3)" }, { transform: "scale(1)" }];
const TICK: Keyframe[] = [{ transform: "scale(1.12)" }, { transform: "scale(1)" }];
const FALL: Keyframe[] = [{ transform: "translateY(-0.5em) scale(1.25)", opacity: 0.3 }, { transform: "none", opacity: 1 }];
const BUMP_MS = 280;
const TICK_MS = 180;
const FALL_MS = 420;
const SPARK_SECONDS = 0.42;
const HOVER_CLEAR = 22;
const POP_SPREAD = 0.7;
const RIM_GAP = 34;
const RIM_W = 4;
const FACE_W = 8;
const FAN = 1.2;
const CUT_AT = 0.62;
const CLIMB = 4;
const COUNT_PAD = 28;
const ACT_SECONDS = 0.9;
const WON_HOLD_MS = 2000;
const FORWARD = 400;
const BRIEF_SECONDS = 0.35;
const LAND_AT = 0.5;
const SHAVE_MS = 260;
const SHAVE_BEATS = 8;
const DRAIN_TICKS = 5;
const DRAIN_MS = 75;
const RUSH_FROM = 12;
const RUSH_UNTIL = 3;
const RUSH_TICKS = 22;
const RUSH_MS = 90;
const EXACT = 2 ** 53;

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Act {
  rule: RuleId | "aspect";
  strong: boolean;
  x: number;
  y: number;
  angle: number;
  clock: number;
  landed: boolean;
}

function act(rule: RuleId | "aspect", strong: boolean): Act {
  return { rule, strong, x: 0, y: 0, angle: 0, clock: 0, landed: false };
}

/** Plays a resolved Arena duel on the hydra canvas. */
export class DuelShow {
  active = false;
  private readonly play = new Playback();
  private readonly unfold = new Unfold();
  private readonly termUnfold = new TermUnfold();
  private readonly token: FoeToken;
  private readonly strikes: Strikes;
  private readonly feats: Feats;
  private readonly buf = new TreeBuf();
  private readonly lineage = new Lineage();
  private readonly fronds = new Fronds();
  private readonly stride = new Stride();
  private readonly vast = new Set<string>();
  private whole = false;
  private razing = false;
  private rushing = false;
  private ticks = 0;
  private tickMs = 0;
  private perTick = 0;
  private drained = 0;
  private held: Battle | null = null;
  private from: Battle | TermBattle | null = null;
  private stumped = false;
  private aimed = -1;
  private shapeHtml = "";
  private fighter: Fighter = { ord: [], term: null, label: "", n0: 0, rawN0: 0, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
  private battle: Battle = { ord: [], n: new Decimal(0), regrew: 0, gain: new Decimal(0), mark: null };
  private tb: TermBattle | null = null;
  private target: Strength | null = null;
  private winState: Battle | null = null;
  private reached = false;
  private n0 = 0;
  private prevLiveN = 0;
  private goals: Strength[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private reach = 0;
  private climbFrom = 0;
  private style: Style = "heracles";
  private rules: Rules = {};
  private readonly queue: Act[] = [];
  private readonly acts: Act[] = [];
  private readonly seen = new Set<RuleId>();
  private banked: string | null = null;
  private popped = 0;
  private collectPending = false;
  private gained = false;
  private collapsed = false;
  private live = "";
  private sum = "";
  private finalHtml = "";
  private verdict = "";
  private tint = 0xffffff;
  private onDone: () => void = () => undefined;
  private goalX = 0;
  private goalY = 0;
  private counterX = 0;
  private counterY = 0;
  private dt = 0;
  private cutX = 0;
  private cutY = 0;
  private neckX = 0;
  private neckY = 0;
  private struck = false;
  private stumpAngle = 0;
  private beat = 0;
  private room = 0;
  private rimSet = false;
  private sweepFrom = 0;
  private sweepTo = 0;
  private sweepR = 0;
  private layers = 0;
  private shaved = 0;
  private descentMs = 0;
  private readonly rimAngle = new Spring();
  private readonly rimR = new Spring();
  private readonly faceX = new Spring();
  private readonly faceY = new Spring();
  private countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;

  constructor(
    private readonly view: HydraView,
    private readonly fx: Fx,
    private readonly tex: Textures,
    private readonly ui: Ui,
    parent: Container,
  ) {
    this.token = new FoeToken(tex);
    this.strikes = new Strikes(tex, this.token, view);
    this.feats = new Feats(fx, tex, view);
    parent.addChild(this.token.layer, this.strikes.layer);
    ui.duel.end.addEventListener("click", () => this.skip());
  }

  setTheme(dark: boolean): void {
    this.token.setTheme(dark ? SOLARIZED.base03 : SOLARIZED.base3);
    this.strikes.setTheme(dark ? SOLARIZED.base03 : SOLARIZED.base3);
  }

  start(result: DuelResult, onDone: () => void): void {
    const spec = opponent(result.style);
    const f = result.fighter;
    this.style = result.style;
    this.rules = result.rules;
    this.fighter = f;
    this.n0 = f.n0;
    this.prevLiveN = f.n0;
    this.collapsed = false;
    this.battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    this.tb = f.term ? { term: f.term, n: f.n0, regrew: 0, gain: 0, mark: null } : null;
    this.unfold.reset();
    this.termUnfold.reset();
    const tier = result.after > result.before ? spec.tiers[result.before] : undefined;
    this.target = tier ? goalStrength(tier.goal) : null;
    this.winState = this.target?.kind === "num" && !f.term ? seek(this.battle, this.rules, f, this.target.mag) : null;
    this.reached = false;
    this.goals = [];
    this.won = [];
    this.ladderGoals(spec.tiers, result.before, result.after);
    this.goalAt = 0;
    const end = this.target ?? result.strength;
    this.reach = this.goals.filter((g) => cmpStrength(end, g) >= 0).length;
    this.beat = 0;
    this.struck = false;
    this.lineage.reset();
    this.fronds.reset();
    this.stride.reset();
    this.vast.clear();
    this.ticks = 0;
    this.drained = 0;
    this.held = null;
    this.opening();
    const over = this.slain();
    this.play.start(over);
    this.collectPending = over;
    this.popped = 0;
    this.onDone = onDone;
    this.rimSet = false;
    this.finalHtml = strengthHtml(end);
    const gained = result.after > result.before;
    this.gained = gained;
    const aimed = spec.tiers[result.before];
    const targetText = aimed ? goalHtml(aimed.goal) : "";
    const reward = gained ? ` · ${rewardHtml(result.laurels, result.apples)}` : "";
    const perk = result.perks.length ? ` · ${ICON.perk}${PERKS[result.perks[0]].name}` : "";
    const miss = !gained && aimed ? ` · Short of ≥ ${targetText} · Rest ${Math.ceil(result.restMs / 1000)} s` : "";
    this.verdict = `${result.after}/${spec.tiers.length}${reward}${perk}${miss}`;
    this.tint = f.term ? ROLE.superFoe : ROLE.foe;
    this.feats.tint = this.tint;
    const vp = this.ui.viewport();
    const duel = this.ui.duel;
    duel.root.style.left = `${vp.x}px`;
    duel.root.style.width = `${vp.w}px`;
    this.room = vp.w - COUNT_PAD;
    const emblem = this.tex.emblems[OPPONENTS.indexOf(spec)];
    this.token.show(vp.x + vp.w - HOME_INSET, vp.y + vp.h * HOME_HEIGHT, this.tint, emblem);
    this.strikes.start(this.style, this.tint, emblem);
    this.active = true;
    duel.root.hidden = false;
    const aspName = f.aspects.map((id) => ` · ${ASPECTS.find((a) => a.id === id)?.name ?? ""}`).join("");
    const allies = (aimed?.allies ?? []).map((id) => ` + ${opponent(id).name}`).join("");
    duel.who.innerHTML = `${spec.name}${allies} · r = <b>${regrowthLabel(f.regrowth)}</b>${aspName}`;
    duel.goal.innerHTML = targetText ? `Goal ≥ <b>${targetText}</b>` : "";
    duel.goal.classList.remove("won");
    duel.end.hidden = over;
    this.live = numText(f.rawN0);
    this.write(this.live);
    this.sum = "";
    duel.total.textContent = "";
    duel.verdict.textContent = "";
    duel.count.classList.toggle("frozen", f.canopy && !f.pulse && !this.rules.blood);
    this.show();
    this.spell();
    this.plan();
  }

  hurry(): void {
    this.play.hurry();
  }

  skip(): void {
    if (this.play.phase === BLOWS) this.finish();
    else if (this.play.phase === HOLD) this.play.endHold();
  }

  update(dt: number, time: number): void {
    if (!this.active) return;
    this.dt = dt;
    if (this.play.phase === BLOWS) this.perform(dt);
    this.play.advance(dt);
    this.token.begin(dt, time);
    this.goalX = this.token.restX;
    this.goalY = this.token.restY;
    if (this.play.phase === BLOWS) this.blows(dt);
    else if (this.play.phase === FINISH) {
      this.finishing();
      this.steer(dt);
    } else if (this.play.held) return this.end();
    else this.steer(dt);
    const clock = this.play.phase === BLOWS && !this.play.stalled && !this.struck && this.buf.focus > 0 ? this.play.clock : -1;
    this.strikes.draw(clock, dt, time);
  }

  private steer(dt: number): void {
    const s = this.strikes;
    const token = this.token;
    const blows = this.play.phase === BLOWS && (!this.play.stalled || this.beat > 0);
    if (s.far) {
      this.goalX = token.restX;
      this.goalY = token.restY;
    } else if (s.hovers && blows && this.rimSet) {
      this.goalX = token.lookX;
      const rootX = this.view.polarX(0, 0);
      const rootY = this.view.polarY(0, 0);
      const rimR = (this.view.rim + RIM_GAP) * this.view.scale;
      const dx = this.goalX - rootX;
      const canopyY = rootY - Math.sqrt(Math.max(0, rimR * rimR - dx * dx)) - HOVER_CLEAR;
      this.goalY = Math.min(token.lookY - HOVER, canopyY);
    }
    token.glide(this.goalX, this.goalY, dt);
    s.sync(this.gap(), true, this.rimAngle.value, this.view.scale, dt, this.whole ? 2 : 1);
  }

  private gap(): number {
    return this.play.beatMs;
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

  private opening(): void {
    this.queue.length = 0;
    this.acts.length = 0;
    this.seen.clear();
    this.banked = null;
    if (this.fighter.aspects.length > 0) this.queue.push(act("aspect", true));
    for (const rule of RULES) {
      if (this.rules[rule] && (rule === "hubris" || rule === "blood" || rule === "lull")) this.queue.push(act(rule, true));
    }
  }

  private perform(dt: number): void {
    const acts = this.acts;
    let kept = 0;
    for (let i = 0; i < acts.length; i++) {
      const a = acts[i];
      const span = a.strong ? ACT_SECONDS : BRIEF_SECONDS;
      a.clock += dt;
      if (!a.landed && a.clock >= span * LAND_AT) this.landAct(a);
      if (a.clock < span) acts[kept++] = a;
    }
    acts.length = kept;
    if (!this.holding() && this.queue.length > 0) this.begin(this.queue.shift()!);
    this.play.stalled = this.holding();
  }

  private holding(): boolean {
    for (let i = 0; i < this.acts.length; i++) if (this.acts[i].strong) return true;
    return false;
  }

  private begin(a: Act): void {
    a.x = this.cutX;
    a.y = this.cutY;
    a.angle = this.stumpAngle;
    this.acts.push(a);
    if (a.rule === "aspect") return;
    this.seen.add(a.rule);
    sound.play(ABILITY_CUES[a.rule], a.x);
    this.feats.cast(a.rule, this.token.restX, this.token.restY, a.x, a.y, a.strong, a.angle);
  }

  private landAct(a: Act): void {
    const view = this.view;
    a.landed = true;
    if (a.rule === "aspect") {
      ASPECTS.forEach((x, i) => this.fighter.aspects.includes(x.id) && view.flashCharm(i));
      sound.play("ward");
      view.feel(this.fighter.aspects.length === 1 && this.fighter.aspects[0] === "spire" ? SLEEPY : HAPPY, 1.1, NaN, NaN, 1.4);
      return;
    }
    if (a.rule === "blood") {
      view.feel(SCARED, 0.8, NaN, NaN, 1.6);
    } else if (a.rule === "hubris") {
      view.feel(SAD, 0.9, NaN, NaN, 1.8);
    } else if (a.rule === "lull") {
      view.feel(SLEEPY, 1.6, NaN, NaN, a.strong ? 4 : 3);
      this.lulled();
    } else if (a.rule === "torch") {
      view.sear(a.angle);
      view.feel(SCARED, 0.8, a.x, a.y, 1.2);
    }
  }

  private lulled(): void {
    const el = this.ui.duel.count;
    const html = numText(this.n0);
    if (html !== this.live) {
      this.live = html;
      this.write(html);
      this.countAnim = this.playAnim(el, this.countAnim, FALL, FALL_MS);
    }
    if (this.banked === null) return;
    const from = el.getBoundingClientRect();
    this.setSum(this.banked);
    this.banked = null;
    this.measureCounter();
    this.fx.sparks(from.left + from.width / 2, from.top + from.height / 2, 26, ROLE.hydra, this.counterX, this.counterY, 1, SPARK_SECONDS);
  }

  private blows(dt: number): void {
    const play = this.play;
    const focus = this.buf.focus;
    const ready = !play.stalled || this.beat > 0;
    if (this.ticks > 0) this.tick(dt);
    else if (ready && focus > 0) this.aim(focus);
    if (ready) this.view.threaten(this.token.x, this.token.y, focus);
    this.steer(dt);
    if (play.strikes()) this.land(focus);
    if (this.ticks > 0) return;
    if (this.reached || this.collapsed) return this.finish();
    if (!play.blowOver()) return;
    this.beat++;
    this.struck = false;
    if (this.slain() || play.spent) return this.finish();
    this.plan();
  }

  /** Chooses the next beat and its length: one cut, or a whole run. */
  private plan(): void {
    const play = this.play;
    const top = this.under();
    this.whole = false;
    this.rushing = false;
    this.razing = false;
    if (!top) return play.pace(VIEW.duelCutMs);
    const hurried = play.hurried || play.elapsed > VIEW.duelCalmMs;
    this.razing = hurried;
    this.whole = this.stride.whole(top.exp, top.coef, this.fighter.canopy, hurried, play.elapsed > VIEW.duelTightMs);
    this.rushing = !this.whole && !this.fighter.canopy && this.stride.chain > 2 && crown(top.exp) > RUSH_FROM;
    play.pace(hurried ? VIEW.duelHurryMs : this.whole ? VIEW.duelSweepMs : isZero(top.exp) ? VIEW.duelCutMs : VIEW.duelUnfoldMs);
  }

  /** Returns the run under the blade, or null without one. */
  private under(): Term | null {
    if (this.tb) return null;
    const terms = this.terms(this.battle);
    return terms.length === 0 ? null : terms[this.fighter.canopy ? 0 : terms.length - 1];
  }

  /** Returns the root runs of b, less the drained copies of the run under the blade. */
  private terms(b: Battle, drained = 0): Term[] {
    const canopy = this.fighter.canopy;
    const src = canopy && b.canopy ? b.canopy : b.ord;
    const out: Term[] = [];
    for (let j = 0; j < src.length; j++) {
      const t = src[j];
      let coef = typeof t.coef === "number" ? t.coef : t.coef.toNumber();
      if (this.vast.has(toText(t.exp))) coef = Infinity;
      if (j === (canopy ? 0 : src.length - 1)) coef -= drained;
      if (coef > 0) out.push({ exp: t.exp, coef });
    }
    return out;
  }

  /** Notes the root runs that a cut regrew past exact counting. */
  private mark(before: Battle, after: Battle): void {
    for (const k of this.vast) if (!after.ord.some((t) => toText(t.exp) === k)) this.vast.delete(k);
    if (this.fighter.regrowth.kind !== "lin" || this.fighter.canopy) return;
    const at = this.rules.lull && !before.mark ? new Decimal(this.fighter.n0) : before.n;
    if (at.isFinite() && at.lte(EXACT)) return;
    for (const t of after.ord) {
      const had = before.ord.find((o) => cmp(o.exp, t.exp) === 0);
      if (!had || t.coef > had.coef) this.vast.add(toText(t.exp));
    }
  }

  private land(focus: number): void {
    const lv = this.whole ? 2 : 1;
    this.struck = true;
    if (focus > 0) {
      this.cut(focus);
      this.view.hit(focus);
      sound.play("strike", this.cutX, 0, 0.85 + 0.06 * lv);
      sound.play("cut", this.cutX, Math.min(6, Math.max(0, this.buf.depth[focus]! - 1)));
    }
    const before = this.tb ?? this.battle;
    const queue = this.whole && !this.tb ? this.fronds.queue : 0;
    this.from = before;
    this.stumped = this.stump();
    this.aimed = focus;
    this.stumpAngle = focus > 0 ? this.view.rootAngle(focus) : 0;
    this.advance();
    this.arrive();
    if (this.rushing && !this.reached && !this.battle.collapsed) {
      this.show(CUT, 1, focus);
      const steps = crown(this.under()?.exp ?? []) - RUSH_UNTIL;
      this.ticks = Math.max(1, Math.min(steps, RUSH_TICKS));
      this.perTick = Math.max(1, Math.ceil(steps / this.ticks));
      this.tickMs = 0;
      this.play.pace(this.play.clock + this.ticks * RUSH_MS + VIEW.duelCutMs);
      return;
    }
    if (queue > 1 && !this.battle.collapsed && !this.tb && (!this.razing || this.ranOut(before as Battle))) {
      this.held = before as Battle;
      this.ticks = Math.min(queue, DRAIN_TICKS);
      this.perTick = Math.ceil(queue / this.ticks);
      this.tickMs = DRAIN_MS;
      this.drained = 0;
      return;
    }
    this.show(this.razing ? STILL : focus > 0 ? CUT : STILL, 1, focus);
    this.resolve();
  }

  /** Returns whether the battle is before without its run under the blade. */
  private ranOut(before: Battle): boolean {
    const now = this.battle.ord;
    const was = before.ord;
    if (this.fighter.canopy || now.length !== was.length - 1) return false;
    for (let j = 0; j < now.length; j++) if (now[j].coef !== was[j].coef || cmp(now[j].exp, was[j].exp) !== 0) return false;
    return true;
  }

  /** Advances a draining run or a step-down chain by the ticks that are due. */
  private tick(dt: number): void {
    const span = this.rushing ? RUSH_MS : DRAIN_MS;
    this.tickMs += dt * 1000;
    while (this.ticks > 0 && this.tickMs >= span) {
      this.tickMs -= span;
      this.ticks--;
      if (this.rushing) this.stepDown();
      else if (this.ticks > 0) {
        this.drained += this.perTick;
        this.show(DRAIN, this.perTick);
      } else {
        this.held = null;
        this.drained = 0;
        this.show(DRAIN);
        this.resolve();
      }
    }
  }

  /** Walks a step-down chain by one tick while the root runs keep their places. */
  private stepDown(): void {
    for (let k = 0; k < this.perTick && this.ticks >= 0; k++) {
      const top = this.under();
      if (!top || this.reached || this.battle.collapsed || crown(top.exp) <= RUSH_UNTIL) {
        this.ticks = 0;
        break;
      }
      const before = this.battle;
      this.battle = this.unfold.step(before, this.rules, this.fighter, 1, this.target);
      this.mark(before, this.battle);
      this.arrive();
    }
    this.show(KEEP);
    if (this.ticks > 0) return;
    this.rushing = false;
    this.stride.chain = 0;
    this.resolve();
  }

  /** Counts the blow that landed and plays the rules it set off. */
  private resolve(): void {
    const before = this.from!;
    const focus = this.aimed;
    const after = this.tb ?? this.battle;
    this.spell();
    if (after.collapsed) {
      this.collapsed = true;
      this.view.setPale(true);
      this.view.feel(SAD, 1.4, NaN, NaN, 2.8);
      this.count(false, new Decimal(0));
      return;
    }
    if (focus > 0 && this.whole) this.fx.ring(this.cutX, this.cutY, 30, this.tint);
    const cutNeck = this.stumped && (this.tb !== null || this.unfold.kind === BLOW);
    const rested = before.mark !== null && after.mark === null;
    const gained = new Decimal(after.gain).sub(before.gain);
    const neckDone = this.rules.lull ? gained.gt(0) && (rested || (!this.tb && this.unfold.kind !== HEADS)) : !this.tb && this.unfold.clean && this.unfold.kind !== HEADS;
    this.pop(this.count(neckDone && Boolean(this.rules.lull), rested ? gained.add(this.n0) : null));
    if (this.rules.torch && cutNeck && !this.reached) this.attempt("torch");
    if (this.rules.lull && neckDone && !this.reached) this.attempt("lull");
    if (this.rules.blood && after.regrew > 0 && !this.reached) this.attempt("blood");
    if (this.rules.volley && focus > 0 && !this.reached && this.style !== "apollo") this.attempt("volley");
  }

  /** Writes the hydra as an ordinal while its counts are exact. */
  private spell(): void {
    const el = this.ui.duel.shape;
    if (!el) return;
    const html = !this.tb && this.vast.size === 0 && this.battle.n.isFinite() ? toHtml(this.battle.ord, 6, 4) : "";
    if (html === this.shapeHtml) return;
    this.shapeHtml = html;
    el.innerHTML = html;
  }

  private attempt(rule: RuleId): void {
    const strong = !this.seen.has(rule);
    if (!strong && rule === "volley") return;
    if (strong && this.holding()) this.queue.push(act(rule, strong));
    else this.begin(act(rule, strong));
  }

  private stump(): boolean {
    if (this.tb) return cutDepth(this.tb.term, this.fighter.canopy) === 2;
    const ord = this.battle.ord;
    const t = ord[this.fighter.canopy ? 0 : ord.length - 1];
    return !!t && !isZero(t.exp) && isSucc(t.exp);
  }

  private advance(): void {
    if (this.tb) {
      this.tb = this.termUnfold.step(this.tb, this.rules, this.fighter, true, false);
      return;
    }
    const before = this.battle;
    if (before.ord.length === 0) return;
    this.battle = this.razing ? this.unfold.step(before, this.rules, this.fighter, 5, this.target) : this.whole ? this.unfold.sweep(before, this.rules, this.fighter, this.target) : this.unfold.step(before, this.rules, this.fighter, 1, this.target);
    this.mark(before, this.battle);
  }

  private pop(counted: boolean): void {
    if (counted) this.fx.sparks(this.cutX, this.cutY, 22, ROLE.hydra, this.counterX, this.counterY, this.whole ? 2 : 1, SPARK_SECONDS);
  }

  private aim(focus: number): void {
    const view = this.view;
    const a = Math.max(-FAN, Math.min(FAN, view.restAngle(focus)));
    const r = view.rim + RIM_GAP;
    if (!this.rimSet) {
      this.rimSet = true;
      this.rimAngle.set(a);
      this.rimR.set(r);
      this.faceX.set(view.screenX(focus));
      this.faceY.set(view.screenY(focus));
    }
    const w = RIM_W * this.strikes.swift;
    const angle = this.rimAngle.step(a, w, this.dt);
    const radius = this.rimR.step(r, w, this.dt);
    this.goalX = view.polarX(angle, radius);
    this.goalY = view.polarY(angle, radius);
    this.token.face(this.faceX.step(view.screenX(focus), FACE_W, this.dt), this.faceY.step(view.screenY(focus), FACE_W, this.dt));
    this.neckPoint(focus);
    this.strikes.target(view.screenX(focus), view.screenY(focus), this.neckX, this.neckY, view.neckAngle(focus));
  }

  private neckPoint(focus: number): void {
    const view = this.view;
    const hx = view.screenX(focus);
    const hy = view.screenY(focus);
    const p = this.buf.parent[focus];
    const dx = hx - view.screenX(p);
    const dy = hy - view.screenY(p);
    const far = dx * dx + dy * dy > 64;
    this.neckX = far ? hx - dx * (1 - CUT_AT) : hx;
    this.neckY = far ? hy - dy * (1 - CUT_AT) : hy;
  }

  private cut(focus: number): void {
    this.cutX = this.view.screenX(focus);
    this.cutY = this.view.screenY(focus);
    const slot = this.view.slotOf(focus);
    this.strikes.hit(this.gap(), slot, this.view.slotKey(slot), this.whole ? 2 : 1);
  }

  private descend(): void {
    const tb = this.tb;
    if (!tb) return;
    const elapsed = this.descentMs + this.play.clock;
    const beats = Math.min(this.layers, SHAVE_BEATS);
    const due = Math.min(this.layers, Math.ceil(((Math.floor(elapsed / SHAVE_MS) + 1) * this.layers) / beats));
    if (this.shaved < due) {
      let term = tb.term;
      for (; this.shaved < due; this.shaved++) term = shaveTerm(term, termDepth(term));
      this.tb = { term, n: tb.n, regrew: tb.regrew, gain: tb.gain, mark: tb.mark };
      this.show();
      this.token.strike();
      sound.play("strike");
    }
    const s = Math.min(1, elapsed / this.descentMs);
    const a = this.sweepFrom + (this.sweepTo - this.sweepFrom) * s * s * (3 - 2 * s);
    this.goalX = this.view.polarX(a, this.sweepR);
    this.goalY = this.view.polarY(a, this.sweepR);
    this.token.face(this.view.polarX(a, 0), this.view.polarY(a, 0));
  }

  private finishing(): void {
    const view = this.view;
    if (this.play.clock < 0) return this.descend();
    const t = Math.min(1, this.play.clock / VIEW.duelFinishMs);
    if (this.collectPending) {
      this.collectPending = false;
      if (view.popCount === 0) view.collectHeads();
      if (this.descentMs > 0) [this.sweepFrom, this.sweepTo] = [this.sweepTo, this.sweepFrom];
    }
    const swept = Math.min(1, t / POP_SPREAD);
    if (swept < 1 && view.popCount > 0) {
      const a = this.sweepFrom + (this.sweepTo - this.sweepFrom) * swept * swept * (3 - 2 * swept);
      this.goalX = view.polarX(a, this.sweepR);
      this.goalY = view.polarY(a, this.sweepR);
      this.token.face(view.polarX(a, 0), view.polarY(a, 0));
    }
    const due = Math.min(view.popCount, Math.floor(swept * view.popCount) + 1);
    if (this.popped < due || t >= 1) this.measureCounter();
    if (this.popped < due) this.token.strike();
    const arrowStride = view.popCount > 12 ? 2 : 1;
    for (; this.popped < due; this.popped++) {
      const i = this.sweepTo < this.sweepFrom ? view.popCount - 1 - this.popped : this.popped;
      if (!this.reached) view.popOne(view.popSlot[i]);
      if (this.strikes.far && this.popped % arrowStride === 0) this.strikes.volleyShot(view.popX[i], view.popY[i]);
      this.fx.pop(view.popX[i], view.popY[i], 26, view.popTint[i], this.counterX, this.counterY, 1);
      sound.play("count", view.popX[i], Math.min(this.popped, 6));
    }
    const steps = Math.min(CLIMB, this.reach - this.climbFrom);
    const step = Math.min(steps, Math.floor(t * (steps + 1)));
    const until = this.climbFrom + Math.ceil((step * (this.reach - this.climbFrom)) / Math.max(1, steps));
    if (this.goalAt < until) {
      this.setLive(strengthHtml(this.goals[until - 1]));
      this.pass(this.goals[until - 1]);
    }
    if (t >= POP_SPREAD && this.buf.count > 1 && !this.reached) {
      this.buf.reset();
      this.buf.layout();
      view.apply(this.buf);
    }
    if (t < 1) return;
    this.play.hold(this.reached ? WON_HOLD_MS : undefined);
    this.write(this.finalHtml);
    if (this.gained) this.ui.duel.goal.classList.add("won");
    this.ui.duel.verdict.innerHTML = this.verdict;
    this.fx.ring(this.counterX, this.counterY, 90, this.tint);
    this.view.feel(this.gained ? EXCITED : SAD, 1.1, this.counterX, this.counterY, 3.5);
    if (!this.gained) sound.play("miss", this.counterX);
  }

  private slain(): boolean {
    return this.tb ? this.tb.term.length === 0 : isZero(this.battle.ord);
  }

  private fastForward(): void {
    if (this.winState) {
      this.battle = this.winState;
      this.reached = true;
    }
    for (let k = 0; k < FORWARD && !this.reached && !this.tb && this.battle.ord.length > 0; k++) {
      this.battle = this.unfold.step(this.battle, this.rules, this.fighter, 5, this.target);
      this.arrive();
    }
    if (!this.reached) return;
    this.show();
    this.count(false, null);
  }

  private arrive(): void {
    if (!this.target || this.reached) return;
    const s = this.strength();
    if (!s || cmpStrength(s, this.target) < 0) return;
    this.reached = true;
    if (this.winState) this.battle = this.winState;
    else this.finalHtml = strengthHtml(s);
  }

  private finish(): void {
    const duel = this.ui.duel;
    duel.end.hidden = true;
    this.ticks = 0;
    this.drained = 0;
    this.held = null;
    this.rushing = false;
    this.queue.length = 0;
    this.acts.length = 0;
    this.strikes.abort();
    if (this.target && !this.reached && !this.collapsed) this.fastForward();
    this.sum = "";
    duel.total.textContent = "";
    duel.count.classList.remove("frozen");
    const over = this.reached || this.slain() || this.collapsed;
    this.layers = !over && this.tb ? termDepth(this.tb.term) - 1 : 0;
    this.shaved = 0;
    this.descentMs = Math.min(this.layers, SHAVE_BEATS) * SHAVE_MS;
    this.play.finish(over, this.descentMs);
    this.collectPending = this.descentMs > 0;
    if (this.reached || this.collectPending) this.view.popCount = 0;
    else this.view.collectHeads();
    this.popped = 0;
    if (this.reached) this.reach = this.goalAt;
    this.climbFrom = this.goalAt;
    this.sweepFrom = this.rimSet ? this.rimAngle.value : FAN;
    this.sweepTo = this.sweepFrom > 0 ? -FAN : FAN;
    this.sweepR = this.view.rim + RIM_GAP;
  }

  private end(): void {
    this.active = false;
    this.ui.duel.end.hidden = true;
    this.token.hide();
    this.strikes.hide();
    this.ui.duel.root.hidden = true;
    this.view.setPale(false);
    this.view.heal();
    this.onDone();
  }

  /** Rebuilds the hydra and carries node identity from the last frame. */
  private show(mode = STILL, left = 0, cut = -1): void {
    if (this.tb) {
      buildPsi(this.buf, cappedTree(this.tb.term, VIEW.maxNodes - 1, this.fighter.canopy), this.fighter.canopy);
      this.lineage.carry(this.buf, cut);
      this.view.apply(this.buf, false, this.lineage);
      return;
    }
    this.fronds.build(this.buf, this.terms(this.held ?? this.battle, this.drained), this.fighter.canopy, mode, left);
    this.view.apply(this.buf, false, this.fronds.carried ? this.fronds : null);
  }

  private measureCounter(): void {
    const duel = this.ui.duel;
    const r = (this.sum ? duel.total : duel.count).getBoundingClientRect();
    this.counterX = r.left + r.width / 2;
    this.counterY = r.top + r.height / 2;
  }

  private strength(): Strength | null {
    if (!this.tb) return tally(this.rules, this.fighter, this.battle);
    const c = shownTerm(this.tb, this.rules, this.n0);
    return Number.isFinite(c) ? { kind: "num", mag: new Decimal(c) } : null;
  }

  private playAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
    prev?.cancel();
    return reducedMotion() ? null : el.animate(frames, ms);
  }

  private setLive(html: string, dropped = false): void {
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
    const width = el.offsetWidth;
    if (width > this.room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * this.room) / width}px`;
  }

  private count(lulling: boolean, peak: Decimal | null): boolean {
    const s = this.strength();
    const html = s ? strengthHtml(s) : "…";
    const state = this.tb ?? this.battle;
    const split = Boolean(this.rules.lull || this.fighter.canopy || this.rules.blood);
    const curVal = peak ?? new Decimal(this.rules.lull && !state.mark ? this.n0 : state.n);
    const curNum = curVal.isFinite() ? curVal.toNumber() : Infinity;
    const dropped = Boolean(this.rules.blood && curNum < this.prevLiveN);
    this.prevLiveN = curNum;
    const live = !split ? html : curVal.isFinite() ? bigText(curVal) : this.live;
    const moved = html !== (split ? this.banked || this.sum || numText(this.n0) : this.live);
    if (live !== this.live) this.setLive(live, dropped);
    if (split && moved) {
      if (lulling) this.banked = html;
      else this.setSum(html);
    }
    this.measureCounter();
    if (s) this.pass(s);
    return moved;
  }

  private pass(s: Strength): void {
    const from = this.goalAt;
    let fresh = false;
    for (; this.goalAt < this.goals.length && cmpStrength(s, this.goals[this.goalAt]) >= 0; this.goalAt++) fresh ||= this.won[this.goalAt];
    if (this.goalAt === from) return;
    if (fresh) {
      this.ui.duel.goal.classList.add("won");
      this.fx.ring(this.counterX, this.counterY, 110, ROLE.currency);
    }
    sound.play(fresh ? "win" : "goal", this.counterX);
    if (this.sum) this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, BUMP, BUMP_MS);
    else this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, BUMP, BUMP_MS);
    this.view.feel(EXCITED, 0.9, this.counterX, this.counterY, 1.2);
  }
}
