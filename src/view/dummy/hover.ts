import { DUMMY_LOOK as LOOK, DUMMY_MENU as MENU, VIEW } from "../../config";
import { DUMMY_ACTIONS, type DummyAction, type DummyMenu } from "../../game/dummy";
import { wrap } from "../num";
import { DummyGhost } from "./ghost";
import { knotAt } from "./layout";

const MIN_REACH = 18;
const REACH = 1.6;
const CORE_REACH = 14;
const TURN = Math.PI / 8;
const BUTTON = MENU.size / 2;
const SLOT = MENU.size + MENU.space;
/** Reach of a label sprout from a head tip, from its start to its far heads, and beside a knot, in node radii. */
const SPROUT_FROM = 1.45;
const SPROUT_HEAD = 4.1;
const SPROUT_KNOT = 8;

/** Returns 2 on the arc's button band, 1 on the node or inside its sector, else 0. */
export function arcZone(px: number, py: number, ax: number, ay: number, nr: number, ring: number, band: number, mid: number, half: number): number {
  const dx = px - ax;
  const dy = py - ay;
  const d = Math.hypot(dx, dy);
  if (d < nr) return 1;
  if (Math.abs(wrap(Math.atan2(dy, dx) - mid)) > half) return 0;
  if (Math.abs(d - ring) <= band) return 2;
  return d < ring ? 1 : 0;
}

/** Returns the distance from (x, y) to the segment from (x0, y0) to (x1, y1). */
function toSegment(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len)) : 0;
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}

/** Hover picking and the action arc geometry for the dummy. */
export class DummyHover extends DummyGhost {
  readonly menu: DummyMenu = {
    id: -1, pinned: false, aim: null, x: DUMMY_ACTIONS.map(() => 0), y: DUMMY_ACTIONS.map(() => 0),
    hasCut: false, hasGrow: false, hasLabel: false, hasPrune: false, canCut: false, canGrow: false, canLabel: false,
  };
  protected menuId = -1;
  protected menuAction: DummyAction | null = null;
  protected pinned = false;
  private readonly arc = { x: 0, y: 0, nr: 0, ring: 0, mid: 0, half: 0, on: false };
  private readonly offered = DUMMY_ACTIONS.map(() => false);
  private readonly placedShown = DUMMY_ACTIONS.map(() => false);
  private onMenu: (() => void) | null = null;
  private readonly seg = new Float64Array(12);
  private readonly sent = { id: -1, v: -1, pin: false, aim: null as DummyAction | null, x: 0, y: 0, l: 0, t: 0, w: 0, h: 0 };

  setMenuListener(fn: (() => void) | null): void {
    this.onMenu = fn;
    fn?.();
  }

  protected rx(i: number): number {
    return this.camX.value + this.px[i] * this.camS.value;
  }

  protected ry(i: number): number {
    return this.camY.value + this.py[i] * this.camS.value;
  }

  protected hitReach(i: number): number {
    return Math.max(MIN_REACH, i === 0 ? this.reach(0) : this.rad[i] * this.camS.value * REACH);
  }

  protected pick(x: number, y: number, skip = -1): number {
    const { buf } = this;
    const S = this.camS.value;
    let best = -1;
    let near = Infinity;
    for (let i = 0; i < buf.count; i++) {
      if (i === skip || this.drawn[i] <= 0) continue;
      const d = Math.hypot(this.sx(i) - x, this.sy(i) - y);
      const r = skip >= 0 ? Math.min(CORE_REACH, i === 0 ? this.reach(0) * 0.7 : this.rad[i] * S) : this.hitReach(i);
      if (d < r && d < near) {
        near = d;
        best = i;
      }
    }
    return best;
  }

  /** Returns the node under (x, y): the arc node within its zone or hold reach, else the nearest. */
  protected target(x: number, y: number): number {
    const m = this.menuId >= 0 ? this.indexOf.get(this.menuId) : undefined;
    if (m === undefined || this.drawn[m] <= 0 || this.buf.stub[m]) return this.pick(x, y);
    const zone = this.zoneOf(x, y);
    if (zone === 2) return m;
    if (zone === 1) {
      const other = this.pick(x, y, m);
      return other >= 0 ? other : m;
    }
    const i = this.pick(x, y);
    return i < 0 && Math.hypot(this.sx(m) - x, this.sy(m) - y) < this.hitReach(m) * MENU.hold ? m : i;
  }

  /** Returns arcZone of the open arc, with its band narrowed to the shown buttons. */
  protected zoneOf(px: number, py: number): number {
    const a = this.arc;
    const zone = a.on ? arcZone(px, py, a.x, a.y, a.nr, a.ring, BUTTON + MENU.pad, a.mid, a.half) : 0;
    if (zone !== 2) return zone;
    const m = this.menu;
    for (let k = 0; k < DUMMY_ACTIONS.length; k++) if (this.offered[k] && Math.hypot(m.x[k]! - px, m.y[k]! - py) <= BUTTON + MENU.pad) return 2;
    return 1;
  }

  /** Publishes the arc of node i, turning it unless pinned with every button placed. */
  protected publishMenu(i: number, version: number, action: DummyAction | null): void {
    const m = this.menu;
    const id = this.ids[i];
    const s = this.sent;
    m.id = id;
    m.pinned = this.pinned;
    m.aim = action;
    this.still = true;
    this.offered[0] = m.hasCut;
    this.offered[1] = m.hasGrow;
    this.offered[2] = m.hasLabel;
    this.offered[3] = m.hasPrune;
    const x = this.rx(i);
    const y = this.ry(i);
    let unplaced = false;
    for (let k = 0; k < DUMMY_ACTIONS.length; k++) if (this.offered[k] && !this.placedShown[k]) unplaced = true;
    const moved = Math.abs(x - s.x) > 0.5 || Math.abs(y - s.y) > 0.5 || this.vx !== s.l || this.vy !== s.t || this.vw !== s.w || this.vh !== s.h;
    const turn = !this.arc.on || unplaced || id !== s.id || (!this.pinned && (moved || version !== s.v));
    if (turn) this.turnArc(i);
    if (!turn && version === s.v && this.pinned === s.pin && action === s.aim) return;
    s.id = id; s.v = version; s.pin = this.pinned; s.aim = action;
    s.x = x; s.y = y; s.l = this.vx; s.t = this.vy; s.w = this.vw; s.h = this.vh;
    this.onMenu?.();
  }

  protected hideMenu(): void {
    this.pinned = false;
    this.menuAction = null;
    const had = this.menuId >= 0 || this.sent.id >= 0;
    this.menuId = this.menu.id = -1;
    this.menu.aim = null;
    this.menu.pinned = this.arc.on = this.still = false;
    this.tagX = Number.NaN;
    if (had) {
      this.sent.id = -1;
      this.onMenu?.();
    }
  }

  /** Turns the arc of node i to its least covering side, preferring outward. */
  private turnArc(i: number): void {
    let count = 0;
    for (let k = 0; k < DUMMY_ACTIONS.length; k++) if (this.offered[k]) count++;
    const lead = this.offered[0] ? 1 : 0;
    const slots = count + lead;
    const nx = this.rx(i);
    const ny = this.ry(i);
    const p = this.buf.parent[i];
    const out = i === 0 ? Math.PI / 2 : Math.atan2(ny - this.ry(p), nx - this.rx(p));
    this.previews(i, out);
    const ring = Math.max(this.aimRadius(i) + MENU.gap + BUTTON, ((slots - 1) * SLOT) / MENU.span);
    const step = SLOT / ring;
    let best = Infinity;
    let mid = out;
    for (let k = 0; k <= 2 * MENU.turns; k++) {
      const t = k === 0 ? 0 : k % 2 === 1 ? (k + 1) / 2 : -k / 2;
      if (t === -MENU.turns) continue;
      const a = out + t * TURN;
      let cost = Math.abs(t) * MENU.cover.turn;
      for (let j = 0; j < slots && cost < best; j++) {
        const b = a + (j - (slots - 1) / 2) * step;
        cost += this.cover(i, nx + Math.cos(b) * ring, ny + Math.sin(b) * ring);
      }
      if (cost < best) {
        best = cost;
        mid = a;
      }
    }
    const first = mid - ((slots - 1) / 2) * step;
    this.tagX = lead ? nx + Math.cos(first) * ring : Number.NaN;
    this.tagY = ny + Math.sin(first) * ring;
    const m = this.menu;
    for (let k = 0, j = lead; k < DUMMY_ACTIONS.length; k++) {
      this.placedShown[k] = this.offered[k];
      if (!this.offered[k]) continue;
      const b = first + j++ * step;
      m.x[k] = nx + Math.cos(b) * ring;
      m.y[k] = ny + Math.sin(b) * ring;
    }
    const a = this.arc;
    a.x = nx;
    a.y = ny;
    a.nr = this.hitReach(i);
    a.ring = ring;
    a.mid = mid;
    a.half = ((slots - 1) / 2) * step + (BUTTON + MENU.pad) / ring;
    a.on = true;
  }

  /** Writes the segments node i's Add ghost and Label preview cover, for outward angle out. */
  private previews(i: number, out: number): void {
    const S = this.camS.value;
    const dx = i === 0 ? 0 : Math.cos(out);
    const dy = i === 0 ? -1 : Math.sin(out);
    const from = (i === 0 ? VIEW.bodyRadius : knotAt(this.buf, i) ? LOOK.peg : VIEW.headRadius) * S;
    const g = this.seg;
    const x = this.rx(i);
    const y = this.ry(i);
    const to = from + (LOOK.ghost + VIEW.headRadius) * S;
    g[0] = x + dx * from;
    g[1] = y + dy * from;
    g[2] = x + dx * to;
    g[3] = y + dy * to;
    this.sproutSeg(i, 4, this.menu.hasLabel);
  }

  /** Writes into seg at o the segment node k's label sprout covers, or a point when it has none. */
  private sproutSeg(k: number, o: number, on: boolean): void {
    const g = this.seg;
    const x = this.rx(k);
    const y = this.ry(k);
    g[o] = g[o + 2] = x;
    g[o + 1] = g[o + 3] = y;
    if (!on || k === 0) return;
    const p = this.buf.parent[k];
    const len = Math.hypot(x - this.rx(p), y - this.ry(p)) || 1;
    const ux = (x - this.rx(p)) / len;
    const uy = (y - this.ry(p)) / len;
    const r = this.rad[k] * this.camS.value;
    const head = !knotAt(this.buf, k);
    const dx = head ? ux : -uy;
    const dy = head ? uy : ux;
    g[o] = x + dx * r * (head ? SPROUT_FROM : 0);
    g[o + 1] = y + dy * r * (head ? SPROUT_FROM : 0);
    g[o + 2] = x + dx * r * (head ? SPROUT_HEAD : SPROUT_KNOT);
    g[o + 3] = y + dy * r * (head ? SPROUT_HEAD : SPROUT_KNOT);
  }

  /** Returns the cost of a button centred at (x, y) beside node i. */
  private cover(i: number, x: number, y: number): number {
    const C = MENU.cover;
    const r = BUTTON + MENU.gap;
    if (x - BUTTON < this.vx + MENU.edge || x + BUTTON > this.vx + this.vw - MENU.edge || y - BUTTON < this.vy + MENU.edge || y + BUTTON > this.vy + this.vh - MENU.edge) return C.edge;
    const { buf } = this;
    const S = this.camS.value;
    const rod = LOOK.rod * S * 0.5;
    const g = this.seg;
    let cost = 0;
    for (let o = 0; o < 8; o += 4) if (toSegment(x, y, g[o]!, g[o + 1]!, g[o + 2]!, g[o + 3]!) < rod + r) cost += C.rod;
    for (let k = 0; k < buf.count; k++) {
      if (this.drawn[k] <= 0) continue;
      const kx = this.rx(k);
      const ky = this.ry(k);
      if (k !== i && Math.hypot(x - kx, y - ky) < this.reach(k) + r) cost += C.node;
      if (k > 0 && toSegment(x, y, this.rx(buf.parent[k]), this.ry(buf.parent[k]), kx, ky) < rod + r) cost += C.rod;
      if (k !== i && buf.kind[k] > 0) {
        this.sproutSeg(k, 8, true);
        if (toSegment(x, y, g[8]!, g[9]!, g[10]!, g[11]!) < this.rad[k] * S + r) cost += C.rod;
      }
    }
    const cx = this.camX.value;
    const cy = this.camY.value;
    const foot = cy + (LOOK.post + LOOK.postWidth) * S;
    if (toSegment(x, y, cx, cy, cx, foot) < LOOK.postWidth * S * 0.5 + r) cost += C.rod;
    if (y + BUTTON > foot + LOOK.footGap) cost += C.label;
    return cost;
  }
}
