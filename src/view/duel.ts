import type { Container } from "pixi.js";
import { CHARMS, OPPONENTS, SOLARIZED, type Style, VIEW } from "../config";
import { type DuelResult, opponent, regrowthLabel } from "../game/arena";
import type { State } from "../game/state";
import { type Battle, type Regrowth, type Rules, shown, strengthHtml, strike } from "../math/battle";
import { numText } from "../math/magnitude";
import { isZero } from "../math/ordinal";
import { psiTree } from "../math/psi";
import { rewardText } from "../ui/format";
import type { Ui } from "../ui/ui";
import { FoeToken } from "./foe";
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

/** Plays a finished Arena battle blow by blow on the hydra, then shows its result. */
export class DuelShow {
  active = false;
  private readonly play = new Playback();
  private readonly token: FoeToken;
  private readonly buf = new TreeBuf();
  private readonly badge = document.createElement("div");
  private battle: Battle = { ord: [], n: 0, regrew: 0, gain: 0, mark: null };
  private n0 = 0;
  private goals: number[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private style: Style = "hercules";
  private rules: Rules = {};
  private regrowth: Regrowth = { kind: "lin" };
  private psi = false;
  private psiOrd = 0;
  private popped = 0;
  private collectPending = false;
  private waiting = false;
  private finalHtml = "";
  private verdict = "";
  private tint = 0xffffff;
  private onDone: () => void = () => undefined;
  private goalX = 0;
  private goalY = 0;
  private counterX = 0;
  private counterY = 0;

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

  get lookX(): number {
    return this.token.x;
  }

  get lookY(): number {
    return this.token.y;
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
    this.psi = f.psi > 0;
    this.psiOrd = f.psi;
    this.n0 = f.n0;
    this.battle = { ord: f.ord, n: f.n0, regrew: 0, gain: 0, mark: null };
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
    const over = isZero(this.battle.ord);
    this.play.start(short + (long - short) * Math.max(0, 1 - learned / VIEW.duelLearnTiers), over);
    this.collectPending = over;
    this.waiting = false;
    this.popped = 0;
    this.onDone = onDone;
    this.finalHtml = strengthHtml(result.strength, f.n0);
    const reward = result.after > result.before ? ` · ${rewardText(result.laurels, result.apples)}` : "";
    this.verdict = `${result.after}/${spec.tiers.length}${reward}${result.perks.length ? " · ◆" : ""}`;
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
    if (focus > 0 && (play.winding || quick)) {
      this.goalX = this.view.screenX(focus);
      this.goalY = this.view.screenY(focus);
    }
    if (play.strikes()) this.land(quick, focus);
    if (play.blowOver() && (isZero(this.battle.ord) || play.outOfTime)) this.finish();
  }

  /** Lands one blow: cuts a batch of heads, regrows the hydra and updates the counter. */
  private land(quick: boolean, focus: number): void {
    this.measureCounter();
    this.token.strike();
    if (focus > 0) this.fx.pop(this.view.screenX(focus), this.view.screenY(focus), 30, this.tint, this.counterX, this.counterY, quick ? 1 : 5);
    for (let left = this.play.batch, work = VIEW.duelWork; left > 0 && work > 0 && !isZero(this.battle.ord); work--) {
      const before = shown(this.battle, this.rules, this.n0);
      this.battle = strike(this.battle, this.rules, this.regrowth, this.n0, Math.max(1, Math.floor(left)));
      left -= Math.max(1, shown(this.battle, this.rules, this.n0) - before);
    }
    this.view.kick(quick ? 0.5 : 1.4);
    this.show();
    this.count();
    const regrew = this.battle.regrew;
    this.badge.hidden = quick || regrew <= 1;
    if (this.badge.hidden) return;
    this.badge.textContent = `×${numText(regrew)}`;
    this.badge.style.left = `${this.goalX}px`;
    this.badge.style.top = `${this.goalY}px`;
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
      this.fx.pop(view.popX[i], view.popY[i], 26, view.popTint[i], this.counterX, this.counterY, 2);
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
    } else if (!this.waiting) {
      this.waiting = true;
      this.ui.duel.count.textContent = "…";
    }
  }

  private finish(): void {
    this.play.finish(isZero(this.battle.ord));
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
    if (this.psi) buildPsi(this.buf, psiTree(this.psiOrd));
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
    const c = shown(this.battle, this.rules, this.n0);
    this.ui.duel.count.textContent = numText(c);
    let passed = false;
    for (; this.goalAt < this.goals.length && c >= this.goals[this.goalAt]; this.goalAt++) {
      const fresh = this.won[this.goalAt];
      this.fx.ring(this.counterX, this.counterY, fresh ? 130 : 70, fresh ? SOLARIZED.green : this.tint);
      passed = true;
    }
    if (passed) this.ui.duel.count.animate(BUMP, BUMP_MS);
  }
}
