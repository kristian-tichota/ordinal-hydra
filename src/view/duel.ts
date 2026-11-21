import type { Container } from "pixi.js";
import { CHARMS, OPPONENTS, SOLARIZED, type Style, VIEW } from "../config";
import { type DuelResult, opponent, regrowthLabel } from "../game/arena";
import type { State } from "../game/state";
import { type Battle, GRAFT_DEPTH, type Regrowth, type Rules, type TermBattle, cutDepth, shown, strengthHtml, strike, strikeTerm } from "../math/battle";
import { numText } from "../math/magnitude";
import { isZero } from "../math/ordinal";
import { cappedTree } from "../math/psi";
import { rewardText } from "../ui/format";
import type { Ui } from "../ui/ui";
import { FoeToken } from "./foe";
import { EXCITED, SAD } from "./mood";
import { Spring } from "./spring";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { BLOWS, FINISH, HOLD, Playback } from "./playback";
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

const COPY_CAP = 12;
const HOME_INSET = 70;
const HOME_HEIGHT = 0.42;
const BUMP: Keyframe[] = [{ transform: "scale(1.3)" }, { transform: "scale(1)" }];
const BUMP_MS = 280;
const POP_SPREAD = 0.7;
const RIM_GAP = 34;
const RIM_W = 4;
const FACE_W = 8;
const FAN = 1.2;
const CUT_AT = 0.62;
const SLASH = 34;

/** Plays a finished Arena battle blow by blow on the hydra, then shows its result. */
export class DuelShow {
  active = false;
  private readonly play = new Playback();
  private readonly token: FoeToken;
  private readonly buf = new TreeBuf();
  private readonly badge = document.createElement("div");
  private battle: Battle = { ord: [], n: 0, regrew: 0, gain: 0, mark: null };
  private tb: TermBattle | null = null;
  private n0 = 0;
  private goals: number[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private style: Style = "hercules";
  private rules: Rules = {};
  private regrowth: Regrowth = { kind: "lin" };
  private popped = 0;
  private collectPending = false;
  private gained = false;
  private waiting = false;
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
  private rimSet = false;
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
  }

  setTheme(dark: boolean): void {
    this.token.setTheme(dark ? SOLARIZED.base03 : SOLARIZED.base3);
  }

  start(s: State, result: DuelResult, onDone: () => void): void {
    const spec = opponent(result.style);
    const f = result.fighter;
    this.style = result.style;
    this.rules = result.rules;
    this.regrowth = f.regrowth;
    this.n0 = f.n0;
    this.battle = { ord: f.ord, n: f.n0, regrew: 0, gain: 0, mark: null };
    this.tb = f.term ? { term: f.term, n: f.n0, regrew: 0, gain: 0, mark: null } : null;
    let learned = 0;
    for (const o of OPPONENTS) learned += s.arena.tiers[o.id];
    const [short, long] = VIEW.duelBudgetMs;
    this.goals = [];
    this.won = [];
    spec.tiers.forEach((tier, i) => {
      if (typeof tier.goal !== "number" || tier.goal <= f.n0) return;
      this.goals.push(tier.goal);
      this.won.push(i >= result.before && i < result.after);
    });
    this.goalAt = 0;
    const over = this.slain();
    this.play.start(short + (long - short) * Math.max(0, 1 - learned / VIEW.duelLearnTiers), over);
    this.collectPending = over;
    this.waiting = false;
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
    this.token.show(vp.x + vp.w - HOME_INSET, vp.y + vp.h * HOME_HEIGHT, this.tint, this.tex.emblems[OPPONENTS.indexOf(spec)], LOOK[this.style].aimed);
    this.active = true;
    this.ui.duel.root.hidden = false;
    const charms = CHARMS.filter((c) => spec.rules[c.cancels] && !result.rules[c.cancels]).map((c) => ` · ${c.name}`);
    this.ui.duel.who.textContent = `${spec.name} · r(n) = ${regrowthLabel(f.regrowth)}${charms.join("")}`;
    this.ui.duel.count.textContent = numText(f.n0);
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

  private blows(): void {
    const play = this.play;
    const quick = play.quick;
    const focus = this.buf.focus;
    if (focus > 0) this.aim(focus);
    this.view.threaten(this.token.x, this.token.y, focus);
    if (play.strikes()) this.land(quick, focus);
    if (play.blowOver() && (this.slain() || play.outOfTime || this.tooDeep())) this.finish();
  }

  /** Lands one blow: cuts a batch of heads, regrows the hydra and updates the counter. */
  private land(quick: boolean, focus: number): void {
    this.measureCounter();
    this.token.strike();
    if (focus > 0) this.cut(focus, quick);
    if (focus > 0 && !quick) this.view.hit(focus);
    for (let left = this.play.batch, work = VIEW.duelWork; left > 0 && work > 0 && !this.slain(); work--) {
      const before = this.counter();
      const many = Math.max(1, Math.floor(left));
      if (this.tb) this.tb = strikeTerm(this.tb, this.rules, this.regrowth, this.n0, many);
      else this.battle = strike(this.battle, this.rules, this.regrowth, this.n0, many);
      left -= Math.max(1, this.counter() - before);
    }
    this.show();
    this.count();
    const regrew = (this.tb ?? this.battle).regrew;
    this.badge.hidden = quick || regrew <= 1;
    if (this.badge.hidden) return;
    this.badge.textContent = `×${numText(regrew)}`;
    this.badge.style.left = `${this.cutX}px`;
    this.badge.style.top = `${this.cutY}px`;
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
  private cut(focus: number, quick: boolean): void {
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
    if (!quick) this.fx.sparks(x, y, 22, this.tint, this.counterX, this.counterY, 1);
  }

  /** Pops the remaining heads, collapses the hydra, then shows the final count. */
  private finishing(): void {
    const view = this.view;
    const clock = this.play.clock;
    if (this.collectPending) {
      this.collectPending = false;
      if (view.popCount === 0) view.collectHeads();
    }
    const due = Math.min(view.popCount, Math.floor((clock / (VIEW.duelFinishMs * POP_SPREAD)) * view.popCount) + 1);
    if (this.popped < due || clock >= VIEW.duelFinishMs) this.measureCounter();
    for (; this.popped < due; this.popped++) {
      const i = view.popCount - 1 - this.popped;
      this.fx.pop(view.popX[i], view.popY[i], 26, view.popTint[i], this.counterX, this.counterY, 1);
    }
    if (clock >= VIEW.duelFinishMs * 0.5 && this.buf.count > 1) {
      this.buf.reset();
      this.buf.layout();
      view.apply(this.buf);
    }
    if (clock >= VIEW.duelFinishMs) {
      this.play.hold();
      this.ui.duel.count.innerHTML = this.finalHtml;
      this.ui.duel.verdict.textContent = this.verdict;
      this.fx.ring(this.counterX, this.counterY, 90, this.tint);
      this.view.feel(this.gained ? EXCITED : SAD, 1.1, this.counterX, this.counterY, 3.5);
    } else if (!this.waiting) {
      this.waiting = true;
      this.ui.duel.count.textContent = "…";
    }
  }

  private slain(): boolean {
    return this.tb ? this.tb.term.length === 0 : isZero(this.battle.ord);
  }

  /** Whether a Buchholz hydra has grown too deep to draw its next cut. */
  private tooDeep(): boolean {
    return !!this.tb && cutDepth(this.tb.term, this.rules.volley === true) > GRAFT_DEPTH;
  }

  private counter(): number {
    return shown(this.tb ?? this.battle, this.rules, this.n0);
  }

  private finish(): void {
    this.play.finish(this.slain());
    this.waiting = false;
    this.badge.hidden = true;
    this.view.collectHeads();
  }

  private end(): void {
    this.active = false;
    this.token.hide();
    this.badge.hidden = true;
    this.ui.duel.root.hidden = true;
    this.onDone();
  }

  private show(): void {
    if (this.tb) buildPsi(this.buf, cappedTree(this.tb.term, VIEW.maxNodes - 1, this.rules.volley === true), this.rules.volley === true);
    else buildOrd(this.buf, this.battle.ord, COPY_CAP, this.rules.volley === true);
    this.view.apply(this.buf);
  }

  /** Reads the center of the counter element. */
  private measureCounter(): void {
    const r = this.ui.duel.count.getBoundingClientRect();
    this.counterX = r.left + r.width / 2;
    this.counterY = r.top + r.height / 2;
  }

  /** Shows the current count and rings at every tier goal it passes. */
  private count(): void {
    const c = this.counter();
    this.ui.duel.count.textContent = numText(c);
    let passed = false;
    for (; this.goalAt < this.goals.length && c >= this.goals[this.goalAt]; this.goalAt++) {
      const fresh = this.won[this.goalAt];
      this.fx.ring(this.counterX, this.counterY, fresh ? 130 : 70, fresh ? SOLARIZED.green : this.tint);
      passed = true;
    }
    if (passed) {
      this.ui.duel.count.animate(BUMP, BUMP_MS);
      this.view.feel(EXCITED, 0.9, this.counterX, this.counterY, 1.2);
    }
  }
}
