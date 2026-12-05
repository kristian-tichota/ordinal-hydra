import { sound } from "../../audio/sound";
import { GOAL_SIGN, PUZZLES, type PuzzleSpec, ROLE, SOLARIZED, type Seat, VIEW } from "../../config";
import { type Blow, type Side, type Weapon, aim, enter, freeze, reply, sing, sit, slain, strike, total, undo } from "../../game/puzzles";
import { type Hy, MARK, node } from "../../math/cut";
import type { PuzzleOverlay } from "../../ui/contract";
import { setHtml, setShown } from "../../ui/dom";
import { silhouetteHtml } from "../../ui/puzzle";
import { PUZZLE_COUNTER, replayAnim } from "../anim";
import type { Fx } from "../fx";
import { SLEEPY } from "../mood";
import { roman } from "../../ui/format";
import { RING_RADIUS, type Textures } from "../textures";
import { FOLD, FOLD2, NONE } from "./board";
import { PuzzleMarks, TOKEN } from "./marks";

const NOTE_EMBLEM = 1;
const FLAME_EMBLEM = 2;
const DROP_EMBLEM = 3;
const ARROW_EMBLEM = 4;
const MAX_DRAWN = 220;
const STAGE_SECONDS = 0.16;
const CUT_SECONDS = 1.1;
const CRAB_WAIT = 0.55;
const CRAB_REACH = 0.4;
const FINISH_PAUSE = 0.6;
const SPEND_SECONDS = 1;
const SPEND_STEP = 0.2;
const SPEND_PAUSE = 0.35;
const COUNT_STEPS = 16;
const COUNT_FIRST = 0.42;
const COUNT_DECAY = 0.85;
const COUNT_MIN = 0.14;
const DROP_PAUSE = 0.45;
const DROP_SECONDS = 0.7;
const TOKEN_W = 9;
const HOVER_PAD = 6;
const EMPTY_ROOT = node(0);

/** Plays a puzzle on one or two foe hydras, from first cut to verdict. */
export class PuzzleShow extends PuzzleMarks {
  active = false;
  private stages: readonly Hy[] = [];
  private otherStages: readonly Hy[] | null = null;
  private stageSide: Side = 0;
  private stageAt = 0;
  private gap = STAGE_SECONDS;
  private clock = 0;
  private beside: number[] = [];
  private beside2: number[] = [];
  private crabIn = 0;
  private reach = 0;
  private crabPunch = 0;
  private pending: Blow | null = null;
  private target = NONE;
  private sweep: number[] = [];
  private sweep2: number[] = [];
  private countStep = 1;
  private counted = 0;
  private countIdx = 0;
  private dropped = false;
  private spendStep = SPEND_STEP;
  private spendable = 0;
  private aimed = NONE;
  private aimedSide: Side = 0;
  private aimable = false;
  private cursor = "";
  private onWon: (spec: PuzzleSpec) => void = () => undefined;

  constructor(
    tex: Textures,
    private readonly fx: Fx,
    overlay: PuzzleOverlay,
    private readonly canvas: HTMLCanvasElement,
  ) {
    super(tex, overlay);
  }

  /** True while a cut, reply, or final sweep animates. */
  get busy(): boolean {
    return this.stageAt < this.stages.length || this.crabIn > 0 || this.pending !== null || this.sweeping;
  }

  /** Opens a puzzle and displays its foe hydra or hydras. */
  open(spec: PuzzleSpec, onWon: (spec: PuzzleSpec) => void): void {
    this.onWon = onWon;
    this.active = true;
    this.world.visible = this.layer.visible = true;
    this.overlay.root.hidden = false;
    this.begin(spec);
  }

  close(): void {
    this.active = false;
    this.run = null;
    this.world.visible = this.layer.visible = false;
    this.overlay.root.hidden = true;
    this.overlay.target.hidden = true;
    this.badge.hidden = true;
    this.hideDecor();
    this.view.heal();
    this.view2.heal();
    this.view.setPale(false);
    this.view2.setPale(false);
    this.canvas.style.cursor = this.cursor = "";
  }

  restart(): void {
    if (!this.run) return;
    this.begin(this.run.spec);
    sound.play("restore");
  }

  private begin(spec: PuzzleSpec): void {
    this.run = enter(spec);
    this.halt();
    this.fitViews();
    this.view.heal();
    this.view2.heal();
    this.view.setPale(false);
    this.view2.setPale(false);
    this.cx.set(this.homeX);
    this.cy.set(this.homeY);
    this.prevDisplay = spec.n0;
    this.prevBank = 0;
    this.written = "";
    this.pipsKey = "";
    const o = this.overlay;
    o.who.textContent = `Puzzle ${roman(PUZZLES.indexOf(spec) + 1)}`;
    setShown(o.target, spec.goal === "shape");
    setShown(o.goal, spec.goal !== "shape");
    if (spec.goal === "shape") setHtml(o.target, silhouetteHtml(spec));
    o.goal.textContent = spec.byCuts ? "Slay" : spec.goal === "shape" ? "" : `${GOAL_SIGN[spec.goal]} ${spec.count}`;
    o.goalSub.textContent = spec.byCuts ? `in ≤ ${spec.cuts} cuts` : spec.goal === "shape" ? "match the shape" : "final n";
    this.rest();
  }

  private halt(): void {
    this.stages = [];
    this.otherStages = null;
    this.stageAt = 0;
    this.crabIn = 0;
    this.crabPunch = 0;
    this.pending = null;
    this.target = NONE;
    this.sweeping = false;
    this.spent = 0;
    this.judged = false;
    this.aimed = NONE;
    this.badge.hidden = true;
  }

  sit(seat: Seat): void {
    const run = this.run;
    if (!run || run.phase !== "seat") return;
    sit(run, seat);
    if (run.crab) this.crabIn = CRAB_WAIT;
    this.write();
  }

  arm(weapon: Weapon): void {
    if (!this.run || this.busy) return;
    this.run.weapon = this.run.weapon === weapon ? "club" : weapon;
    this.aimed = NONE;
  }

  /** Plays the note and drops the live counter to 1. */
  sing(): void {
    const run = this.run;
    if (!run || this.busy) return;
    const blow = sing(run);
    if (!blow) return;
    this.fx.ring(this.counterX(), this.counterY(), 92, ROLE.foe);
    this.fx.glyph(this.tex.emblems[NOTE_EMBLEM]!, this.counterX(), this.counterY(), this.view.screenX(0), this.view.screenY(0) - 36, 36, 0.45, ROLE.foe, 0.15);
    this.view.feel(SLEEPY, 1.5, NaN, NaN, 1.8);
    if (run.pos.hydra2) this.view2.feel(SLEEPY, 1.5, NaN, NaN, 1.8);
    sound.play("note", this.counterX());
    this.settle();
  }

  /** Freezes the live counter for the remainder of the attempt. */
  freeze(): void {
    const run = this.run;
    if (!run || this.busy) return;
    const blow = freeze(run);
    if (!blow) return;
    const cx = this.counterX();
    const cy = this.counterY();
    this.fx.ring(cx, cy, 96, SOLARIZED.blue);
    this.fx.glyph(this.tex.emblems[ARROW_EMBLEM]!, cx - 72, cy + 48, cx, cy, 34, 0.4, SOLARIZED.blue, 0.12, 0, Math.PI / 4, true);
    sound.play("arrow", cx);
    this.settle();
  }

  undo(): void {
    if (!this.run || !undo(this.run)) return;
    this.halt();
    this.view.heal();
    this.view2.heal();
    this.view.setPale(false);
    this.view2.setPale(false);
    this.prevDisplay = this.run.pos.n;
    this.prevBank = this.run.pos.bank;
    this.rest();
    sound.play("restore");
  }

  /** Cuts or drains the node under a screen point. */
  click(x: number, y: number): void {
    const run = this.run;
    if (!run || this.busy || run.phase !== "play" || run.crab) return;
    const picked = this.pick(x, y);
    if (picked.id === NONE) return;
    const beside = run.loose.slice();
    const beside2 = run.loose2.slice();
    const strikeId = picked.id === FOLD ? -1 : picked.id === FOLD2 ? -2 : picked.id;
    const blow = strike(run, strikeId);
    if (blow) this.land(blow, beside, beside2, picked.id, picked.side);
  }

  /** Marks a blow at its node and queues the stages of its cut. */
  private land(blow: Blow, beside: number[], beside2: number[], id: number, side: Side): void {
    const run = this.run!;
    const view = this.viewOf(side);
    const at = this.mapOf(side).get(id);
    const pIn = blow.cut?.warped ? this.portalScreen(this.portalIn) : null;
    const pOut = blow.cut?.warped ? this.portalScreen(this.portalOut) : null;
    if (at !== undefined) {
      const x = view.screenX(at);
      const y = view.screenY(at);
      view.hit(at);
      this.voice(blow, x, this.bufOf(side).depth[at]!, pIn !== null && pOut !== null);
      const tint = side === 0 ? ROLE.foe : SOLARIZED.base00;
      if (blow.move.weapon === "drain") {
        this.fx.ring(x, y, 28, ROLE.superFoe);
        this.fx.glyph(this.tex.emblems[DROP_EMBLEM]!, x, y - 52, x, y, 32, 0.36, ROLE.superFoe, -0.1);
      } else if (blow.move.weapon === "brand") {
        const angle = view.rootAngle(at);
        const r = VIEW.bodyRadius * 0.82;
        view.sear(angle);
        this.fx.glyph(this.tex.emblems[FLAME_EMBLEM]!, x, y, view.polarX(angle, r), view.polarY(angle, r), 34, 0.36, tint, 0.12);
        this.fx.pop(x, y, 24, tint, this.counterX(), this.counterY(), 3);
      } else if (blow.cut) {
        if (blow.cut.rule === MARK) {
          this.fx.ring(x, y, 28, ROLE.superFoe);
          this.fx.ring(x, y, 16, tint, 0.06);
        } else if (run.pos.n === 0) {
          this.fx.ring(x, y, 18, SOLARIZED.base01);
          this.popBadge(x, y, "×0");
        } else {
          this.fx.ring(x, y, 24, tint);
          if (run.pos.n > 1 && !blow.cut.warped) this.popBadge(x, y, `×${run.pos.n}`);
        }
      } else {
        this.fx.pop(x, y, 24, tint, this.counterX(), this.counterY(), 3);
      }
    }
    if (pIn && pOut) {
      this.fx.ring(pIn.x, pIn.y, 32, SOLARIZED.blue);
      this.fx.ring(pOut.x, pOut.y, 36, ROLE.currency, 0.08);
      this.fx.sparks(pIn.x, pIn.y, 26, ROLE.currency, pOut.x, pOut.y, 10, 0.5);
      if (blow.cut && blow.cut.rule !== MARK && run.pos.n > 1) this.popBadge(pOut.x, pOut.y, `×${run.pos.n}`);
    }
    if (blow.crab) this.crabPunch = 1;
    if (blow.fell >= 0) {
      const list = side === 0 ? beside : beside2;
      const idx = list.indexOf(blow.fell);
      if (idx >= 0) list.splice(idx, 1);
    }
    this.beside = beside;
    this.beside2 = beside2;
    this.stageSide = side;
    const fits = blow.cut !== null && blow.cut.stages[blow.cut.stages.length - 1]!.size <= MAX_DRAWN;
    const otherFits = !blow.cut?.otherStages || blow.cut.otherStages[blow.cut.otherStages.length - 1]!.size <= MAX_DRAWN;
    this.stages = fits && otherFits ? blow.cut!.stages : [];
    this.otherStages = fits && otherFits ? (blow.cut!.otherStages ?? null) : null;
    this.stageAt = 0;
    this.gap = Math.min(STAGE_SECONDS, CUT_SECONDS / Math.max(1, this.stages.length));
    this.clock = this.gap;
    this.aimed = NONE;
    if (this.stages.length === 0) this.settle();
    else this.write();
  }

  /** Sounds a blow, pitched by the depth of the cut head. */
  private voice(blow: Blow, x: number, depth: number, warped: boolean): void {
    if (blow.move.weapon === "drain" || blow.cut?.rule === MARK) return sound.play("drip", x);
    if (blow.move.weapon === "brand") return sound.play("sear", x);
    if (warped) return sound.play("warp", x);
    sound.play(blow.cut ? "cut" : "fall", x, blow.cut ? Math.min(6, Math.max(0, depth - 1)) : 0);
  }

  /** Shows the position at rest, then sweeps, celebrates, or starts the Crab's turn. */
  private settle(): void {
    const run = this.run!;
    this.stages = [];
    this.otherStages = null;
    this.stageAt = 0;
    if (run.goal.kind === "shape") {
      this.judged = run.phase !== "play";
      this.rest();
      if (run.phase === "won") this.celebrate(false);
      else if (this.judged) sound.play("miss");
      return;
    }
    if (slain(run.pos)) {
      const barePortalA = run.pos.hydra.kids.filter((k) => k.kids.length === 0).map((k) => k.id);
      const barePortalB = run.pos.hydra2 ? run.pos.hydra2.kids.filter((k) => k.kids.length === 0).map((k) => k.id) : [];
      this.sweep = run.loose.concat(barePortalA);
      this.sweep2 = run.loose2.concat(barePortalB);
      this.sweeping = true;
      this.countStep = Math.max(1, Math.ceil(Math.max(this.sweep.length, this.sweep2.length) / COUNT_STEPS));
      this.counted = 0;
      this.countIdx = 0;
      this.dropped = false;
      this.spendable = run.spec.byCuts ? 0 : run.left;
      this.spendStep = Math.min(SPEND_STEP, SPEND_SECONDS / Math.max(1, this.spendable));
      this.spent = 0;
      this.clock = -FINISH_PAUSE;
      this.drawAll(EMPTY_ROOT, this.sweep, run.pos.hydra2 ? EMPTY_ROOT : null, this.sweep2);
      this.write();
      return;
    }
    this.judged = run.phase === "lost";
    if (this.judged) sound.play("miss");
    this.rest();
    if (run.phase === "play" && run.crab) this.crabIn = CRAB_WAIT;
  }

  private celebrate(pale: boolean): void {
    const run = this.run!;
    this.countAnim = replayAnim(this.overlay.count, this.countAnim, PUZZLE_COUNTER.bump, PUZZLE_COUNTER.bumpMs);
    this.fx.ring(this.counterX(), this.counterY(), 120, ROLE.currency);
    this.fx.ring(this.counterX(), this.counterY(), 84, ROLE.hydra, 0.08);
    this.fx.sparks(this.view.screenX(0), this.view.screenY(0), 26, ROLE.currency, this.counterX(), this.counterY(), 10, 0.72);
    sound.play("win", this.counterX());
    if (pale) {
      this.view.setPale(true);
      if (run.pos.hydra2) this.view2.setPale(true);
    }
    this.onWon(run.spec);
  }

  private rest(): void {
    const run = this.run!;
    this.shown = run.pos.n;
    const h1 = run.pos.hydra.size <= MAX_DRAWN ? run.pos.hydra : null;
    const h2 = run.pos.hydra2 && run.pos.hydra2.size <= MAX_DRAWN ? run.pos.hydra2 : null;
    if (h1) this.drawAll(h1, run.loose, h2, run.loose2);
    this.write();
  }

  update(dt: number, time: number, px: number, py: number): void {
    const run = this.run;
    if (!this.active || !run) return;
    if (this.stageAt < this.stages.length) {
      this.clock += dt;
      if (this.clock >= this.gap) {
        this.clock = 0;
        const idx = this.stageAt++;
        const cur = this.stages[idx]!;
        sound.play("grow", NaN, Math.min(idx, 6));
        const oth = this.otherStages ? this.otherStages[idx]! : this.stageSide === 0 ? run.pos.hydra2 : run.pos.hydra;
        if (this.stageSide === 0) this.drawAll(cur, this.beside, oth, this.beside2);
        else this.drawAll(oth!, this.beside, cur, this.beside2);
        if (this.stageAt >= this.stages.length) this.settle();
      }
    } else if (this.sweeping) this.fall(dt);
    else if (this.pending) this.snip(dt);
    else if (this.crabIn > 0 && (this.crabIn -= dt) <= 0) this.turn();
    this.hover(px, py, time);
    this.view.update(dt, time, px, py);
    if (run.pos.hydra2) this.view2.update(dt, time, px, py);
    this.placePortals(time);
    this.placePolarity();
    this.place(dt, time);
  }

  /** Pauses, spends the unused cuts, counts the loose heads left to right in place, then drops them. */
  private fall(dt: number): void {
    const run = this.run!;
    this.clock += dt;
    if (this.clock < 0) return;
    if (this.spent < this.spendable) {
      if (this.clock < this.spendStep) return;
      this.clock = 0;
      this.spent++;
      if (this.spent === this.spendable) this.clock = -SPEND_PAUSE;
      this.write();
      return;
    }
    if (this.counted < Math.max(this.sweep.length, this.sweep2.length)) {
      if (this.clock < Math.max(COUNT_MIN, COUNT_FIRST * COUNT_DECAY ** this.countIdx)) return;
      this.clock = 0;
      if (this.countIdx === 0) this.orderSweep();
      this.countOnce();
      return;
    }
    if (!this.dropped) {
      if (this.clock < DROP_PAUSE) return;
      this.clock = 0;
      this.dropped = true;
      this.drawAll(EMPTY_ROOT, [], run.pos.hydra2 ? EMPTY_ROOT : null, []);
      return;
    }
    if (this.clock < DROP_SECONDS) return;
    this.sweeping = false;
    this.judged = true;
    this.shown = total(run.pos) - run.pos.bank;
    this.write();
    if (run.phase === "won") this.celebrate(true);
    else sound.play("miss");
  }

  /** Sorts the loose heads of each side by their screen position, left to right. */
  private orderSweep(): void {
    const x1 = (id: number): number => this.view.screenX(this.indexOf.get(id) ?? this.indexOf.get(FOLD) ?? 0);
    const x2 = (id: number): number => this.view2.screenX(this.indexOf2.get(id) ?? this.indexOf2.get(FOLD2) ?? 0);
    this.sweep.sort((a, b) => x1(a) - x1(b));
    this.sweep2.sort((a, b) => x2(a) - x2(b));
  }

  /** Counts the next loose heads: a `+` head rings and sends a spark to n, a `−` head rings at +0. */
  private countOnce(): void {
    const from = this.counted;
    const k1 = Math.max(0, Math.min(this.countStep, this.sweep.length - from));
    const k2 = Math.max(0, Math.min(this.countStep, this.sweep2.length - from));
    if (k1 > 0) {
      const idx = this.indexOf.get(this.sweep[from + k1 - 1]!) ?? this.indexOf.get(FOLD);
      if (idx !== undefined) {
        this.fx.pop(this.view.screenX(idx), this.view.screenY(idx), 20, ROLE.foe, this.counterX(), this.counterY(), 1);
        this.view.hit(idx);
      }
      sound.play("count", NaN, Math.min(this.countIdx, 6));
      this.shown += k1;
    }
    if (k2 > 0) {
      const idx = this.indexOf2.get(this.sweep2[from + k2 - 1]!) ?? this.indexOf2.get(FOLD2);
      if (idx !== undefined) {
        this.fx.ring(this.view2.screenX(idx), this.view2.screenY(idx), 18, SOLARIZED.base00);
        this.view2.hit(idx);
      }
    }
    this.counted += this.countStep;
    this.countIdx++;
    this.write();
  }

  /** Chooses the Crab's reply and sends its token to the head. */
  private turn(): void {
    const run = this.run!;
    const beside = run.loose.slice();
    const beside2 = run.loose2.slice();
    const blow = reply(run);
    if (!blow) return;
    const chain = blow.move.chain;
    this.target = blow.fell >= 0 ? (this.indexOf.has(blow.fell) ? blow.fell : FOLD) : chain && chain.length > 0 ? chain[chain.length - 1]!.id : NONE;
    this.pending = blow;
    this.beside = beside;
    this.beside2 = beside2;
    this.reach = CRAB_REACH;
  }

  private snip(dt: number): void {
    this.reach -= dt;
    if (this.reach > 0) return;
    const blow = this.pending!;
    this.pending = null;
    sound.play("strike");
    this.land(blow, this.beside, this.beside2, this.target, blow.move.side ?? 0);
    this.target = NONE;
  }

  /** Rings the node that a click would cut or drain. */
  private hover(px: number, py: number, time: number): void {
    const run = this.run!;
    const free = !this.busy && run.phase === "play" && !run.crab;
    const picked = free ? this.pick(px, py) : { id: NONE, side: 0 as Side };
    if (picked.id !== this.aimed || picked.side !== this.aimedSide) {
      this.aimed = picked.id;
      this.aimedSide = picked.side;
      if (picked.id === NONE) this.aimable = false;
      else if (picked.id === FOLD) this.aimable = run.weapon === "club" && run.loose.length > 0;
      else if (picked.id === FOLD2) {
        this.aimable = run.weapon === "club" && run.loose2.length > 0 && (run.goal.kind === "shape" || (run.pos.n > 0 && !run.pos.frozen));
      } else this.aimable = aim(run, picked.id) !== null;
    }
    const ok = this.aimable;
    const cursor = ok ? "pointer" : "";
    if (cursor !== this.cursor) this.canvas.style.cursor = this.cursor = cursor;
    const at = ok ? this.mapOf(picked.side).get(picked.id) : undefined;
    this.ring.visible = this.tag.visible = at !== undefined;
    if (at === undefined) return;
    const view = this.viewOf(picked.side);
    const buf = this.bufOf(picked.side);
    const x = view.screenX(at);
    const y = view.screenY(at);
    const pulse = 1 + 0.045 * Math.sin(time * 7);
    this.ring.tint = run.weapon === "drain" ? ROLE.superFoe : run.weapon === "brand" ? ROLE.foe : SOLARIZED.blue;
    const reach = Math.max(8, buf.radius[at]! * view.scale) + HOVER_PAD;
    this.ring.position.set(x, y);
    this.ring.scale.set((reach * pulse) / RING_RADIUS);
    this.label(picked.id, picked.side);
    this.tag.position.set(x + reach * 0.75, y - reach * 0.95);
    view.threaten(px, py, at);
  }

  /** Glides the Crab's token between its home and the head it cuts. */
  private place(dt: number, time: number): void {
    const run = this.run!;
    this.crab.visible = run.spec.kind === "contest";
    if (!this.crab.visible) return;
    this.crabPunch = Math.max(0, this.crabPunch - dt * 5);
    const at = this.pending ? this.indexOf.get(this.target) : undefined;
    const bob = at === undefined ? Math.sin(time * 3) * 3 : 0;
    const gx = at === undefined ? this.homeX : this.view.screenX(at) + TOKEN * 0.9;
    const gy = at === undefined ? this.homeY + bob : this.view.screenY(at) - TOKEN * 0.9;
    this.crab.position.set(this.cx.step(gx, TOKEN_W, dt), this.cy.step(gy, TOKEN_W, dt));
    this.crab.scale.set(1 + 0.16 * this.crabPunch);
    this.crab.alpha = run.crab || this.pending ? 1 : 0.55;
  }
}
