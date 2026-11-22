import Decimal from "break_eternity.js";
import type { Container } from "pixi.js";
import { OPPONENTS, ROLE, type RuleId, SOLARIZED, type Style, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent, regrowthLabel } from "../game/arena";
import { BLOW, BRISK, type Battle, type Fighter, GRAFT_DEPTH, HEADS, LITERAL, PACED, type Regrowth, type Rules, type Strength, type TermBattle, Unfold, VISIBLE, cmpStrength, cutDepth, seek, shaveTerm, shown, shownTerm, strengthHtml, strikeTerm, tally, termDepth, weaken } from "../math/battle";
import { bigText, numText } from "../math/magnitude";
import { isSucc, isZero } from "../math/ordinal";
import { cappedTree } from "../math/psi";
import { ICON, rewardHtml } from "../ui/format";
import { replay } from "../ui/dom";
import type { Ui } from "../ui/ui";
import { AEGIS } from "./charms";
import { Feats, charmOf } from "./feats";
import { FoeToken } from "./foe";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { EXCITED, HAPPY, SAD, SCARED, SLEEPY } from "./mood";
import { BLOWS, FINISH, HOLD, Playback } from "./playback";
import { Spring } from "./spring";
import { HOVER, Strikes } from "./strikes";
import type { Textures } from "./textures";
import { TreeBuf, buildOrd, buildPsi } from "./tree";

const RULES: readonly RuleId[] = ["drain", "lull", "volley", "torch"];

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
const BLOW_GROWTH = 1.03;
const CLIMB_BEATS = 50;
const CLIMB_TOP = 1e15;
const CLIMB = 4;
const COUNT_PAD = 28;
const ACT_SECONDS = 0.9;
const WON_HOLD_MS = 2000;
const FORWARD = 400;
const BRIEF_SECONDS = 0.35;
const LAND_AT = 0.5;
const LULL_DROWSY_AT = 0.28;
const SHAVE_MS = 260;
const SHAVE_BEATS = 8;

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An opponent ability in play, aimed where it began; brace is the hydra paying for the charms that will hold. */
interface Act {
  rule: RuleId | "brace";
  held: boolean;
  strong: boolean;
  x: number;
  y: number;
  /** Polar angle of the root neck under the cut. */
  angle: number;
  clock: number;
  warned: boolean;
  landed: boolean;
}

function act(rule: RuleId | "brace", held: boolean, strong: boolean): Act {
  return { rule, held, strong, x: 0, y: 0, angle: 0, clock: 0, warned: false, landed: false };
}

/** Plays a finished Arena battle on the hydra: the opponent's abilities, then snapshots that each change it visibly, then its result. */
export class DuelShow {
  active = false;
  private readonly play = new Playback();
  private readonly unfold = new Unfold();
  private climbTop = new Decimal(CLIMB_TOP);
  private readonly token: FoeToken;
  private readonly strikes: Strikes;
  private readonly feats: Feats;
  private readonly buf = new TreeBuf();
  private readonly badge = document.createElement("div");
  private fighter: Fighter = { ord: [], term: null, label: "", n0: 0, regrowth: { kind: "lin" } };
  private battle: Battle = { ord: [], n: new Decimal(0), regrew: 0, gain: new Decimal(0), mark: null };
  private tb: TermBattle | null = null;
  private target: Strength | null = null;
  private winState: Battle | null = null;
  private reached = false;
  private n0 = 0;
  private goals: Strength[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private reach = 0;
  private climbFrom = 0;
  private style: Style = "heracles";
  private rules: Rules = {};
  private foe: Rules = {};
  private regrowth: Regrowth = { kind: "lin" };
  private rung: Regrowth = { kind: "lin" };
  private ladder: readonly Regrowth[] = [];
  private rungLabel: HTMLElement | null = null;
  private readonly queue: Act[] = [];
  private readonly acts: Act[] = [];
  private readonly seen = new Set<RuleId>();
  private banked: string | null = null;
  private popped = 0;
  private collectPending = false;
  private gained = false;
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
  private rungAnim: Animation | null = null;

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
    this.badge.className = "badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
    ui.duel.end.addEventListener("click", () => this.skip());
  }

  setTheme(dark: boolean): void {
    this.token.setTheme(dark ? SOLARIZED.base03 : SOLARIZED.base3);
    this.strikes.setTheme(dark ? SOLARIZED.base03 : SOLARIZED.base3);
  }

  start(result: DuelResult, onDone: () => void): void {
    const spec = opponent(result.style);
    const f = result.fighter;
    const raw = result.raw;
    this.style = result.style;
    this.rules = result.rules;
    this.foe = spec.rules;
    this.regrowth = f.regrowth;
    this.rung = raw.regrowth;
    this.ladder = result.ladder;
    this.fighter = f;
    this.n0 = f.n0;
    this.battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    this.tb = f.term ? { term: raw.term ?? f.term, n: f.n0, regrew: 0, gain: 0, mark: null } : null;
    this.unfold.reset();
    const tier = result.after > result.before ? spec.tiers[result.before] : result.psiAfter > result.psiBefore ? spec.psiTiers[result.psiBefore] : undefined;
    this.target = tier ? goalStrength(tier.goal) : null;
    this.winState = this.target?.kind === "num" && !f.term ? seek(this.battle, this.rules, this.regrowth, this.n0, this.target.mag) : null;
    this.reached = false;
    const end0 = this.target ?? result.strength;
    this.climbTop = end0.kind === "num" && end0.mag.lt(CLIMB_TOP) ? end0.mag : new Decimal(CLIMB_TOP);
    this.goals = [];
    this.won = [];
    this.ladderGoals(spec.tiers, result.before, result.after);
    this.ladderGoals(spec.psiTiers, result.psiBefore, result.psiAfter);
    this.goalAt = 0;
    const end = this.target ?? result.strength;
    this.reach = this.goals.filter((g) => cmpStrength(end, g) >= 0).length;
    this.beat = 0;
    this.struck = false;
    this.opening();
    const over = this.slain();
    this.play.start(over);
    this.collectPending = over;
    this.popped = 0;
    this.onDone = onDone;
    this.rimSet = false;
    this.finalHtml = strengthHtml(end);
    const gained = result.after > result.before || result.psiAfter > result.psiBefore;
    this.gained = gained;
    const reward = gained ? ` · ${rewardHtml(result.laurels, result.apples)}` : "";
    const record = f.term ? `ψ ${result.psiAfter}/${spec.psiTiers.length}` : `${result.after}/${spec.tiers.length}`;
    this.verdict = `${record}${reward}${result.perks.length ? ` · ${ICON.perk}` : ""}`;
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
    duel.who.innerHTML = `${spec.name} · r(n) = <b>${regrowthLabel(this.rung)}</b>`;
    this.rungLabel = duel.who.querySelector("b");
    this.live = numText(raw.n0);
    this.write(this.live);
    this.sum = "";
    duel.total.textContent = "";
    duel.verdict.textContent = "";
    duel.count.classList.toggle("frozen", !!this.rules.volley);
    this.show();
  }

  /** Speeds the remaining battle up. */
  hurry(): void {
    this.play.hurry();
  }

  /** Jumps to the result, or closes the result. */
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

  /** Glides the tool base and syncs strike parameters. */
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
    s.sync(this.gap(), this.play.literal, this.rimAngle.value, this.view.scale, dt);
  }

  /** Returns the length of the current beat in ms, as the playback times it. */
  private gap(): number {
    return this.play.beatMs;
  }

  /** Lists the goals of a tier ladder above the starting counter; those from index from up to to are newly won. */
  private ladderGoals(tiers: readonly TierSpec[], from: number, to: number): void {
    const start: Strength = { kind: "num", mag: new Decimal(this.n0) };
    tiers.forEach((tier, i) => {
      const goal = goalStrength(tier.goal);
      if (cmpStrength(goal, start) <= 0) return;
      this.goals.push(goal);
      this.won.push(i >= from && i < to);
    });
  }

  /** Queues what happens before the first blow: charms brace, then Drain, Lull, and a held Volley. */
  private opening(): void {
    this.queue.length = 0;
    this.acts.length = 0;
    this.seen.clear();
    this.banked = null;
    if (RULES.some((r) => this.foe[r] && !this.rules[r])) this.queue.push(act("brace", true, true));
    for (const rule of RULES) {
      const held = !this.rules[rule];
      if (this.foe[rule] && (rule === "drain" || rule === "lull" || (rule === "volley" && held))) this.queue.push(act(rule, held, true));
    }
  }

  /** Advances the abilities in play, starts the next queued one once no strong one plays, and holds the blows while one does. */
  private perform(dt: number): void {
    const acts = this.acts;
    let kept = 0;
    for (let i = 0; i < acts.length; i++) {
      const a = acts[i];
      const span = a.strong ? ACT_SECONDS : BRIEF_SECONDS;
      a.clock += dt;
      if (!a.warned && a.rule === "lull" && a.held && a.clock >= span * LULL_DROWSY_AT) {
        a.warned = true;
        this.view.feel(SLEEPY, 1.3, NaN, NaN, 0.45);
      }
      if (!a.landed && a.clock >= span * LAND_AT) this.landAct(a);
      if (a.clock < span) acts[kept++] = a;
    }
    acts.length = kept;
    if (!this.holding() && this.queue.length > 0) this.begin(this.queue.shift()!);
    this.play.stalled = this.holding();
  }

  /** Whether a strong ability is in play. */
  private holding(): boolean {
    for (let i = 0; i < this.acts.length; i++) if (this.acts[i].strong) return true;
    return false;
  }

  /** Starts an ability at the last cut, or at the aegis for a held Volley. */
  private begin(a: Act): void {
    const aegis = a.rule === "volley" && a.held;
    a.x = aegis ? this.view.charmX(AEGIS) : this.cutX;
    a.y = aegis ? this.view.charmY(AEGIS) : this.cutY;
    a.angle = this.stumpAngle;
    this.acts.push(a);
    if (a.rule === "brace") return;
    this.seen.add(a.rule);
    this.feats.cast(a.rule, a.held, this.token.restX, this.token.restY, a.x, a.y, a.strong, a.angle);
  }

  /** Applies what an ability does at its peak: its effect, or the charm that holds against it. */
  private landAct(act: Act): void {
    const view = this.view;
    act.landed = true;
    if (act.rule === "brace") {
      for (const rule of RULES) {
        if (!this.foe[rule] || this.rules[rule]) continue;
        view.flashCharm(charmOf(rule));
        this.stepRung();
      }
      return;
    }
    if (act.held) {
      this.feats.land(act.rule, this.token.restX, this.token.restY, act.x, act.y, act.strong);
      return view.feel(act.rule === "lull" ? EXCITED : HAPPY, 1.2, NaN, NaN, 1.8);
    }
    if (act.rule === "drain") {
      this.stepRung();
      view.setPale(true);
      view.feel(SAD, 1, NaN, NaN, 2.4);
      if (this.tb && this.tb.term !== this.fighter.term && this.fighter.term) {
        this.tb = { ...this.tb, term: this.fighter.term };
        this.show();
      }
    } else if (act.rule === "lull") {
      view.feel(SLEEPY, 1.6, NaN, NaN, act.strong ? 4 : 3);
      this.lulled();
    } else if (act.rule === "torch") {
      view.sear(act.angle);
      view.feel(SCARED, 0.8, act.x, act.y, 1.2);
    }
  }

  /** Lowers the shown regrowth one owned rung. */
  private stepRung(): void {
    this.rung = weaken(this.rung, this.ladder);
    if (!this.rungLabel) return;
    this.rungLabel.textContent = regrowthLabel(this.rung);
    this.rungAnim = this.playAnim(this.rungLabel, this.rungAnim, FALL, FALL_MS);
  }

  /** Drops the live counter back to its start and banks what it earned in the total. */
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
    if (ready && focus > 0) this.aim(focus);
    if (ready) this.view.threaten(this.token.x, this.token.y, focus);
    this.steer(dt);
    if (play.strikes()) this.land(focus);
    if (this.reached) return this.finish();
    if (!play.blowOver()) return;
    this.beat++;
    this.struck = false;
    if (this.slain() || this.tooDeep() || play.spent) this.finish();
    else if (play.long && this.ui.duel.end.hidden) this.ui.duel.end.hidden = false;
  }

  /** Lands one snapshot: the cut falls, the hydra regrows, the counters move, and the opponent's abilities answer. */
  private land(focus: number): void {
    this.struck = true;
    if (focus > 0) this.cut(focus);
    if (focus > 0) this.view.hit(focus);
    const before = this.tb ?? this.battle;
    const stump = this.stump();
    this.stumpAngle = focus > 0 ? this.view.rootAngle(focus) : 0;
    this.advance();
    this.arrive();
    this.show();
    const after = this.tb ?? this.battle;
    const cutNeck = stump && (this.tb !== null || this.unfold.kind === BLOW);
    const rested = before.mark !== null && after.mark === null;
    const gained = new Decimal(after.gain).sub(before.gain);
    const neckDone = this.rules.lull ? gained.gt(0) && (rested || (!this.tb && this.unfold.kind !== HEADS)) : !this.tb && this.unfold.clean && this.unfold.kind !== HEADS;
    this.pop(this.count(neckDone && !!this.rules.lull, rested ? gained.add(this.n0) : null));
    if (this.foe.torch && cutNeck && !this.reached) this.attempt("torch");
    if (this.foe.lull && neckDone && !this.reached) this.attempt("lull");
    if (this.foe.volley && focus > 0 && !this.reached && !(this.style === "apollo" && this.rules.volley)) this.attempt("volley");
    const run = this.tb ? undefined : this.battle.ord[this.rules.volley ? 0 : this.battle.ord.length - 1];
    const copies = Math.max(after.regrew, run && run.coef > VISIBLE ? run.coef : 0);
    this.badge.hidden = copies <= 1;
    if (this.badge.hidden) return;
    this.badge.textContent = `×${numText(copies)}`;
    this.badge.style.left = `${this.cutX}px`;
    this.badge.style.top = `${this.cutY}px`;
    replay(this.badge, "pop");
  }

  /** Plays an ability after a blow: in full the first time, after any other full one; later briefly only where it changes the hydra. */
  private attempt(rule: RuleId): void {
    const held = !this.rules[rule];
    const strong = !this.seen.has(rule);
    if (!strong && (held || rule === "volley")) return;
    if (strong && this.holding()) this.queue.push(act(rule, held, strong));
    else this.begin(act(rule, held, strong));
  }

  /** Whether the next blow cuts a head that sits directly on a root neck. */
  private stump(): boolean {
    if (this.tb) return cutDepth(this.tb.term, this.rules.volley === true) === 2;
    const ord = this.battle.ord;
    const t = ord[this.rules.volley ? 0 : ord.length - 1];
    return !!t && !isZero(t.exp) && isSucc(t.exp);
  }

  /** Steps the battle one beat: single blows, then a slow climb toward the goal, then slowly more snapshots per beat. */
  private advance(): void {
    const play = this.play;
    const j = this.beat - VIEW.duelLiteralBeats + 1;
    if (this.tb) {
      const blows = play.literal ? 1 : Math.ceil(BLOW_GROWTH ** Math.max(0, j));
      for (let k = 0; k < blows && !this.slain() && !this.tooDeep() && !this.passed(); k++) this.tb = strikeTerm(this.tb, this.rules, this.regrowth, this.n0, play.literal ? 1 : Infinity);
      return;
    }
    if (play.literal || (j <= CLIMB_BEATS && !play.brisk && this.climb(j))) {
      if (play.literal) this.battle = this.unfold.step(this.battle, this.rules, this.regrowth, this.n0, LITERAL);
      return;
    }
    const steps = Math.ceil(BLOW_GROWTH ** Math.max(0, j - CLIMB_BEATS));
    const tempo = play.brisk ? BRISK : PACED;
    for (let k = 0; k < steps && this.battle.ord.length > 0 && !this.passed(); k++) this.battle = this.unfold.step(this.battle, this.rules, this.regrowth, this.n0, tempo);
  }

  /** Moves the count to beat j's mark on a geometric path to the goal, or by one blow when already past it. */
  private climb(j: number): boolean {
    const { rules, regrowth, n0 } = this;
    if (rules.volley || this.battle.ord.length === 0) return false;
    const now = shown(this.battle, rules, n0);
    if (!now.isFinite() || now.gte(this.climbTop)) return false;
    const mark = this.climbTop.div(n0).pow(j / CLIMB_BEATS).mul(n0);
    if (now.gte(mark)) {
      this.battle = this.unfold.step(this.battle, rules, regrowth, n0, LITERAL);
      return true;
    }
    const next = seek(this.battle, rules, regrowth, n0, mark.ceil());
    if (!next || next === this.battle) return false;
    this.battle = next;
    return true;
  }

  /** Whether the count has reached the duel's goal. */
  private passed(): boolean {
    if (!this.target || this.reached) return false;
    const s = this.strength();
    return !!s && cmpStrength(s, this.target) >= 0;
  }

  /** Sends one sparkle from the cut to the total when a snapshot moved it. */
  private pop(counted: boolean): void {
    if (counted) this.fx.sparks(this.cutX, this.cutY, 22, ROLE.hydra, this.counterX, this.counterY, 1, SPARK_SECONDS);
  }

  /** Moves the tool along the rim to the next cut and faces that head. */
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

  /** Finds the cut point on a neck, CUT_AT of the way from its parent. */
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

  /** Lands the opponent's attack at the cut. */
  private cut(focus: number): void {
    this.cutX = this.view.screenX(focus);
    this.cutY = this.view.screenY(focus);
    const slot = this.view.slotOf(focus);
    this.strikes.hit(this.gap(), slot, this.view.slotKey(slot));
  }

  /** Cuts a Buchholz hydra down to its root heads, a layer or more per beat, while the tool crosses the rim. */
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
    }
    const s = Math.min(1, elapsed / this.descentMs);
    const a = this.sweepFrom + (this.sweepTo - this.sweepFrom) * s * s * (3 - 2 * s);
    this.goalX = this.view.polarX(a, this.sweepR);
    this.goalY = this.view.polarY(a, this.sweepR);
    this.token.face(this.view.polarX(a, 0), this.view.polarY(a, 0));
  }

  /** Sweeps the tool across the rim while the remaining heads pop and the counter climbs to the final count. */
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
    this.ui.duel.verdict.innerHTML = this.verdict;
    this.fx.ring(this.counterX, this.counterY, 90, this.tint);
    this.view.feel(this.gained ? EXCITED : SAD, 1.1, this.counterX, this.counterY, 3.5);
  }

  private slain(): boolean {
    return this.tb ? this.tb.term.length === 0 : isZero(this.battle.ord);
  }

  /** Whether a Buchholz hydra has grown too deep to draw its next cut. */
  private tooDeep(): boolean {
    return !!this.tb && cutDepth(this.tb.term, this.rules.volley === true) > GRAFT_DEPTH;
  }

  /** Jumps a won duel to its winning blow: the exact state, or else the first brisk snapshot past the goal. */
  private fastForward(): void {
    if (this.winState) {
      this.battle = this.winState;
      this.reached = true;
    }
    for (let k = 0; k < FORWARD && !this.reached && !this.tb && this.battle.ord.length > 0; k++) {
      this.battle = this.unfold.step(this.battle, this.rules, this.regrowth, this.n0, BRISK);
      this.arrive();
    }
    if (!this.reached) return;
    this.show();
    this.count(false, null);
  }

  /** Marks the won goal reached once the total passes it, and shows the exact winning state where it is known. */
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
    this.queue.length = 0;
    this.acts.length = 0;
    this.strikes.abort();
    if (this.target && !this.reached) this.fastForward();
    if (this.rungLabel) this.rungLabel.textContent = regrowthLabel(this.regrowth);
    this.sum = "";
    duel.total.textContent = "";
    duel.count.classList.remove("frozen");
    const over = this.reached || this.slain();
    this.layers = !over && this.tb ? termDepth(this.tb.term) - 1 : 0;
    this.shaved = 0;
    this.descentMs = Math.min(this.layers, SHAVE_BEATS) * SHAVE_MS;
    this.play.finish(over, this.descentMs);
    this.badge.hidden = true;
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
    this.badge.hidden = true;
    this.ui.duel.root.hidden = true;
    this.view.setPale(false);
    this.view.heal();
    this.onDone();
  }

  private show(): void {
    if (this.tb) buildPsi(this.buf, cappedTree(this.tb.term, VIEW.maxNodes - 1, this.rules.volley === true), this.rules.volley === true);
    else buildOrd(this.buf, this.battle.ord, VISIBLE, this.rules.volley === true, this.unfold.drawn(this.battle, this.rules));
    this.view.apply(this.buf);
  }

  /** Reads the center of the element that shows the total: the running total when it is shown, else the live counter. */
  private measureCounter(): void {
    const duel = this.ui.duel;
    const r = (this.sum ? duel.total : duel.count).getBoundingClientRect();
    this.counterX = r.left + r.width / 2;
    this.counterY = r.top + r.height / 2;
  }

  /** Returns the exact count of the current snapshot, or null where it has no closed form. */
  private strength(): Strength | null {
    if (!this.tb) return tally(this.rules, this.fighter, this.battle);
    const c = shownTerm(this.tb, this.rules, this.n0);
    return Number.isFinite(c) ? { kind: "num", mag: new Decimal(c) } : null;
  }

  private playAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
    prev?.cancel();
    return reducedMotion() ? null : el.animate(frames, ms);
  }

  private setLive(html: string): void {
    this.live = html;
    this.write(html);
    this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, TICK, TICK_MS);
  }

  private setSum(html: string): void {
    this.sum = html;
    this.ui.duel.total.innerHTML = `Σ ${html}`;
    this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, TICK, TICK_MS);
  }

  /** Writes the live counter and shrinks its font until it fits the stage. */
  private write(html: string): void {
    const el = this.ui.duel.count;
    el.style.fontSize = "";
    el.innerHTML = html;
    const width = el.offsetWidth;
    if (width > this.room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * this.room) / width}px`;
  }

  /** Shows the counters and rings at every tier goal the total passes; returns true when the total moved. */
  private count(lulling: boolean, peak: Decimal | null): boolean {
    const s = this.strength();
    const html = s ? strengthHtml(s) : "…";
    const state = this.tb ?? this.battle;
    const split = !!this.rules.lull || !!this.rules.volley;
    const live = !split ? html : bigText(peak ?? new Decimal(this.rules.lull && !state.mark ? this.n0 : state.n));
    const moved = html !== (split ? this.banked || this.sum || numText(this.n0) : this.live);
    if (live !== this.live) this.setLive(live);
    if (split && moved) {
      if (lulling) this.banked = html;
      else this.setSum(html);
    }
    this.measureCounter();
    if (s) this.pass(s);
    return moved;
  }

  /** Bumps the total once for the tier goals that count s has newly reached, with a gold ring when one of them is newly won. */
  private pass(s: Strength): void {
    const from = this.goalAt;
    let fresh = false;
    for (; this.goalAt < this.goals.length && cmpStrength(s, this.goals[this.goalAt]) >= 0; this.goalAt++) fresh ||= this.won[this.goalAt];
    if (this.goalAt === from) return;
    if (fresh) this.fx.ring(this.counterX, this.counterY, 110, ROLE.currency);
    if (this.sum) this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, BUMP, BUMP_MS);
    else this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, BUMP, BUMP_MS);
    this.view.feel(EXCITED, 0.9, this.counterX, this.counterY, 1.2);
  }
}
