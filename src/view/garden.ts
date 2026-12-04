import { Container, Graphics, type Sprite } from "pixi.js";
import { sound } from "../audio/sound";
import { MILESTONES, SOLARIZED, TOYS, VIEW } from "../config";
import { firstOrd } from "../game/playground";
import type { State } from "../game/state";
import { psiTree } from "../math/psi";
import type { Fx } from "./fx";
import { HydraView } from "./hydra";
import { EXCITED } from "./mood";
import { TAU } from "./num";
import { DISC_RADIUS, type Textures, centered } from "./textures";
import { BRISK, type Field, HUDDLE, IDLE, TOY, Toys, nearest, rand } from "./toys";
import { TreeBuf, buildNumber, buildPsi } from "./tree";

const COUNT = MILESTONES.length;
const MAX_HEADS = 96;
const PAD = 24;
const HEADROOM = 16;
const LABELS = 70;
const SPREAD = 2.1;
const MAX_SCALE = 1.25;
const MIN_SCALE = 0.3;
const HILL = 0.1;
const HILL_MAX = 70;
const GROUND_STEP = 8;
const SINK = 0.4;
const SEED = 0.75;
const EASE = 4;
const BRISK_EASE = 14;
const FADE = 2.5;
const IDLE_ODDS = 3.2;
const HUDDLE_ODDS = 0.6;
const TOY_ODDS = 1;
const GLANCE = 0.45;
const GLANCE_CELLS = 3;
const HEAD_HIT = 1.5;

/** Height of the rolling ground, as a share of the hill, at u across. */
const hill = (u: number): number => 0.55 + 0.3 * Math.sin(TAU * u + 0.4) + 0.15 * Math.sin(Math.PI * 5 * u + 1.1);

/** The playground: a row of milestone hydras on rolling ground, with toys and pastimes. */
export class GardenShow implements Field {
  /** True while the playground's tab is open. */
  open = false;
  /** Index of the selected milestone, or −1. */
  picked = -1;
  readonly layer = new Container();
  count = 0;
  readonly x = new Float32Array(MAX_HEADS);
  readonly y = new Float32Array(MAX_HEADS);
  readonly r = new Float32Array(MAX_HEADS);
  readonly px = new Float32Array(MAX_HEADS);
  readonly py = new Float32Array(MAX_HEADS);
  readonly reach = new Float32Array(MAX_HEADS);
  readonly rest = new Float32Array(MAX_HEADS);
  bodies = 0;
  readonly bodyX = new Float32Array(COUNT);
  readonly bodyY = new Float32Array(COUNT);
  readonly bodyR = new Float32Array(COUNT);
  readonly calm = new Float32Array(COUNT);
  readonly spec = new Int8Array(MAX_HEADS);
  readonly task = new Int8Array(MAX_HEADS);
  ground = 0;
  left = 0;
  right = 0;
  top = 0;
  cell = 1;
  scale = 1;
  private onStage = false;
  private cursor = "";
  private readonly land = new Graphics();
  private readonly hydras = new Container();
  private readonly seeds: Sprite[] = [];
  private readonly views: (HydraView | null)[] = MILESTONES.map(() => null);
  private readonly toys: Toys;
  private readonly buf = new TreeBuf();
  private readonly slot = new Int16Array(MAX_HEADS);
  private readonly timer = new Float32Array(MAX_HEADS);
  private readonly weight = new Float32Array(MAX_HEADS);
  private readonly side = new Int8Array(MAX_HEADS);
  private readonly turn = new Float32Array(MAX_HEADS);
  private readonly tx = new Float32Array(MAX_HEADS);
  private readonly ty = new Float32Array(MAX_HEADS);
  private readonly lx = new Float32Array(MAX_HEADS);
  private readonly ly = new Float32Array(MAX_HEADS);
  private readonly pullOf = new Float32Array(MAX_HEADS);
  private readonly cx = new Float32Array(COUNT);
  private readonly gy = new Float32Array(COUNT);
  private readonly tip = new Float32Array(COUNT);
  private rise = 0;
  private readonly headY = new Float32Array(COUNT);
  private readonly headN = new Uint8Array(COUNT);
  private readonly aimed = new Float32Array(5);
  private readonly appeal = new Float32Array(TOYS.length);
  private readonly scratch = new Int16Array(MAX_HEADS);
  private reached = -1;
  private placed = false;
  private collected = false;
  private fresh = true;
  private dark = false;
  private ink = 0;
  private viewX = 0;
  private viewY = 0;
  private viewW = 800;
  private viewH = 600;

  constructor(
    private readonly tex: Textures,
    fx: Fx,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.toys = new Toys(tex, fx, this.hydras);
    this.hydras.sortableChildren = true;
    for (let i = 0; i < COUNT; i++) this.seeds.push(centered(tex.disc, this.land));
    this.layer.addChild(this.land, this.hydras);
    this.layer.visible = false;
    canvas.addEventListener("pointermove", () => {
      if (this.onStage) for (const v of this.views) v?.wake();
    });
    window.addEventListener("pointermove", (e) => this.toys.drag(e.clientX, e.clientY, this));
    window.addEventListener("pointerup", () => this.toys.release(this));
    this.setTheme(false);
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    for (const v of this.views) v?.setTheme(dark);
    for (const s of this.seeds) s.tint = dark ? SOLARIZED.base02 : SOLARIZED.base2;
    this.toys.setTint(this.ink, dark ? 0x000000 : SOLARIZED.base01);
    this.placed = false;
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    if (x === this.viewX && y === this.viewY && w === this.viewW && h === this.viewH) return;
    this.viewX = x;
    this.viewY = y;
    this.viewW = w;
    this.viewH = h;
    this.placed = false;
  }

  get shown(): boolean {
    return this.onStage;
  }

  /** Shows or hides the playground on stage. */
  setShown(on: boolean): void {
    if (on === this.onStage) return;
    this.onStage = on;
    this.layer.visible = on;
    if (on) for (const v of this.views) v?.wake();
    else this.toys.release(this);
  }

  /** Removes every hydra, for a state loaded in place of the current one. */
  reset(): void {
    for (let i = 0; i < COUNT; i++) {
      const v = this.views[i];
      if (!v) continue;
      this.hydras.removeChild(v.world);
      v.world.destroy({ children: true });
      this.views[i] = null;
    }
    this.reached = this.picked = -1;
    this.count = 0;
    this.placed = this.collected = false;
    this.fresh = true;
    this.toys.forget();
  }

  /** Adds hydras for newly reached milestones and switches toys by the state. */
  sync(s: State): void {
    const p = s.playground;
    for (let k = 0; k < TOYS.length; k++) this.toys.on[k] = p.toys.includes(TOYS[k].id) ? 1 : 0;
    if (p.milestones.length === this.reached) return;
    this.reached = p.milestones.length;
    MILESTONES.forEach((m, i) => {
      if (this.views[i] || m.at === null || !p.milestones.includes(m.id)) return;
      const view = new HydraView(this.tex);
      view.setTheme(this.dark);
      const ord = firstOrd(m.at);
      if ("pow" in m.at) buildNumber(this.buf, ord, 0, 10);
      else buildPsi(this.buf, psiTree(ord));
      view.apply(this.buf);
      this.views[i] = view;
      this.hydras.addChild(view.world);
    });
    this.placed = this.collected = false;
  }

  /** Selects milestone i, or none with −1; its hydra cheers. */
  pick(i: number): void {
    this.picked = i;
    const v = i >= 0 ? this.views[i] : null;
    if (v) {
      v.wake();
      v.feel(EXCITED, 0.9, Number.NaN, Number.NaN, 1.2);
    }
  }

  floor(x: number): number {
    const u = (x - this.left) / Math.max(1, this.right - this.left);
    return this.ground - this.rise * hill(Math.min(1, Math.max(0, u)));
  }

  /** Returns the foot and top of milestone i's hydra, or null while off stage. */
  spot(i: number): { x: number; foot: number; top: number } | null {
    return this.placed && this.onStage ? { x: this.cx[i], foot: this.gy[i] + VIEW.bodyRadius * this.scale * (1 - SINK), top: this.tip[i] } : null;
  }

  claim(h: number, task: number, seconds: number): void {
    this.task[h] = task;
    this.timer[h] = seconds;
  }

  cheer(h: number): void {
    this.calm[this.spec[h]] = 0;
    const v = this.views[this.spec[h]];
    if (!v) return;
    v.wake();
    v.feel(EXCITED, 0.8, this.x[h], this.y[h], 0.8);
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    if (!this.shown) return;
    if (!this.placed) this.place();
    if (this.grown()) this.collect();
    this.read();
    for (let i = 0; i < COUNT; i++) this.calm[i] += dt;
    if (this.fresh) this.toys.reset(this);
    this.fresh = false;
    for (let h = 0; h < this.count; h++) {
      this.timer[h] -= dt;
      if (this.timer[h] <= 0) this.choose(h);
    }
    this.toys.step(dt, time, this);
    const ease = 1 - Math.exp(-dt * EASE);
    const brisk = 1 - Math.exp(-dt * BRISK_EASE);
    const fade = 1 - Math.exp(-dt * FADE);
    for (let h = 0; h < this.count; h++) this.steer(h, ease, brisk, fade);
    for (let i = 0; i < COUNT; i++) this.views[i]?.update(dt, time, pointerX, pointerY);
    const cursor = this.toys.held >= 0 ? "grabbing" : this.toys.under(pointerX, pointerY, this) >= 0 ? "grab" : "";
    if (cursor !== this.cursor) this.canvas.style.cursor = this.cursor = cursor;
  }

  /** Lays out the row of hydras, the ground line, and the seeds at one scale. */
  private place(): void {
    this.placed = true;
    const left = this.left;
    const width = this.right - this.left;
    const ground = this.ground;
    this.left = this.viewX + PAD;
    this.right = this.viewX + this.viewW - PAD;
    this.ground = this.viewY + this.viewH - LABELS;
    this.top = this.viewY + HEADROOM;
    this.rise = Math.min(HILL_MAX, this.viewH * HILL);
    this.cell = (this.right - this.left) / COUNT;
    let k = MAX_SCALE;
    for (let i = 0; i < COUNT; i++) {
      this.cx[i] = this.left + this.cell * (i + 0.5);
      this.gy[i] = this.floor(this.cx[i]);
      const v = this.views[i];
      if (!v) continue;
      k = Math.min(k, (this.gy[i] - this.top) / (VIEW.bodyRadius - v.top + HEADROOM), (this.cell * SPREAD) / Math.max(1, v.right - v.left));
    }
    k = Math.max(MIN_SCALE, k);
    this.scale = k;
    this.bodies = 0;
    for (let i = 0; i < COUNT; i++) {
      const cx = this.cx[i];
      const v = this.views[i];
      if (v) {
        const b = this.bodies++;
        this.bodyX[b] = cx;
        this.bodyY[b] = this.gy[i] - VIEW.bodyRadius * k * SINK;
        this.bodyR[b] = VIEW.bodyRadius * k;
        v.pin(cx, this.bodyY[b], k);
        this.tip[i] = this.bodyY[b] + v.top * k;
      }
      const seed = this.seeds[i];
      seed.visible = v === null;
      const r = VIEW.bodyRadius * k * SEED;
      seed.position.set(cx, this.gy[i] - r * 0.6);
      seed.scale.set(r / DISC_RADIUS);
      if (!v) this.tip[i] = this.gy[i] - r * 2;
    }
    this.land.clear();
    this.land.moveTo(this.left - PAD / 2, this.floor(this.left));
    for (let x = this.left; x <= this.right; x += GROUND_STEP) this.land.lineTo(x, this.floor(x));
    this.land.lineTo(this.right + PAD / 2, this.floor(this.right)).stroke({ width: 1.5, color: this.ink, alpha: 0.35 });
    if (!this.fresh && width > 0) this.toys.refit(this, left, width, ground);
    if (!this.collected) this.collect();
  }

  /** Tests whether the live heads differ from the registered ones, as while hydras grow in. */
  private grown(): boolean {
    let live = 0;
    for (let i = 0; i < COUNT; i++) live += this.views[i]?.headSlots(this.scratch) ?? 0;
    return Math.min(live, MAX_HEADS) !== this.count;
  }

  /** Registers the live heads of every hydra. */
  private collect(): void {
    this.collected = true;
    this.count = 0;
    for (let i = 0; i < COUNT; i++) {
      const v = this.views[i];
      if (!v) continue;
      const n = v.headSlots(this.scratch);
      for (let j = 0; j < n && this.count < MAX_HEADS; j++) {
        const h = this.count++;
        this.spec[h] = i;
        this.slot[h] = this.scratch[j];
        this.task[h] = IDLE;
        this.timer[h] = rand(0.5, 3);
        this.weight[h] = 0;
        this.turn[h] = rand(0, TAU);
      }
    }
    this.toys.forget();
  }

  /** Reads head, neck base, and reach of every registered head in screen space. */
  private read(): void {
    this.headY.fill(0);
    this.headN.fill(0);
    for (let h = 0; h < this.count; h++) {
      const v = this.views[this.spec[h]]!;
      const s = this.slot[h];
      const p = v.slotParent(s);
      this.x[h] = v.slotScreenX(s);
      this.y[h] = v.slotScreenY(s);
      this.r[h] = v.slotRadius(s);
      this.px[h] = v.slotScreenX(p);
      this.py[h] = v.slotScreenY(p);
      this.reach[h] = v.slotLength(s);
      this.rest[h] = v.slotRestAngle(s);
      this.headY[this.spec[h]] += this.y[h];
      this.headN[this.spec[h]]++;
    }
    for (let i = 0; i < COUNT; i++) if (this.headN[i] > 0) this.headY[i] /= this.headN[i];
  }

  /** Picks the next pastime of head h: mostly rest, sometimes a huddle or a toy. */
  private choose(h: number): void {
    const near = this.neighbour(this.spec[h]);
    let toys = 0;
    for (let k = 0; k < TOYS.length; k++) {
      this.appeal[k] = this.toys.on[k] ? TOY_ODDS * this.toys.appeal(k, h, this) : 0;
      toys += this.appeal[k];
    }
    const huddle = near >= 0 ? HUDDLE_ODDS : 0;
    let roll = Math.random() * (IDLE_ODDS + huddle + toys);
    if ((roll -= IDLE_ODDS) < 0) {
      this.claim(h, IDLE, rand(4, 9));
      return;
    }
    if ((roll -= huddle) < 0) {
      this.side[h] = near;
      this.claim(h, HUDDLE, rand(3, 6));
      return;
    }
    let k = 0;
    while (k < TOYS.length - 1 && (roll -= this.appeal[k]) >= 0) k++;
    if (!this.toys.on[k]) return this.claim(h, IDLE, rand(4, 9));
    this.claim(h, TOY + k, rand(3, 6));
  }

  /** Returns one of the two reached hydras nearest hydra i, or −1. */
  private neighbour(i: number): number {
    let a = -1;
    let b = -1;
    let da = Infinity;
    let db = Infinity;
    for (let j = 0; j < COUNT; j++) {
      if (j === i || !this.views[j]) continue;
      const d = Math.abs(this.cx[j] - this.cx[i]);
      if (d < da) {
        b = a;
        db = da;
        a = j;
        da = d;
      } else if (d < db) {
        b = j;
        db = d;
      }
    }
    return b >= 0 && Math.random() < 0.35 ? b : a;
  }

  /** Eases head h toward its pastime's targets and hands them to its hydra. */
  private steer(h: number, slow: number, brisk: number, fade: number): void {
    let ease = slow;
    let quick = 0;
    const t = this.task[h];
    let pull = 0;
    let gx = this.tx[h];
    let gy = this.ty[h];
    let lx = this.lx[h];
    let ly = this.ly[h];
    let joy = 0;
    if (t === HUDDLE) {
      const a = this.spec[h];
      const b = this.side[h];
      const cx = (this.cx[a] + this.cx[b]) / 2;
      const cy = (this.headY[a] + this.headY[b]) / 2;
      const ring = this.r[h] * 1.4;
      gx = cx + Math.cos(this.turn[h]) * ring;
      gy = cy + Math.sin(this.turn[h]) * ring * 0.6;
      lx = cx;
      ly = cy;
      pull = 0.85;
      joy = 0.45;
    } else if (t >= TOY) {
      pull = this.toys.aim(t - TOY, h, this, this.aimed);
      gx = this.aimed[0];
      gy = this.aimed[1];
      lx = this.aimed[2];
      ly = this.aimed[3];
      joy = this.aimed[4] < 0 ? -0.9 : 0.25 + 0.35 * pull;
      if (this.aimed[4] === BRISK) {
        ease = brisk;
        quick = 1;
      }
    }
    const busy = t !== IDLE ? 1 : 0;
    this.weight[h] += (busy - this.weight[h]) * fade;
    this.pullOf[h] += (pull - this.pullOf[h]) * fade;
    if (this.weight[h] < 0.02 && busy) {
      this.tx[h] = gx;
      this.ty[h] = gy;
      this.lx[h] = lx;
      this.ly[h] = ly;
    } else {
      this.tx[h] += (gx - this.tx[h]) * ease;
      this.ty[h] += (gy - this.ty[h]) * ease;
      this.lx[h] += (lx - this.lx[h]) * ease;
      this.ly[h] += (ly - this.ly[h]) * ease;
    }
    const w = this.weight[h];
    const v = this.views[this.spec[h]]!;
    let look = 0.9 * w;
    let lookX = this.lx[h];
    let lookY = this.ly[h];
    const eye = t === IDLE ? this.toys.focus(this.aimed) : 0;
    if (eye > 0 && Math.abs(this.aimed[0] - this.x[h]) < GLANCE_CELLS * this.cell) {
      look = Math.max(look, GLANCE * eye);
      lookX = this.aimed[0];
      lookY = this.aimed[1];
    }
    v.lure(this.slot[h], this.tx[h], this.ty[h], this.pullOf[h] * w, lookX, lookY, look, joy * w, quick * w);
  }

  /** Picks up the toy at a point, or selects and pokes the milestone hydra whose head or column is there. */
  press(x: number, y: number): void {
    if (this.toys.grab(x, y, this)) return;
    const h = nearest(this, x, y);
    const head = h >= 0 && Math.hypot(x - this.x[h], y - this.y[h]) < this.r[h] * HEAD_HIT;
    const i = head ? this.spec[h] : Math.floor((x - this.left) / this.cell);
    const hit = head || (i >= 0 && i < COUNT && this.views[i] !== null && y >= this.tip[i] - HEADROOM && y <= this.gy[i] + LABELS);
    if (!hit) return this.pick(-1);
    this.views[i]!.poke(x, y);
    sound.play("poke", x);
    this.pick(i);
  }
}
