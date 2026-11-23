import { Container, type Sprite } from "pixi.js";
import { GOAL_SIGN, LOOSE_SHOWN, PUZZLES, type PuzzleSpec, ROLE, SOLARIZED, type Seat, VIEW } from "../config";
import { type Blow, type Run, type Weapon, aim, enter, reply, sing, sit, slain, strike, total, undo } from "../game/puzzles";
import { type Hy, MARK } from "../math/cut";
import type { PuzzleOverlay } from "../ui/contract";
import { replay, setClass, setShown, setText } from "../ui/dom";
import type { Fx } from "./fx";
import { HydraView } from "./hydra";
import { SLEEPY } from "./mood";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, RING_RADIUS, type Textures, centered } from "./textures";
import { TreeBuf } from "./tree";

const FOLD = -2;
const NONE = -1;
const NOTE_EMBLEM = 1;
const FLAME_EMBLEM = 2;
const MAX_DRAWN = 220;
const STAGE_SECONDS = 0.16;
const CUT_SECONDS = 1.1;
const CRAB_WAIT = 0.55;
const CRAB_REACH = 0.4;
const SWEEP_SECONDS = 0.9;
const SWEEP_STEP = 0.07;
const TOKEN = 30;
const TOKEN_W = 9;
const HOME_INSET = 64;
const HOME_HEIGHT = 0.36;
const HOVER_PAD = 6;
const REACH = 1.6;
const MIN_REACH = 18;
const SOLVED = "Solved";
const MISSED = "Missed";
const SPENT = "Out of cuts";
const OVERGROWN = "Overgrown";
const TICK: Keyframe[] = [{ transform: "scale(1.16)" }, { transform: "scale(1)" }];
const BUMP: Keyframe[] = [{ transform: "scale(1.32)" }, { transform: "scale(1)" }];
const FALL: Keyframe[] = [{ transform: "translateY(-0.4em) scale(1.2)", opacity: 0.35 }, { transform: "none", opacity: 1 }];
const ROMAN: readonly [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

function roman(n: number): string {
  let out = "";
  for (const [value, mark] of ROMAN) for (; n >= value; n -= value) out += mark;
  return out;
}

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const keyOf = (id: number): number => (Math.imul(id + 7, 0x9e3779b1) ^ 0x5bd1e995) | 0;

/** Plays a puzzle on a foe hydra: staged cuts, weapon effects, Crab replies, and sweep. */
export class PuzzleShow {
  active = false;
  readonly view: HydraView;
  readonly layer = new Container();
  run: Run | null = null;
  private readonly buf = new TreeBuf();
  private readonly idAt: number[] = [];
  private readonly indexOf = new Map<number, number>();
  private readonly ring: Sprite;
  private readonly crab = new Container();
  private readonly crabDisc: Sprite;
  private readonly crabGlyph: Sprite;
  private readonly badge = document.createElement("div");
  private readonly cx = new Spring();
  private readonly cy = new Spring();
  private homeX = 0;
  private homeY = 0;
  private stages: readonly Hy[] = [];
  private stageAt = 0;
  private gap = STAGE_SECONDS;
  private clock = 0;
  private beside: number[] = [];
  private crabIn = 0;
  private reach = 0;
  private crabPunch = 0;
  private pending: Blow | null = null;
  private target = NONE;
  private sweep: number[] = [];
  private sweeping = false;
  private judged = false;
  private sweepStep = 1;
  private shown = 0;
  private prevDisplay = -1;
  private prevBank = -1;
  private written = "";
  private pipsKey = "";
  private aimed = NONE;
  private aimable = false;
  private cursor = "";
  private countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;
  private onWon: (spec: PuzzleSpec) => void = () => undefined;

  constructor(
    private readonly tex: Textures,
    private readonly fx: Fx,
    private readonly overlay: PuzzleOverlay,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.view = new HydraView(tex, true);
    this.ring = centered(tex.ring, this.layer);
    this.ring.tint = SOLARIZED.blue;
    this.crabDisc = centered(tex.disc, this.crab);
    this.crabDisc.tint = ROLE.foe;
    this.crabDisc.scale.set(TOKEN / DISC_RADIUS);
    this.crabGlyph = centered(tex.pincer, this.crab);
    this.crabGlyph.scale.set((TOKEN * 1.4) / EMBLEM_SIZE);
    this.layer.addChild(this.crab);
    this.view.world.visible = this.layer.visible = false;
    this.badge.className = "badge foe-badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
  }

  setTheme(dark: boolean): void {
    this.view.setTheme(dark);
    this.crabGlyph.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.view.setViewport(x, y, w, h);
    this.homeX = x + w - HOME_INSET;
    this.homeY = y + h * HOME_HEIGHT;
  }

  /** True while a cut, reply, or final sweep animates. */
  get busy(): boolean {
    return this.stageAt < this.stages.length || this.crabIn > 0 || this.pending !== null || this.sweeping;
  }

  /** Opens a puzzle and displays its foe hydra. */
  open(spec: PuzzleSpec, onWon: (spec: PuzzleSpec) => void): void {
    this.onWon = onWon;
    this.active = true;
    this.view.world.visible = this.layer.visible = true;
    this.overlay.root.hidden = false;
    this.begin(spec);
  }

  close(): void {
    this.active = false;
    this.run = null;
    this.view.world.visible = this.layer.visible = false;
    this.overlay.root.hidden = true;
    this.badge.hidden = true;
    this.view.heal();
    this.view.setPale(false);
    this.canvas.style.cursor = this.cursor = "";
  }

  restart(): void {
    if (this.run) this.begin(this.run.spec);
  }

  private begin(spec: PuzzleSpec): void {
    this.run = enter(spec);
    this.halt();
    this.view.heal();
    this.view.setPale(false);
    this.cx.set(this.homeX);
    this.cy.set(this.homeY);
    this.prevDisplay = spec.n0;
    this.prevBank = 0;
    this.written = "";
    this.pipsKey = "";
    this.rest();
  }

  private halt(): void {
    this.stages = [];
    this.stageAt = 0;
    this.crabIn = 0;
    this.crabPunch = 0;
    this.pending = null;
    this.target = NONE;
    this.sweeping = false;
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
    this.settle();
  }

  undo(): void {
    if (!this.run || !undo(this.run)) return;
    this.halt();
    this.view.heal();
    this.view.setPale(false);
    this.prevDisplay = this.run.pos.n;
    this.prevBank = this.run.pos.bank;
    this.rest();
  }

  /** Cuts the head under a screen point. */
  click(x: number, y: number): void {
    const run = this.run;
    if (!run || this.busy || run.phase !== "play" || run.crab) return;
    const id = this.pick(x, y);
    if (id === NONE) return;
    const beside = run.loose.slice();
    const blow = strike(run, id === FOLD ? NONE : id);
    if (blow) this.land(blow, beside, id);
  }

  /** Marks a blow at its head and queues the stages of its cut. */
  private land(blow: Blow, beside: number[], id: number): void {
    const run = this.run!;
    const at = this.indexOf.get(id);
    if (at !== undefined) {
      const x = this.view.screenX(at);
      const y = this.view.screenY(at);
      this.view.hit(at);
      if (blow.move.weapon === "brand") {
        const angle = this.view.rootAngle(at);
        const r = VIEW.bodyRadius * 0.82;
        this.view.sear(angle);
        this.fx.glyph(this.tex.emblems[FLAME_EMBLEM]!, x, y, this.view.polarX(angle, r), this.view.polarY(angle, r), 34, 0.36, ROLE.foe, 0.12);
        this.fx.pop(x, y, 24, ROLE.foe, this.counterX(), this.counterY(), 3);
      } else if (blow.cut) {
        if (blow.cut.rule === MARK) {
          this.fx.ring(x, y, 28, ROLE.superFoe);
          this.fx.ring(x, y, 16, ROLE.foe, 0.06);
        } else if (run.pos.n === 0) {
          this.fx.ring(x, y, 18, SOLARIZED.base01);
          this.popBadge(x, y, "×0");
        } else {
          this.fx.ring(x, y, 24, ROLE.foe);
          if (run.pos.n > 1) this.popBadge(x, y, `×${run.pos.n}`);
        }
      } else {
        this.fx.pop(x, y, 24, ROLE.foe, this.counterX(), this.counterY(), 3);
      }
    }
    if (blow.crab) this.crabPunch = 1;
    if (blow.fell >= 0) beside.splice(beside.indexOf(blow.fell), 1);
    this.beside = beside;
    this.stages = blow.cut && blow.cut.stages[blow.cut.stages.length - 1]!.size <= MAX_DRAWN ? blow.cut.stages : [];
    this.stageAt = 0;
    this.gap = Math.min(STAGE_SECONDS, CUT_SECONDS / Math.max(1, this.stages.length));
    this.clock = this.gap;
    this.aimed = NONE;
    if (this.stages.length === 0) this.settle();
    else this.write();
  }

  private popBadge(x: number, y: number, text: string): void {
    this.badge.hidden = false;
    this.badge.textContent = text;
    this.badge.style.left = `${x}px`;
    this.badge.style.top = `${y}px`;
    replay(this.badge, "pop");
  }

  private playAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
    prev?.cancel();
    return reducedMotion() ? null : el.animate(frames, ms);
  }

  /** Shows the position at rest, then starts the final sweep or the Crab's turn. */
  private settle(): void {
    const run = this.run!;
    this.stages = [];
    this.stageAt = 0;
    if (slain(run.pos)) {
      this.sweep = run.loose.slice();
      this.sweeping = true;
      this.sweepStep = Math.max(1, Math.ceil((this.sweep.length * SWEEP_STEP) / SWEEP_SECONDS));
      this.clock = 0;
      this.draw(run.pos.hydra, this.sweep);
      this.write();
      return;
    }
    this.judged = run.phase === "lost";
    this.rest();
    if (run.phase === "play" && run.crab) this.crabIn = CRAB_WAIT;
  }

  private rest(): void {
    const run = this.run!;
    this.shown = run.pos.n;
    if (run.pos.hydra.size <= MAX_DRAWN) this.draw(run.pos.hydra, run.loose);
    this.write();
  }

  /** Builds the drawn tree: necks, then loose heads, or one counted head for many. */
  private draw(tree: Hy, loose: readonly number[]): void {
    const { buf, idAt, indexOf } = this;
    buf.reset();
    idAt.length = 0;
    indexOf.clear();
    idAt[0] = NONE;
    const add = (parent: number, label: number, id: number, copies = 1): number => {
      const i = buf.child(parent, label, copies);
      if (i < 0) return i;
      buf.times[i] = copies;
      idAt[i] = id;
      indexOf.set(id, i);
      return i;
    };
    const walk = (n: Hy, parent: number): void => {
      for (const k of n.kids) {
        if (parent === 0 && k.kids.length === 0) continue;
        const i = add(parent, k.label, k.id);
        if (i >= 0) walk(k, i);
      }
    };
    walk(tree, 0);
    let bare = loose.length;
    for (const k of tree.kids) if (k.kids.length === 0) bare++;
    if (bare > LOOSE_SHOWN) add(0, 0, FOLD, bare);
    else {
      for (const id of loose) add(0, 0, id);
      for (const k of tree.kids) if (k.kids.length === 0) add(0, 0, k.id);
    }
    buf.rekey(true);
    for (let i = 1; i < buf.count; i++) buf.key[i] = keyOf(idAt[i]!);
    buf.layout();
    this.view.apply(buf, false);
  }

  /** Returns the id of the head nearest a screen point, or NONE. */
  private pick(x: number, y: number): number {
    const { buf, view } = this;
    let best = NONE;
    let near = Infinity;
    for (let i = 1; i < buf.count; i++) {
      if (buf.kids[i] !== 0) continue;
      const d = Math.hypot(view.screenX(i) - x, view.screenY(i) - y);
      if (d < Math.max(MIN_REACH, buf.radius[i]! * view.scale * REACH) && d < near) {
        near = d;
        best = this.idAt[i]!;
      }
    }
    return best;
  }

  private counterX(): number {
    const r = this.overlay.count.getBoundingClientRect();
    return r.left + r.width / 2;
  }

  private counterY(): number {
    const r = this.overlay.count.getBoundingClientRect();
    return r.top + r.height / 2;
  }

  private writePips(spec: PuzzleSpec, left: number): void {
    const key = `${spec.id}|${left}`;
    if (key === this.pipsKey) return;
    this.pipsKey = key;
    const low = left > 0 && left <= 2 && spec.cuts > 3;
    const parts: string[] = [];
    for (let i = 0; i < spec.cuts; i++) {
      const cls = i < left ? (low ? "on low" : "on") : "off";
      parts.push(`<i class="${cls}"></i>`);
    }
    this.overlay.pips.innerHTML = parts.join("");
  }

  private write(): void {
    const run = this.run;
    if (!run) return;
    const { spec, pos } = run;
    const state = `${run.phase}|${run.left}|${this.shown}|${pos.bank}|${run.crab ? 1 : 0}|${this.sweeping ? 1 : 0}|${this.judged ? 1 : 0}`;
    if (state === this.written) return;
    this.written = state;
    const o = this.overlay;
    const index = PUZZLES.indexOf(spec) + 1;
    const cuts = `${run.left} cut${run.left === 1 ? "" : "s"}`;
    const goalText = spec.byCuts ? `<b>≤ ${spec.cuts} cuts</b> · ${cuts}` : `<b>${GOAL_SIGN[spec.goal]} ${spec.count}</b> · ${cuts}`;
    o.who.innerHTML = `<span class="pz-name">Puzzle ${roman(index)}</span> · ${goalText}`;
    this.writePips(spec, run.left);

    const display = this.shown + (this.sweeping || slain(pos) ? pos.bank : 0);
    o.count.textContent = String(display);
    if (this.prevDisplay >= 0 && display !== this.prevDisplay) {
      this.countAnim = this.playAnim(o.count, this.countAnim, display > this.prevDisplay ? TICK : FALL, display > this.prevDisplay ? 170 : 340);
    }
    this.prevDisplay = display;

    const showTotal = pos.bank > 0 && !slain(pos);
    o.total.textContent = showTotal ? `Σ ${pos.n + pos.bank}` : "";
    if (showTotal && pos.bank !== this.prevBank) this.totalAnim = this.playAnim(o.total, this.totalAnim, TICK, 180);
    this.prevBank = pos.bank;

    const showTurn = !this.judged && run.phase === "play" && run.seat !== null;
    setShown(o.turn, showTurn);
    if (showTurn) {
      setText(o.turn, run.crab ? "Crab" : "Your cut");
      setClass(o.turn, "foe", run.crab);
    }

    const won = this.judged && run.phase === "won";
    const lost = this.judged && run.phase === "lost";
    const reason = slain(pos) ? MISSED : run.left === 0 ? SPENT : OVERGROWN;
    setShown(o.verdict, this.judged);
    o.verdict.textContent = !this.judged ? "" : won ? SOLVED : reason;
    setClass(o.verdict, "won", won);
    setClass(o.verdict, "lost", lost);
    setClass(o.count, "won", won);
  }

  update(dt: number, time: number, px: number, py: number): void {
    const run = this.run;
    if (!this.active || !run) return;
    if (this.stageAt < this.stages.length) {
      this.clock += dt;
      if (this.clock >= this.gap) {
        this.clock = 0;
        this.draw(this.stages[this.stageAt++]!, this.beside);
        if (this.stageAt >= this.stages.length) this.settle();
      }
    } else if (this.sweeping) this.fall(dt);
    else if (this.pending) this.snip(dt);
    else if (this.crabIn > 0 && (this.crabIn -= dt) <= 0) this.turn();
    this.hover(px, py, time);
    this.view.update(dt, time, px, py);
    this.place(dt, time);
  }

  /** Lets the remaining loose heads fall and counts them. */
  private fall(dt: number): void {
    const run = this.run!;
    this.clock += dt;
    if (this.clock < SWEEP_STEP) return;
    this.clock = 0;
    const k = Math.min(this.sweepStep, this.sweep.length);
    if (k > 0) {
      const last = this.indexOf.get(this.sweep[this.sweep.length - 1]!) ?? this.indexOf.get(FOLD);
      if (last !== undefined) this.fx.pop(this.view.screenX(last), this.view.screenY(last), 20, ROLE.foe, this.counterX(), this.counterY(), 1);
      this.sweep.length -= k;
      this.shown += k;
      this.draw(run.pos.hydra, this.sweep);
      this.write();
      return;
    }
    this.sweeping = false;
    this.judged = true;
    this.shown = total(run.pos) - run.pos.bank;
    this.write();
    if (run.phase === "won") {
      this.countAnim = this.playAnim(this.overlay.count, this.countAnim, BUMP, 280);
      this.fx.ring(this.counterX(), this.counterY(), 120, ROLE.currency);
      this.fx.ring(this.counterX(), this.counterY(), 84, ROLE.hydra, 0.08);
      this.fx.sparks(this.view.screenX(0), this.view.screenY(0), 26, ROLE.currency, this.counterX(), this.counterY(), 10, 0.72);
      this.view.setPale(true);
      this.onWon(run.spec);
    }
  }

  /** Chooses the Crab's reply and sends its token to the head. */
  private turn(): void {
    const run = this.run!;
    const beside = run.loose.slice();
    const blow = reply(run);
    if (!blow) return;
    const chain = blow.move.chain;
    this.target = blow.fell >= 0 ? (this.indexOf.has(blow.fell) ? blow.fell : FOLD) : chain && chain.length > 0 ? chain[chain.length - 1]!.id : NONE;
    this.pending = blow;
    this.beside = beside;
    this.reach = CRAB_REACH;
  }

  private snip(dt: number): void {
    this.reach -= dt;
    if (this.reach > 0) return;
    const blow = this.pending!;
    this.pending = null;
    this.land(blow, this.beside, this.target);
    this.target = NONE;
  }

  /** Rings the head that a click would cut. */
  private hover(px: number, py: number, time: number): void {
    const run = this.run!;
    const free = !this.busy && run.phase === "play" && !run.crab;
    const id = free ? this.pick(px, py) : NONE;
    if (id !== this.aimed) {
      this.aimed = id;
      this.aimable = id !== NONE && (id === FOLD || aim(run, id) !== null);
    }
    const ok = this.aimable;
    const cursor = ok ? "pointer" : "";
    if (cursor !== this.cursor) this.canvas.style.cursor = this.cursor = cursor;
    const at = ok ? this.indexOf.get(id) : undefined;
    this.ring.visible = at !== undefined;
    if (at === undefined) return;
    const x = this.view.screenX(at);
    const y = this.view.screenY(at);
    const pulse = 1 + 0.045 * Math.sin(time * 7);
    this.ring.tint = run.weapon === "brand" ? ROLE.foe : SOLARIZED.blue;
    this.ring.position.set(x, y);
    this.ring.scale.set(((Math.max(8, this.buf.radius[at]! * this.view.scale) + HOVER_PAD) * pulse) / RING_RADIUS);
    this.view.threaten(px, py, at);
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
