import { DUMMY_FOLD as F, DUMMY_LOOK as LOOK, DUMMY_MOTION as M, VIEW } from "../../config";
import type { Cut, Hy } from "../../math/cut";
import { WAVE_RATE, waveTurn } from "../motion";
import { approach, smooth } from "../num";
import { Spring } from "../spring";
import type { TreeBuf } from "../tree";
import { DummyFold, Laid } from "./fold";

const MAX = VIEW.maxNodes;
const MIN_DUR = 0.01;
const REFIT = 1.3;
const COPIES = 64;
/** Share of the fall after which a knot left bare shows as a head. */
const BUD = 0.45;

/** The dummy's laid-out tree by node ids, gliding from the pose last drawn to the next layout. */
export class DummyLayout {
  protected readonly fold = new DummyFold();
  private laid = new Laid();
  private back = new Laid();
  protected buf = this.laid.buf;
  protected ids = this.laid.ids;
  protected indexOf = this.laid.indexOf;
  /** Drawn node standing for each node id, hidden ones included. */
  protected repOf = this.laid.repOf;
  /** Copies each drawn node stands for, and the layout inputs with each node's size factor. */
  protected run = this.laid.run;
  protected rings = this.laid.rings;
  /** World position before the sway, alpha, and growth of each node this frame. */
  protected readonly px = new Float32Array(MAX);
  protected readonly py = new Float32Array(MAX);
  /** World position after the sway, where the node is drawn and picked. */
  protected readonly wx = new Float32Array(MAX);
  protected readonly wy = new Float32Array(MAX);
  /** Phase of the slow wave in radians. */
  protected wave = 0;
  /** Share of the sway drawn; it fades to zero while still is set. */
  protected calm = 1;
  protected still = false;
  protected readonly drawn = new Float32Array(MAX);
  protected readonly grown = new Float32Array(MAX);
  /** Size factor and laid-out radius of each node this frame, easing from the pose last drawn. */
  protected readonly sc = new Float32Array(MAX);
  protected readonly rad = new Float32Array(MAX);
  /** Share of the copy tint on a copy that is still unrolling. */
  protected readonly fresh = new Float32Array(MAX);
  /** Whether a knot that became a head still shows as a knot. */
  protected readonly knotted = new Uint8Array(MAX);
  /** Nodes that left with the last change: position, alpha, and their links. */
  protected gone = 0;
  protected readonly gx = new Float32Array(MAX);
  protected readonly gy = new Float32Array(MAX);
  protected readonly gAlpha = new Float32Array(MAX);
  protected readonly g0x = new Float32Array(MAX);
  protected readonly g0y = new Float32Array(MAX);
  /** Leaving parent, or −1 when the parent stays. */
  protected readonly gUp = new Int16Array(MAX);
  /** Staying parent, or −1 when the parent leaves too. */
  protected readonly gLive = new Int16Array(MAX);
  protected readonly gFall = new Uint8Array(MAX);
  protected readonly gLeaf = new Uint8Array(MAX);
  protected readonly gLabel = new Uint8Array(MAX);
  protected readonly gRadius = new Float32Array(MAX);
  protected readonly gScale = new Float32Array(MAX);
  protected readonly camX = new Spring();
  protected readonly camY = new Spring();
  protected readonly camS = new Spring();
  protected clock = 0;
  /** Time at which the last change comes to rest. */
  protected settle = 0;
  protected placed = false;
  protected vx = 0;
  protected vy = 0;
  protected vw = 800;
  protected vh = 600;
  /** Times at which the copies of the last cut leave their originals. */
  protected readonly copyAt = new Float32Array(COPIES);
  protected copies = 0;
  /** Copies that join a stack: the stack, the node they leave, their start, and their shadow slot. */
  protected flyers = 0;
  protected readonly flyTo = new Int16Array(COPIES);
  protected readonly flyFrom = new Int16Array(COPIES);
  protected readonly flyAt = new Float32Array(COPIES);
  protected readonly flySlot = new Uint8Array(COPIES);
  private readonly fromX = new Float32Array(MAX);
  private readonly fromY = new Float32Array(MAX);
  private readonly oldX = new Float32Array(MAX);
  private readonly oldY = new Float32Array(MAX);
  private readonly oldWX = new Float32Array(MAX);
  private readonly oldWY = new Float32Array(MAX);
  private readonly fromScale = new Float32Array(MAX);
  private readonly fromRadius = new Float32Array(MAX);
  private readonly delay = new Float32Array(MAX);
  private readonly dur = new Float32Array(MAX);
  /** 1 for a node that grows out of its parent, 2 for a copy that waits on its original, 3 for a node that leaves the stack or stub it was hidden in. */
  private readonly entry = new Uint8Array(MAX);
  /** Whether a knot became a head with this change. */
  private readonly bare = new Uint8Array(MAX);
  private readonly goneOf = new Int16Array(MAX);
  private readonly gAnchor = new Int16Array(MAX);
  private goalX = 0;
  private goalY = 0;
  private goalS = 1;
  private readonly framing = new Float64Array(3);
  private readonly turn = new Float32Array(MAX);

  setViewport(x: number, y: number, w: number, h: number): void {
    if (x === this.vx && y === this.vy && w === this.vw && h === this.vh) return;
    this.vx = x;
    this.vy = y;
    this.vw = w;
    this.vh = h;
    this.fold.aspect = w / Math.max(1, h);
    if (this.placed) this.frame(true);
  }

  /** Lays out root folded around the node of id focus and glides to it; copies of a cut unroll from their originals and the head of fall drops. */
  protected load(root: Hy, cut: Cut | null, fall: number, focus: number): void {
    const old = this.laid;
    const oldBuf = old.buf;
    const oldCount = this.placed ? oldBuf.count : 0;
    this.laid = this.back;
    this.back = old;
    this.buf = this.laid.buf;
    this.ids = this.laid.ids;
    this.indexOf = this.laid.indexOf;
    this.repOf = this.laid.repOf;
    this.run = this.laid.run;
    this.rings = this.laid.rings;
    this.oldX.set(this.px);
    this.oldY.set(this.py);
    this.oldWX.set(this.wx);
    this.oldWY.set(this.wy);
    this.fold.lay(this.laid, root, focus);
    this.fold.remember();
    const order = cut ? stageOrder(cut) : null;
    const leaving = cut ? Math.max(1, cut.stages.length - 1) : 1;
    const step = Math.min(M.step, M.span / leaving);
    const { buf, ids, fromX, fromY, delay, dur, entry } = this;
    for (let i = 0; i < buf.count; i++) {
      const was = old.indexOf.get(ids[i]);
      const from = old.repOf.get(ids[i]);
      entry[i] = 0;
      this.bare[i] = was !== undefined && was < oldCount && knotAt(oldBuf, was) && !knotAt(buf, i) ? 1 : 0;
      this.fromScale[i] = this.rings.scale[i];
      this.fromRadius[i] = buf.radius[i];
      if (from !== undefined && from < oldCount) {
        entry[i] = was === undefined ? 3 : 0;
        this.fromScale[i] = old.rings.scale[from];
        if (was !== undefined && knotAt(oldBuf, was) === knotAt(buf, i)) this.fromRadius[i] = oldBuf.radius[was];
        fromX[i] = this.oldX[from];
        fromY[i] = this.oldY[from];
        delay[i] = cut ? M.lead : 0;
        dur[i] = M.glide;
      } else if (cut && cut.fresh.has(ids[i])) {
        entry[i] = 2;
        delay[i] = M.first + ((order!.get(ids[i]) ?? 1) - 1) * step;
        dur[i] = M.unroll;
      } else {
        entry[i] = oldCount > 0 ? 1 : 0;
        fromX[i] = buf.x[i];
        fromY[i] = buf.y[i];
        delay[i] = 0;
        dur[i] = oldCount > 0 ? M.grow : MIN_DUR;
      }
    }
    for (let i = 0; i < buf.count; i++) if (entry[i] === 2) this.leaveFrom(i, cut!.fresh.get(ids[i])!);
    this.copies = 0;
    if (cut) for (let k = 1; k < cut.stages.length && this.copies < COPIES; k++) this.copyAt[this.copies++] = M.first + (k - 1) * step;
    this.flyers = 0;
    if (cut) this.stackCopies(root, cut, order!, step);
    this.collect(old, oldCount, fall);
    this.clock = 0;
    this.settle = this.gone > 0 ? Math.max(M.fall, M.fade) : 0;
    for (let i = 0; i < buf.count; i++) this.settle = Math.max(this.settle, delay[i] + dur[i]);
    for (let f = 0; f < this.flyers; f++) this.settle = Math.max(this.settle, this.flyAt[f] + M.unroll);
    this.frame(!this.placed);
    if (!this.placed) this.advance(0);
    this.placed = true;
  }

  /** Lists the copies of a cut that land hidden in a stack or stub, each leaving the node that stands for its original. */
  private stackCopies(root: Hy, cut: Cut, order: Map<number, number>, step: number): void {
    for (const id of copyRoots(root, cut.fresh, [])) {
      const to = this.repOf.get(id);
      if (this.indexOf.has(id) || to === undefined || to === 0 || this.flyers >= COPIES) continue;
      const f = this.flyers++;
      this.flyTo[f] = to;
      this.flyFrom[f] = this.repOf.get(cut.fresh.get(id)!) ?? this.buf.parent[to];
      this.flyAt[f] = M.first + ((order.get(id) ?? 1) - 1) * step;
    }
    for (let f = 0; f < this.flyers; f++) {
      let later = 0;
      for (let g = 0; g < this.flyers; g++) if (this.flyTo[g] === this.flyTo[f] && this.flyAt[g] > this.flyAt[f]) later++;
      this.flySlot[f] = Math.max(1, Math.min(F.shadows, this.run[this.flyTo[f]] - 1 - later));
    }
  }

  /** Starts a copy where its original stands when the copy leaves. */
  private leaveFrom(i: number, source: number): void {
    const s = this.repOf.get(source);
    if (s === undefined || this.entry[s] === 2) {
      const p = this.buf.parent[i];
      this.fromX[i] = this.buf.x[p];
      this.fromY[i] = this.buf.y[p];
      return;
    }
    const e = smooth((this.delay[i] - this.delay[s]) / Math.max(MIN_DUR, this.dur[s]));
    this.fromX[i] = this.fromX[s] + (this.buf.x[s] - this.fromX[s]) * e;
    this.fromY[i] = this.fromY[s] + (this.buf.y[s] - this.fromY[s]) * e;
  }

  /** Records the drawn nodes of the old tree that the new one no longer draws; hidden ones head for their stand-in. */
  private collect(old: Laid, oldCount: number, fall: number): void {
    const { buf: oldBuf, ids: oldIds } = old;
    this.gone = 0;
    this.goneOf[0] = -1;
    for (let o = 1; o < oldCount; o++) {
      if (this.indexOf.has(oldIds[o])) {
        this.goneOf[o] = -1;
        continue;
      }
      const j = this.gone++;
      this.goneOf[o] = j;
      const p = oldBuf.parent[o];
      const live = this.indexOf.get(oldIds[p]);
      this.gLive[j] = live ?? -1;
      this.gUp[j] = live === undefined ? this.goneOf[p] : -1;
      this.gAnchor[j] = this.repOf.get(oldIds[o]) ?? live ?? (this.gUp[j] >= 0 ? this.gAnchor[this.gUp[j]] : 0);
      this.g0x[j] = this.oldWX[o];
      this.g0y[j] = this.oldWY[o];
      this.gFall[j] = oldIds[o] === fall ? 1 : 0;
      this.gLeaf[j] = knotAt(oldBuf, o) ? 0 : 1;
      this.gLabel[j] = oldBuf.kind[o];
      this.gRadius[j] = oldBuf.radius[o];
      this.gScale[j] = old.rings.scale[o];
    }
  }

  /** Steps the change and the camera by dt. */
  protected advance(dt: number): void {
    this.clock += dt;
    const t = this.clock;
    const { buf, px, py, drawn, grown, fromX, fromY, delay, dur, entry } = this;
    for (let i = 0; i < buf.count; i++) {
      const e = smooth((t - delay[i]) / Math.max(MIN_DUR, dur[i]));
      const p = buf.parent[i];
      const ox = entry[i] === 1 && p >= 0 ? px[p] : fromX[i];
      const oy = entry[i] === 1 && p >= 0 ? py[p] : fromY[i];
      px[i] = ox + (buf.x[i] - ox) * e;
      py[i] = oy + (buf.y[i] - oy) * e;
      drawn[i] = entry[i] === 2 && t < delay[i] ? 0 : 1;
      this.sc[i] = this.fromScale[i] + (this.rings.scale[i] - this.fromScale[i]) * e;
      this.rad[i] = this.fromRadius[i] + (buf.radius[i] - this.fromRadius[i]) * e;
      const bud = smooth((t - M.fall * BUD) / M.grow);
      grown[i] = entry[i] === 1 || entry[i] === 3 ? 0.25 + 0.75 * e : this.bare[i] ? 0.4 + 0.6 * bud : 1;
      this.knotted[i] = this.bare[i] && t < M.fall * BUD ? 1 : 0;
      this.fresh[i] = entry[i] === 2 ? 1 - smooth((t - delay[i] - dur[i] * 0.6) / (dur[i] * 0.6)) : 0;
    }
    this.wave += dt * WAVE_RATE * LOOK.swayRate;
    this.calm = approach(this.calm, this.still ? 0 : 1, M.calm, dt);
    sway(buf.count, buf.parent, buf.depth, px, py, this.wx, this.wy, this.turn, this.wave, this.calm);
    for (let j = 0; j < this.gone; j++) {
      if (this.gFall[j]) {
        const f = smooth(t / M.fall);
        this.gx[j] = this.g0x[j] + LOOK.fallX * f;
        this.gy[j] = this.g0y[j] + LOOK.fallY * f * f;
        this.gAlpha[j] = 1 - f;
        continue;
      }
      const f = smooth(t / M.fade);
      const a = this.gAnchor[j];
      this.gx[j] = this.g0x[j] + (this.wx[a] - this.g0x[j]) * f;
      this.gy[j] = this.g0y[j] + (this.wy[a] - this.g0y[j]) * f;
      this.gAlpha[j] = 1 - f;
    }
    this.camX.step(this.goalX, M.camera, dt);
    this.camY.step(this.goalY, M.camera, dt);
    this.camS.step(this.goalS, M.camera, dt);
  }

  /** Frames the target layout; holds the camera while the hydra fits unless snap is set. */
  private frame(snap: boolean): void {
    const f = this.framing;
    this.goalFor(this.buf, f, snap);
    this.goalX = f[0];
    this.goalY = f[1];
    this.goalS = f[2];
    if (!snap) return;
    this.camX.set(f[0]);
    this.camY.set(f[1]);
    this.camS.set(f[2]);
  }

  /** Writes the camera x, y, and scale that frame buf into out, keeping the current goal while buf fits unless snap is set. */
  protected goalFor(buf: TreeBuf, out: Float64Array, snap: boolean): void {
    let minX = -LOOK.foot * 1.6;
    let maxX = LOOK.foot * 1.6;
    let minY = -VIEW.bodyRadius * 1.5;
    let maxY = LOOK.post + LOOK.postWidth;
    for (let i = 1; i < buf.count; i++) {
      const r = buf.radius[i];
      const pad = r * (buf.kids[i] === 0 ? 1.6 : 1.4) + (buf.kind[i] > 0 ? r * 3 : 0);
      minX = Math.min(minX, buf.x[i] - pad);
      maxX = Math.max(maxX, buf.x[i] + pad);
      minY = Math.min(minY, buf.y[i] - pad);
      maxY = Math.max(maxY, buf.y[i] + pad);
    }
    const pad = LOOK.pad;
    const s = Math.min(LOOK.maxScale, (this.vw - 2 * pad) / (maxX - minX), (this.vh - 2 * pad) / (maxY - minY));
    const x = this.vx + this.vw / 2 - ((minX + maxX) / 2) * s;
    const y = this.vy + this.vh / 2 - ((minY + maxY) / 2) * s;
    const g = this.goalS;
    const fits = this.goalX + minX * g >= this.vx + pad * 0.5 && this.goalX + maxX * g <= this.vx + this.vw - pad * 0.5 && this.goalY + minY * g >= this.vy + pad * 0.5 && this.goalY + maxY * g <= this.vy + this.vh;
    const keep = !snap && fits && s < g * REFIT;
    out[0] = keep ? this.goalX : x;
    out[1] = keep ? this.goalY : y;
    out[2] = keep ? g : s;
  }
}

/** Writes into wx, wy the positions x, y with each rod turned at its knot by amp of the wave. */
export function sway(count: number, parent: Int16Array, depth: Uint8Array, x: Float32Array, y: Float32Array, wx: Float32Array, wy: Float32Array, turn: Float32Array, wave: number, amp: number): void {
  wx[0] = x[0];
  wy[0] = y[0];
  turn[0] = 0;
  for (let i = 1; i < count; i++) {
    const p = parent[i];
    const dx = x[i] - x[p];
    const dy = y[i] - y[p];
    const a = turn[p] + waveTurn(wave, depth[i], Math.atan2(dx, -dy), LOOK.sway * amp);
    const c = Math.cos(a);
    const s = Math.sin(a);
    turn[i] = a;
    wx[i] = wx[p] + dx * c - dy * s;
    wy[i] = wy[p] + dx * s + dy * c;
  }
}

/** Appends to out the ids of the fresh nodes whose parents are not fresh: the top of each copy. */
export function copyRoots(n: Hy, fresh: ReadonlyMap<number, number>, out: number[]): number[] {
  for (const k of n.kids) {
    if (fresh.has(k.id)) out.push(k.id);
    else copyRoots(k, fresh, out);
  }
  return out;
}

/** Whether drawn node i is a knot: it carries drawn children or stands for a folded branch. */
export function knotAt(buf: TreeBuf, i: number): boolean {
  return buf.kids[i] > 0 || buf.stub[i] === 1;
}

/** Returns the stage at which each fresh node of a cut first appears. */
function stageOrder(cut: Cut): Map<number, number> {
  const order = new Map<number, number>();
  const walk = (n: Hy, k: number): void => {
    if (cut.fresh.has(n.id) && !order.has(n.id)) order.set(n.id, k);
    for (const c of n.kids) walk(c, k);
  };
  for (let k = 1; k < cut.stages.length; k++) walk(cut.stages[k]!, k);
  return order;
}
