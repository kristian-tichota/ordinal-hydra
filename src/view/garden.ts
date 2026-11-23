import { BitmapText, Container, Graphics, type Sprite } from "pixi.js";
import { MILESTONES, NUMERALS, SOLARIZED, TOYS, VIEW } from "../config";
import { firstOrd } from "../game/playground";
import type { State } from "../game/state";
import { psiTree } from "../math/psi";
import type { Fx } from "./fx";
import { HydraView } from "./hydra";
import { EXCITED } from "./mood";
import { DISC_RADIUS, SLEEPY_SIZE, type Textures, centered } from "./textures";
import { type Field, HUDDLE, IDLE, TOY, Toys, rand } from "./toys";
import { TreeBuf, buildNumber, buildPsi } from "./tree";

const COUNT = MILESTONES.length;
const MAX_HEADS = 96;
const PAD = 24;
const FLOOR = 40;
const HEADROOM = 16;
const SPREAD = 2;
const MAX_SCALE = 0.95;
const MIN_SCALE = 0.35;
const BAND = 4;
const HORIZON = 0.42;
const SHRINK = 0.42;
const NARROW = 0.18;
const PICK_RADIUS = 40;
const SINK = 0.4;
const SEED = 0.75;
const EASE = 4;
const FADE = 2.5;
const IDLE_ODDS = 1;
const HUDDLE_ODDS = 0.9;
const TOY_ODDS = 1.2;

const jitter = (i: number): number => ((Math.imul(i + 11, 0x9e3779b1) >>> 0) % 1000) / 1000 - 0.5;
/** Meadow spot of milestone i: across in [0, 1] and depth in [0, 1], filling the front band first. */
const SPOT_X = MILESTONES.map((_, i) => ((i % BAND) + 0.25 + (Math.floor(i / BAND) % 2) * 0.5) / BAND + jitter(i) * 0.08);
const SPOT_Z = MILESTONES.map((_, i) => Math.min(1, Math.max(0, Math.floor(i / BAND) * 0.46 + jitter(i + 5) * 0.14)));

/** The playground: one hydra per reached milestone scattered over a receding meadow, toys, and heads that choose how to play. */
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
  readonly hz = new Float32Array(MAX_HEADS);
  bodies = 0;
  readonly bodyX = new Float32Array(COUNT);
  readonly bodyY = new Float32Array(COUNT);
  readonly bodyR = new Float32Array(COUNT);
  readonly bodyZ = new Float32Array(COUNT);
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
  private readonly floor = new Graphics();
  private readonly hydras = new Container();
  private readonly seeds: Sprite[] = [];
  private readonly faces: Sprite[] = [];
  private readonly numerals: BitmapText[] = [];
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
  private horizon = 0;
  private readonly headY = new Float32Array(COUNT);
  private readonly headN = new Uint8Array(COUNT);
  private readonly aimed = new Float32Array(5);
  private readonly scratch = new Int16Array(MAX_HEADS);
  private reached = -1;
  private placed = false;
  private collected = false;
  private fresh = true;
  private dark = false;
  private ink = 0;
  private faint = 0;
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
    for (let i = 0; i < COUNT; i++) {
      this.seeds.push(centered(tex.disc, this.floor));
      this.faces.push(centered(tex.sleepy, this.floor));
      const n = new BitmapText({ text: NUMERALS[i], style: { fontFamily: "sans-serif", fontSize: 12, fontWeight: "700", fill: 0xffffff } });
      n.anchor.set(0.5, 0);
      this.floor.addChild(n);
      this.numerals.push(n);
    }
    this.layer.addChild(this.floor, this.hydras);
    this.layer.visible = false;
    canvas.addEventListener("pointermove", () => {
      if (this.onStage) for (const v of this.views) v?.wake();
    });
    window.addEventListener("pointermove", (e) => this.toys.drag(e.clientX, e.clientY));
    window.addEventListener("pointerup", () => this.toys.release(this));
    this.setTheme(false);
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    this.faint = dark ? SOLARIZED.base01 : SOLARIZED.base1;
    for (const v of this.views) v?.setTheme(dark);
    for (const s of this.seeds) s.tint = dark ? SOLARIZED.base01 : SOLARIZED.base2;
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
    this.paintNumerals();
  }

  floorAt(z: number): number {
    return this.ground - z * (this.ground - this.horizon);
  }

  shrink(z: number): number {
    return 1 - SHRINK * z;
  }

  depthAt(y: number): number {
    return Math.min(1, Math.max(0, (this.ground - y) / Math.max(1, this.ground - this.horizon)));
  }

  claim(h: number, task: number, seconds: number): void {
    this.task[h] = task;
    this.timer[h] = seconds;
  }

  cheer(h: number): void {
    const v = this.views[this.spec[h]];
    if (!v) return;
    v.wake();
    v.feel(EXCITED, 0.8, this.x[h], this.y[h], 0.8);
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    if (!this.shown) return;
    if (!this.placed) this.place();
    this.read();
    if (this.fresh) this.toys.reset(this);
    this.fresh = false;
    for (let h = 0; h < this.count; h++) {
      this.timer[h] -= dt;
      if (this.timer[h] <= 0) this.choose(h);
    }
    this.toys.step(dt, time, this);
    const ease = 1 - Math.exp(-dt * EASE);
    const fade = 1 - Math.exp(-dt * FADE);
    for (let h = 0; h < this.count; h++) this.steer(h, ease, fade);
    for (let i = 0; i < COUNT; i++) this.views[i]?.update(dt, time, pointerX, pointerY);
    const cursor = this.toys.held >= 0 ? "grabbing" : this.toys.under(pointerX, pointerY, this) >= 0 ? "grab" : "";
    if (cursor !== this.cursor) this.canvas.style.cursor = this.cursor = cursor;
  }

  /** Lays out the meadow: hydras at their spots at one shared scale shrunk with depth, the seeds, and the numerals. */
  private place(): void {
    this.placed = true;
    this.left = this.viewX + PAD;
    this.right = this.viewX + this.viewW - PAD;
    this.ground = this.viewY + this.viewH - FLOOR;
    this.horizon = this.viewY + this.viewH * HORIZON;
    this.top = this.viewY + HEADROOM;
    const width = this.right - this.left;
    this.cell = width / (BAND + 0.5);
    let k = MAX_SCALE;
    for (let i = 0; i < COUNT; i++) {
      const z = SPOT_Z[i];
      this.cx[i] = this.left + (SPOT_X[i] * (1 - NARROW * z) + (NARROW / 2) * z) * width;
      this.gy[i] = this.floorAt(z);
      const v = this.views[i];
      if (!v) continue;
      v.world.zIndex = -z;
      const d = this.shrink(z);
      k = Math.min(k, (this.gy[i] - this.top) / ((VIEW.bodyRadius - v.top + HEADROOM) * d), (this.cell * SPREAD) / Math.max(1, (v.right - v.left) * d));
    }
    k = Math.max(MIN_SCALE, k);
    this.scale = k;
    this.bodies = 0;
    for (let i = 0; i < COUNT; i++) {
      const cx = this.cx[i];
      const z = SPOT_Z[i];
      const d = this.shrink(z);
      const ks = k * d;
      const v = this.views[i];
      if (v) {
        const b = this.bodies++;
        this.bodyX[b] = cx;
        this.bodyY[b] = this.gy[i] - VIEW.bodyRadius * ks * SINK;
        this.bodyR[b] = VIEW.bodyRadius * ks;
        this.bodyZ[b] = z;
        v.pin(cx, this.bodyY[b], ks);
        this.tip[i] = this.bodyY[b] + v.top * ks;
      }
      const seed = this.seeds[i];
      const face = this.faces[i];
      seed.visible = face.visible = v === null;
      const r = VIEW.bodyRadius * ks * SEED;
      seed.position.set(cx, this.gy[i] - r * 0.6);
      seed.scale.set(r / DISC_RADIUS);
      face.position.copyFrom(seed.position);
      face.scale.set((r * 2.2) / SLEEPY_SIZE);
      if (!v) this.tip[i] = this.gy[i] - r * 2;
      this.numerals[i].position.set(cx, this.gy[i] + 10 * d);
      this.numerals[i].scale.set(0.75 + 0.25 * d);
    }
    this.paintNumerals();
    if (!this.collected) this.collect();
  }

  private paintNumerals(): void {
    for (let i = 0; i < COUNT; i++) {
      const n = this.numerals[i];
      const label = this.views[i] ? NUMERALS[i] : "?";
      if (n.text !== label) n.text = label;
      n.tint = i === this.picked ? SOLARIZED.blue : this.views[i] ? this.ink : this.faint;
    }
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
        this.hz[h] = SPOT_Z[i];
        this.slot[h] = this.scratch[j];
        this.task[h] = IDLE;
        this.timer[h] = rand(0.5, 3);
        this.weight[h] = 0;
        this.turn[h] = rand(0, Math.PI * 2);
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

  /** Picks the next pastime of head h: rest, a huddle with a neighbouring hydra, or a toy. */
  private choose(h: number): void {
    const near = this.neighbour(this.spec[h]);
    let toys = 0;
    for (let k = 0; k < TOYS.length; k++) toys += this.toys.on[k];
    const huddle = near >= 0 ? HUDDLE_ODDS : 0;
    let roll = Math.random() * (IDLE_ODDS + huddle + toys * TOY_ODDS);
    if ((roll -= IDLE_ODDS) < 0) {
      this.claim(h, IDLE, rand(2.5, 6));
      return;
    }
    if ((roll -= huddle) < 0) {
      this.side[h] = near;
      this.claim(h, HUDDLE, rand(4, 8));
      return;
    }
    let pick = Math.min(toys - 1, Math.floor(roll / TOY_ODDS));
    let k = 0;
    for (; k < TOYS.length; k++) if (this.toys.on[k] && pick-- === 0) break;
    this.claim(h, TOY + k, rand(4, 9));
  }

  /** Returns one of the two reached hydras nearest hydra i on the meadow, the nearer more often, or −1. */
  private neighbour(i: number): number {
    let a = -1;
    let b = -1;
    let da = Infinity;
    let db = Infinity;
    for (let j = 0; j < COUNT; j++) {
      if (j === i || !this.views[j]) continue;
      const d = Math.hypot(this.cx[j] - this.cx[i], (this.gy[j] - this.gy[i]) * 1.5);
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
  private steer(h: number, ease: number, fade: number): void {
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
      joy = 0.7;
    } else if (t >= TOY) {
      pull = this.toys.aim(t - TOY, h, this, this.aimed);
      gx = this.aimed[0];
      gy = this.aimed[1];
      lx = this.aimed[2];
      ly = this.aimed[3];
      joy = this.aimed[4] < 0 ? -0.9 : 0.35 + 0.5 * pull;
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
    v.lure(this.slot[h], this.tx[h], this.ty[h], this.pullOf[h] * w, this.lx[h], this.ly[h], 0.9 * w, joy * w);
  }

  /** Picks up the toy under a screen point, or else selects the nearest milestone there, front first, and pokes its hydra. */
  press(x: number, y: number): void {
    if (this.toys.grab(x, y, this)) return;
    let found = -1;
    let best = PICK_RADIUS;
    for (let i = 0; i < COUNT; i++) {
      const d = Math.hypot(x - this.cx[i], y - Math.min(this.gy[i], Math.max(this.tip[i], y))) - SPOT_Z[i];
      if (d < best) {
        best = d;
        found = i;
      }
    }
    if (found < 0) return;
    this.views[found]?.poke(x, y);
    this.pick(found);
  }
}
