import { Container, type Sprite } from "pixi.js";
import { GOAL_SIGN, LOOSE_SHOWN, type LabourSpec, ROLE, SOLARIZED, type Seat } from "../config";
import { type Blow, type Run, type Weapon, aim, enter, reply, sing, sit, slain, strike, total, undo } from "../game/labours";
import type { Hy } from "../math/cut";
import type { DuelOverlay } from "../ui/contract";
import type { Fx } from "./fx";
import { HydraView } from "./hydra";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, RING_RADIUS, type Textures, centered } from "./textures";
import { TreeBuf } from "./tree";

const FOLD = -2;
const NONE = -1;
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
const OVER = "Too many";
const SPENT = "Out of cuts";

const keyOf = (id: number): number => (Math.imul(id + 7, 0x9e3779b1) ^ 0x5bd1e995) | 0;

/** Plays a Labour on a foe hydra: staged cuts, the Crab's replies, the final sweep. */
export class LabourShow {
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
  private pending: Blow | null = null;
  private target = NONE;
  private sweep: number[] = [];
  private sweeping = false;
  private judged = false;
  private sweepStep = 1;
  private shown = 0;
  private written = "";
  private aimed = NONE;
  private aimable = false;
  private cursor = "";
  private onWon: (spec: LabourSpec) => void = () => undefined;

  constructor(
    tex: Textures,
    private readonly fx: Fx,
    private readonly overlay: DuelOverlay,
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

  /** True while a cut, a reply, or the final sweep plays. */
  get busy(): boolean {
    return this.stageAt < this.stages.length || this.crabIn > 0 || this.pending !== null || this.sweeping;
  }

  /** Starts a Labour and shows its hydra. */
  open(spec: LabourSpec, onWon: (spec: LabourSpec) => void): void {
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
    this.canvas.style.cursor = this.cursor = "";
  }

  restart(): void {
    if (this.run) this.begin(this.run.spec);
  }

  private begin(spec: LabourSpec): void {
    this.run = enter(spec);
    this.halt();
    this.cx.set(this.homeX);
    this.cy.set(this.homeY);
    this.rest();
  }

  private halt(): void {
    this.stages = [];
    this.stageAt = 0;
    this.crabIn = 0;
    this.pending = null;
    this.target = NONE;
    this.sweeping = false;
    this.judged = false;
    this.aimed = NONE;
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

  /** Plays the note. */
  sing(): void {
    const run = this.run;
    if (!run || this.busy) return;
    const blow = sing(run);
    if (!blow) return;
    this.fx.ring(this.counterX(), this.counterY(), 90, ROLE.foe);
    this.settle();
  }

  undo(): void {
    if (!this.run || !undo(this.run)) return;
    this.halt();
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
    const at = this.indexOf.get(id);
    if (at !== undefined) {
      const x = this.view.screenX(at);
      const y = this.view.screenY(at);
      this.view.hit(at);
      if (blow.cut && blow.move.weapon === "club") this.fx.ring(x, y, 22, ROLE.foe);
      else this.fx.pop(x, y, 22, ROLE.foe, this.counterX(), this.counterY(), 2);
    }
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

  private write(): void {
    const run = this.run;
    if (!run) return;
    const { spec, pos } = run;
    const state = `${run.phase}|${run.left}|${this.shown}|${pos.bank}|${this.sweeping ? 1 : 0}|${this.judged ? 1 : 0}`;
    if (state === this.written) return;
    this.written = state;
    const o = this.overlay;
    o.who.innerHTML = `<b>${GOAL_SIGN[spec.goal]} ${spec.count}</b> · ${run.left} cut${run.left === 1 ? "" : "s"}`;
    o.count.textContent = String(this.shown + (this.sweeping || slain(pos) ? pos.bank : 0));
    o.total.textContent = pos.bank > 0 && !slain(pos) ? `Σ ${pos.n + pos.bank}` : "";
    const beyond = spec.goal !== "least" && total(pos) + pos.hydra.kids.length > spec.count;
    const lost = slain(pos) ? MISSED : beyond ? OVER : SPENT;
    o.verdict.textContent = !this.judged ? "" : run.phase === "won" ? SOLVED : lost;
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
    this.hover(px, py);
    this.view.update(dt, time, px, py);
    this.place(dt);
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
      this.fx.ring(this.counterX(), this.counterY(), 110, ROLE.currency);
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
  private hover(px: number, py: number): void {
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
    this.ring.position.set(x, y);
    this.ring.scale.set((Math.max(8, this.buf.radius[at]! * this.view.scale) + HOVER_PAD) / RING_RADIUS);
    this.view.threaten(px, py, at);
  }

  /** Glides the Crab's token between its home and the head it cuts. */
  private place(dt: number): void {
    const run = this.run!;
    this.crab.visible = run.spec.kind === "contest";
    if (!this.crab.visible) return;
    const at = this.pending ? this.indexOf.get(this.target) : undefined;
    const gx = at === undefined ? this.homeX : this.view.screenX(at) + TOKEN * 0.9;
    const gy = at === undefined ? this.homeY : this.view.screenY(at) - TOKEN * 0.9;
    this.crab.position.set(this.cx.step(gx, TOKEN_W, dt), this.cy.step(gy, TOKEN_W, dt));
    this.crab.alpha = run.crab || this.pending ? 1 : 0.55;
  }
}
