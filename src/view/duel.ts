import Decimal from "break_eternity.js";
import type { Container } from "pixi.js";
import { CHARMS, OPPONENTS, SOLARIZED, type Style, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent, regrowthLabel } from "../game/arena";
import { type Battle, type Fighter, GRAFT_DEPTH, type Regrowth, type Rules, type Strength, type TermBattle, Unfold, VISIBLE, cmpStrength, cutDepth, shown, strengthHtml, strikeTerm, tally } from "../math/battle";
import { numText } from "../math/magnitude";
import { isZero } from "../math/ordinal";
import { cappedTree } from "../math/psi";
import { rewardText } from "../ui/format";
import type { Ui } from "../ui/ui";
import { FoeToken } from "./foe";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { EXCITED, SAD } from "./mood";
import { BLOWS, FINISH, HOLD, Playback } from "./playback";
import { Spring } from "./spring";
import type { Textures } from "./textures";
import { TreeBuf, buildOrd, buildPsi } from "./tree";

const LOOK: Record<Style, { tint: number; aimed: boolean }> = {
  hercules: { tint: SOLARIZED.red, aimed: true },
  orpheus: { tint: SOLARIZED.blue, aimed: false },
  iolaus: { tint: SOLARIZED.orange, aimed: false },
  medea: { tint: SOLARIZED.violet, aimed: false },
  apollo: { tint: SOLARIZED.yellow, aimed: true },
  geryon: { tint: SOLARIZED.magenta, aimed: false },
  ladon: { tint: SOLARIZED.green, aimed: false },
};

const HOME_INSET = 70;
const HOME_HEIGHT = 0.42;
const BUMP: Keyframe[] = [{ transform: "scale(1.3)" }, { transform: "scale(1)" }];
const TICK: Keyframe[] = [{ transform: "scale(1.12)" }, { transform: "scale(1)" }];
const BUMP_MS = 280;
const POP_SPREAD = 0.7;
const POPS_PER_BEAT = 12;
const RIM_GAP = 34;
const RIM_W = 4;
const FACE_W = 8;
const FAN = 1.2;
const CUT_AT = 0.62;
const SLASH = 34;
const SINGLE_BLOWS = 8;
const BLOW_GROWTH = 1.35;
const TERM_BEATS = 16;
const CLIMB = 4;
const COUNT_PAD = 28;

/** Plays a finished Arena battle on the hydra in snapshots that each change it visibly, then shows its result. */
export class DuelShow {
  active = false;
  private readonly play = new Playback();
  private readonly unfold = new Unfold();
  private readonly token: FoeToken;
  private readonly buf = new TreeBuf();
  private readonly badge = document.createElement("div");
  private fighter: Fighter = { ord: [], term: null, label: "", n0: 0, regrowth: { kind: "lin" } };
  private battle: Battle = { ord: [], n: 0, regrew: 0, gain: 0, mark: null };
  private tb: TermBattle | null = null;
  private n0 = 0;
  private goals: Strength[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private reach = 0;
  private climbFrom = 0;
  private style: Style = "hercules";
  private rules: Rules = {};
  private regrowth: Regrowth = { kind: "lin" };
  private popped = 0;
  private collectPending = false;
  private gained = false;
  private html = "";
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
  private beat = 0;
  private room = 0;
  private rimSet = false;
  private sweepFrom = 0;
  private sweepTo = 0;
  private sweepR = 0;
  private readonly rimAngle = new Spring();
  private readonly rimR = new Spring();
  private readonly faceX = new Spring();
  private readonly faceY = new Spring();

  constructor(
    private readonly view: HydraView,
    private readonly fx: Fx,
    private readonly tex: Textures,
    private readonly ui: Ui,
    parent: Container,
  ) {
    this.token = new FoeToken(tex);
    parent.addChild(this.token.layer);
    this.badge.className = "badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
    ui.duel.end.addEventListener("click", () => this.skip());
  }

  setTheme(dark: boolean): void {
    this.token.setTheme(dark ? SOLARIZED.base03 : SOLARIZED.base3);
  }

  start(result: DuelResult, onDone: () => void): void {
    const spec = opponent(result.style);
    const f = result.fighter;
    this.style = result.style;
    this.rules = result.rules;
    this.regrowth = f.regrowth;
    this.fighter = f;
    this.n0 = f.n0;
    this.battle = { ord: f.ord, n: f.n0, regrew: 0, gain: 0, mark: null };
    this.tb = f.term ? { term: f.term, n: f.n0, regrew: 0, gain: 0, mark: null } : null;
    this.unfold.reset();
    this.goals = [];
    this.won = [];
    this.ladder(spec.tiers, result.before, result.after);
    this.ladder(spec.psiTiers, result.psiBefore, result.psiAfter);
    this.goalAt = 0;
    this.reach = this.goals.filter((g) => cmpStrength(result.strength, g) >= 0).length;
    this.beat = 0;
    const over = this.slain();
    this.play.start(over);
    this.collectPending = over;
    this.popped = 0;
    this.onDone = onDone;
    this.rimSet = false;
    this.finalHtml = strengthHtml(result.strength);
    const gained = result.after > result.before || result.psiAfter > result.psiBefore;
    this.gained = gained;
    const reward = gained ? ` · ${rewardText(result.laurels, result.apples)}` : "";
    const record = f.term ? `ψ ${result.psiAfter}/${spec.psiTiers.length}` : `${result.after}/${spec.tiers.length}`;
    this.verdict = `${record}${reward}${result.perks.length ? " · ◆" : ""}`;
    this.tint = LOOK[this.style].tint;
    const vp = this.ui.viewport();
    this.ui.duel.root.style.left = `${vp.x}px`;
    this.ui.duel.root.style.width = `${vp.w}px`;
    this.room = vp.w - COUNT_PAD;
    this.token.show(vp.x + vp.w - HOME_INSET, vp.y + vp.h * HOME_HEIGHT, this.tint, this.tex.emblems[OPPONENTS.indexOf(spec)], LOOK[this.style].aimed);
    this.active = true;
    this.ui.duel.root.hidden = false;
    const charms = CHARMS.filter((c) => spec.rules[c.cancels] && !result.rules[c.cancels]).map((c) => ` · ${c.name}`);
    this.ui.duel.who.textContent = `${spec.name} · r(n) = ${regrowthLabel(f.regrowth)}${charms.join("")}`;
    this.html = numText(f.n0);
    this.write(this.html);
    this.ui.duel.verdict.textContent = "";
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
    this.play.advance(dt);
    this.dt = dt;
    this.token.begin(dt, time);
    this.goalX = this.token.restX;
    this.goalY = this.token.restY;
    if (this.play.phase === BLOWS) this.blows();
    else if (this.play.phase === FINISH) this.finishing();
    else if (this.play.held) return this.end();
    this.token.draw(this.goalX, this.goalY, dt, time);
  }

  /** Lists the goals of a tier ladder above the starting counter; those from index from up to to are newly won. */
  private ladder(tiers: readonly TierSpec[], from: number, to: number): void {
    const start: Strength = { kind: "num", mag: new Decimal(this.n0) };
    tiers.forEach((tier, i) => {
      const goal = goalStrength(tier.goal);
      if (cmpStrength(goal, start) <= 0) return;
      this.goals.push(goal);
      this.won.push(i >= from && i < to);
    });
  }

  private blows(): void {
    const play = this.play;
    const focus = this.buf.focus;
    if (focus > 0) this.aim(focus);
    this.view.threaten(this.token.x, this.token.y, focus);
    if (play.strikes()) this.land(focus);
    if (!play.blowOver()) return;
    this.beat++;
    if (this.slain() || this.tooDeep() || (this.tb && this.beat >= TERM_BEATS) || play.spent) this.finish();
    else if (play.long && this.ui.duel.end.hidden) this.ui.duel.end.hidden = false;
  }

  /** Lands one snapshot: the cut falls, the hydra regrows and the counter moves. */
  private land(focus: number): void {
    this.measureCounter();
    this.token.strike();
    if (focus > 0) this.cut(focus);
    if (focus > 0) this.view.hit(focus);
    this.advance();
    this.show();
    this.pop(this.count());
    const regrew = (this.tb ?? this.battle).regrew;
    this.badge.hidden = regrew <= 1;
    if (this.badge.hidden) return;
    this.badge.textContent = `×${numText(regrew)}`;
    this.badge.style.left = `${this.cutX}px`;
    this.badge.style.top = `${this.cutY}px`;
    if (regrew > VISIBLE) this.fx.ring(this.cutX, this.cutY, 30 + 6 * Math.min(8, Math.log10(regrew)), SOLARIZED.cyan);
  }

  /** Steps the battle one snapshot; a Buchholz hydra takes more blows per beat from its ninth beat on. */
  private advance(): void {
    if (!this.tb) {
      this.battle = this.unfold.step(this.battle, this.rules, this.regrowth, this.n0, this.play.brisk);
      return;
    }
    const blows = Math.ceil(BLOW_GROWTH ** (this.beat - SINGLE_BLOWS));
    for (let k = 0; k < blows && !this.slain() && !this.tooDeep(); k++) this.tb = strikeTerm(this.tb, this.rules, this.regrowth, this.n0, Infinity);
  }

  /** Pops the heads that fell with a snapshot that moved the counter, and sends their sparkles to it. */
  private pop(counted: boolean): void {
    const view = this.view;
    if (!counted) return;
    view.collectFallen();
    const stride = Math.max(1, Math.ceil(view.popCount / POPS_PER_BEAT));
    for (let i = 0; i < view.popCount; i += stride) {
      const weight = Math.min(6, view.popWeight[i]);
      this.fx.pop(view.popX[i], view.popY[i], 20 + 4 * weight, view.popTint[i], this.counterX, this.counterY, 1 + Math.floor(weight / 2));
    }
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
    const angle = this.rimAngle.step(a, RIM_W, this.dt);
    const radius = this.rimR.step(r, RIM_W, this.dt);
    this.goalX = view.polarX(angle, radius);
    this.goalY = view.polarY(angle, radius);
    this.token.face(this.faceX.step(view.screenX(focus), FACE_W, this.dt), this.faceY.step(view.screenY(focus), FACE_W, this.dt));
  }

  /** Marks the cut with a stroke across the cut neck. */
  private cut(focus: number): void {
    const view = this.view;
    const hx = view.screenX(focus);
    const hy = view.screenY(focus);
    this.cutX = hx;
    this.cutY = hy;
    const p = this.buf.parent[focus];
    const dx = hx - view.screenX(p);
    const dy = hy - view.screenY(p);
    const far = dx * dx + dy * dy > 64;
    const x = far ? hx - dx * (1 - CUT_AT) : hx;
    const y = far ? hy - dy * (1 - CUT_AT) : hy;
    this.fx.slash(x, y, view.neckAngle(focus), Math.max(18, Math.min(40, SLASH * view.scale)), this.tint);
  }

  /** Sweeps the tool across the rim while the remaining heads pop and the counter climbs to the final count. */
  private finishing(): void {
    const view = this.view;
    const t = Math.min(1, this.play.clock / VIEW.duelFinishMs);
    if (this.collectPending) {
      this.collectPending = false;
      if (view.popCount === 0) view.collectHeads();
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
    for (; this.popped < due; this.popped++) {
      const i = this.sweepTo < this.sweepFrom ? view.popCount - 1 - this.popped : this.popped;
      this.fx.pop(view.popX[i], view.popY[i], 26, view.popTint[i], this.counterX, this.counterY, 1);
    }
    const steps = Math.min(CLIMB, this.reach - this.climbFrom);
    const step = Math.min(steps, Math.floor(t * (steps + 1)));
    const until = this.climbFrom + Math.ceil((step * (this.reach - this.climbFrom)) / Math.max(1, steps));
    if (this.goalAt < until) {
      this.setCount(strengthHtml(this.goals[until - 1]));
      this.pass(this.goals[until - 1]);
    }
    if (t >= 0.5 && this.buf.count > 1) {
      this.buf.reset();
      this.buf.layout();
      view.apply(this.buf);
    }
    if (t < 1) return;
    this.play.hold();
    this.write(this.finalHtml);
    this.ui.duel.verdict.textContent = this.verdict;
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

  private finish(): void {
    this.ui.duel.end.hidden = true;
    this.play.finish(this.slain());
    this.badge.hidden = true;
    this.view.collectHeads();
    this.popped = 0;
    this.climbFrom = this.goalAt;
    this.sweepFrom = this.rimSet ? this.rimAngle.value : FAN;
    this.sweepTo = this.sweepFrom > 0 ? -FAN : FAN;
    this.sweepR = this.view.rim + RIM_GAP;
  }

  private end(): void {
    this.active = false;
    this.ui.duel.end.hidden = true;
    this.token.hide();
    this.badge.hidden = true;
    this.ui.duel.root.hidden = true;
    this.onDone();
  }

  private show(): void {
    if (this.tb) buildPsi(this.buf, cappedTree(this.tb.term, VIEW.maxNodes - 1, this.rules.volley === true), this.rules.volley === true);
    else buildOrd(this.buf, this.battle.ord, VISIBLE, this.rules.volley === true);
    this.view.apply(this.buf);
  }

  /** Reads the center of the counter element. */
  private measureCounter(): void {
    const r = this.ui.duel.count.getBoundingClientRect();
    this.counterX = r.left + r.width / 2;
    this.counterY = r.top + r.height / 2;
  }

  /** Returns the exact count of the current snapshot, or null where it has no closed form. */
  private strength(): Strength | null {
    if (!this.tb) return tally(this.rules, this.fighter, this.battle);
    const c = shown(this.tb, this.rules, this.n0);
    return Number.isFinite(c) ? { kind: "num", mag: new Decimal(c) } : null;
  }

  private setCount(html: string): void {
    this.html = html;
    this.write(html);
    this.ui.duel.count.animate(TICK, BUMP_MS);
  }

  /** Writes the counter and shrinks its font until it fits the stage. */
  private write(html: string): void {
    const el = this.ui.duel.count;
    el.style.fontSize = "";
    el.innerHTML = html;
    const width = el.offsetWidth;
    if (width > this.room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * this.room) / width}px`;
  }

  /** Shows the current count and rings at every tier goal it passes; returns true when it moved. */
  private count(): boolean {
    const s = this.strength();
    const html = s ? strengthHtml(s) : "…";
    const moved = html !== this.html;
    if (moved) this.setCount(html);
    if (s) this.pass(s);
    return moved;
  }

  /** Rings once for the tier goals that count s has newly reached, in green when one of them is newly won. */
  private pass(s: Strength): void {
    const from = this.goalAt;
    let fresh = false;
    for (; this.goalAt < this.goals.length && cmpStrength(s, this.goals[this.goalAt]) >= 0; this.goalAt++) fresh ||= this.won[this.goalAt];
    if (this.goalAt === from) return;
    this.fx.ring(this.counterX, this.counterY, fresh ? 130 : 70, fresh ? SOLARIZED.green : this.tint);
    this.ui.duel.count.animate(BUMP, BUMP_MS);
    this.view.feel(EXCITED, 0.9, this.counterX, this.counterY, 1.2);
  }
}
