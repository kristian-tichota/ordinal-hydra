import Decimal from "break_eternity.js";
import type { Container } from "pixi.js";
import { sound } from "../audio/sound";
import { ABILITY_CUES, ASPECTS, DUEL_LEVELS, OPPONENTS, PERKS, ROLE, type RuleId, SOLARIZED, type Style, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent, regrowthLabel } from "../game/arena";
import { BLOW, type Battle, type DuelLevel, type Fighter, HEADS, NECKS, type Rules, type Strength, type TermBattle, TermUnfold, Unfold, VISIBLE, cmpStrength, cutDepth, seek, shaveTerm, shownTerm, strengthHtml, tally, termDepth, windingDown, windingDownTerm } from "../math/battle";
import { bigText, numText } from "../math/magnitude";
import { isSucc, isZero } from "../math/ordinal";
import { cappedTree } from "../math/psi";
import { ICON, goalHtml, rewardHtml } from "../ui/format";
import { replay } from "../ui/dom";
import type { Ui } from "../ui/ui";
import { Feats } from "./feats";
import { FoeToken } from "./foe";
import { Lineage } from "./lineage";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { EXCITED, HAPPY, SAD, SCARED, SLEEPY } from "./mood";
import { BLOWS, FINISH, HOLD, Playback } from "./playback";
import { Spring } from "./spring";
import { HOVER, Strikes } from "./strikes";
import type { Textures } from "./textures";
import { TreeBuf, buildOrd, buildPsi } from "./tree";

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
const REFOLD_MS = 360;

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
  private refoldMs = 0;
  private readonly badge = document.createElement("div");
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
  private levelAnim: Animation | null = null;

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
    this.refoldMs = 0;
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
    if (duel.level) duel.level.hidden = over;
    this.token.setLevel(1);
    this.renderLevel(1, false);
    duel.end.hidden = over;
    this.live = numText(f.rawN0);
    this.write(this.live);
    this.sum = "";
    duel.total.textContent = "";
    duel.verdict.textContent = "";
    duel.count.classList.toggle("frozen", f.canopy && !f.pulse && !this.rules.blood);
    this.show();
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
    s.sync(this.gap(), this.play.literal || this.easing(), this.rimAngle.value, this.view.scale, dt, this.play.level);
  }

  private easing(): boolean {
    return this.tb ? windingDownTerm(this.tb) : windingDown(this.battle, this.rules, this.fighter);
  }

  private renderLevel(level: DuelLevel, pulse: boolean): void {
    const el = this.ui.duel.level;
    if (!el) return;
    const spec = DUEL_LEVELS[level - 1];
    const pips = DUEL_LEVELS.map((d, i) => `<span class="${i + 1 === level ? "lv-pip now" : i + 1 < level ? "lv-pip done" : "lv-pip"}">${d.roman}</span>`).join("");
    el.innerHTML = `${pips}<span class="lv-name">${spec.name}</span>`;
    if (pulse) this.levelAnim = this.playAnim(el, this.levelAnim, BUMP, BUMP_MS);
  }

  private onLevelUp(): void {
    const lv = this.play.level;
    this.token.setLevel(lv);
    this.renderLevel(lv, true);
    this.fx.ring(this.token.restX, this.token.restY, 40 + 8 * lv, this.tint);
    if (lv >= 3) this.fx.ring(this.token.restX, this.token.restY, 58 + 10 * lv, this.tint, 0.08);
    sound.play("rise", this.token.restX, lv - 2, 0.85);
    this.view.feel(SCARED, 0.55, this.token.restX, this.token.restY, 1.1);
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
    if (this.refoldMs > 0 && (this.refoldMs -= dt * 1000) <= 0) this.show();
    if (play.consumeLevelUp()) this.onLevelUp();
    const focus = this.buf.focus;
    const ready = !play.stalled || this.beat > 0;
    if (ready && focus > 0) this.aim(focus);
    if (ready) this.view.threaten(this.token.x, this.token.y, focus);
    this.steer(dt);
    if (play.strikes()) this.land(focus);
    if (this.reached || this.collapsed) return this.finish();
    if (!play.blowOver(this.easing())) return;
    if (play.consumeLevelUp()) this.onLevelUp();
    this.beat++;
    this.struck = false;
    if (this.slain() || play.spent) this.finish();
  }

  private land(focus: number): void {
    const lv = this.play.level;
    this.struck = true;
    if (focus > 0) {
      this.cut(focus);
      this.view.hit(focus);
      sound.play("strike", this.cutX, Math.max(0, lv - 2), 0.85 + 0.06 * lv);
      sound.play("cut", this.cutX, Math.min(6, Math.max(0, this.buf.depth[focus]! - 1)));
    }
    const before = this.tb ?? this.battle;
    const stump = this.stump();
    const neck = this.neckAhead();
    this.stumpAngle = focus > 0 ? this.view.rootAngle(focus) : 0;
    this.advance();
    this.arrive();
    this.show(focus);
    const after = this.tb ?? this.battle;
    if (after.collapsed) {
      this.collapsed = true;
      this.view.setPale(true);
      this.view.feel(SAD, 1.4, NaN, NaN, 2.8);
      this.count(false, new Decimal(0));
      return;
    }
    if (focus > 0 && lv >= 2 && this.unfold.kind >= HEADS) {
      this.fx.ring(this.cutX, this.cutY, 18 + 6 * lv, this.tint);
      if (lv >= 4 && this.unfold.kind >= NECKS) this.fx.ring(this.cutX, this.cutY, 32 + 8 * lv, this.tint, 0.07);
    }
    const cutNeck = stump && (this.tb !== null || this.unfold.kind === BLOW);
    const rested = before.mark !== null && after.mark === null;
    const gained = new Decimal(after.gain).sub(before.gain);
    const neckDone = this.rules.lull ? gained.gt(0) && (rested || (!this.tb && this.unfold.kind !== HEADS)) : !this.tb && this.unfold.clean && this.unfold.kind !== HEADS;
    this.pop(this.count(neckDone && Boolean(this.rules.lull), rested ? gained.add(this.n0) : null));
    if (this.rules.torch && cutNeck && !this.reached) this.attempt("torch");
    if (this.rules.lull && neckDone && !this.reached) this.attempt("lull");
    if (this.rules.blood && after.regrew > 0 && !this.reached) this.attempt("blood");
    if (this.rules.volley && focus > 0 && !this.reached && this.style !== "apollo") this.attempt("volley");
    const copies = after.regrew;
    const curbed = (this.fighter.divisor > 1 || this.fighter.pulse) && neck && (this.tb !== null || this.unfold.kind === BLOW);
    this.badge.hidden = copies <= 1 && !curbed;
    if (this.badge.hidden) return;
    this.badge.textContent = Number.isFinite(copies) ? `×${numText(copies)}` : "×∞";
    this.badge.style.left = `${this.cutX}px`;
    this.badge.style.top = `${this.cutY}px`;
    replay(this.badge, "pop");
  }

  private attempt(rule: RuleId): void {
    const strong = !this.seen.has(rule);
    if (!strong && rule === "volley") return;
    if (strong && this.holding()) this.queue.push(act(rule, strong));
    else this.begin(act(rule, strong));
  }

  private neckAhead(): boolean {
    if (this.tb) return this.tb.term.length > 0 && cutDepth(this.tb.term, this.fighter.canopy) > 1;
    const ord = this.battle.ord;
    const t = ord[this.fighter.canopy ? 0 : ord.length - 1];
    return !!t && !isZero(t.exp);
  }

  private stump(): boolean {
    if (this.tb) return cutDepth(this.tb.term, this.fighter.canopy) === 2;
    const ord = this.battle.ord;
    const t = ord[this.fighter.canopy ? 0 : ord.length - 1];
    return !!t && !isZero(t.exp) && isSucc(t.exp);
  }

  private advance(): void {
    const play = this.play;
    if (this.tb) {
      const steps = play.level >= 4 ? 2 : 1;
      for (let k = 0; k < steps && !this.slain() && !this.passed() && !this.tb.collapsed; k++) this.tb = this.termUnfold.step(this.tb, this.rules, this.fighter, play.level === 1, play.level >= 5);
      return;
    }
    if (this.battle.ord.length === 0) return;
    this.battle = this.unfold.step(this.battle, this.rules, this.fighter, play.level, this.target);
  }

  private passed(): boolean {
    if (!this.target || this.reached) return false;
    const s = this.strength();
    return !!s && cmpStrength(s, this.target) >= 0;
  }

  private pop(counted: boolean): void {
    if (counted) this.fx.sparks(this.cutX, this.cutY, 22, ROLE.hydra, this.counterX, this.counterY, this.play.level >= 5 ? 3 : this.play.level >= 3 ? 2 : 1, SPARK_SECONDS);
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
    this.strikes.hit(this.gap(), slot, this.view.slotKey(slot), this.play.level);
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
    this.refoldMs = 0;
    duel.end.hidden = true;
    if (duel.level) duel.level.hidden = true;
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

  /** Rebuilds the hydra, carrying node identity from the last frame; cut is that frame's index of the head just cut. */
  private show(cut = -1): void {
    const lift = cut > 0 ? Math.max(0, this.buf.depth[cut]! - 1) : 0;
    if (this.tb) buildPsi(this.buf, cappedTree(this.tb.term, VIEW.maxNodes - 1, this.fighter.canopy), this.fighter.canopy, lift);
    else buildOrd(this.buf, this.battle.ord, VISIBLE, this.fighter.canopy, -1, lift);
    this.lineage.carry(this.buf, cut);
    this.view.apply(this.buf, false, this.lineage);
    this.refoldMs = this.buf.lifted ? Math.min(REFOLD_MS, this.gap() * 0.7) : 0;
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
