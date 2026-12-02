import { DUMMY_FOLD as F, DUMMY_LOOK as LOOK, DUMMY_MENU as MENU, VIEW } from "../../config";
import { DUMMY_ACTIONS, type DummyAction, type DummyMenu, LABEL_MAX as PREVIEW_HEADS } from "../../game/dummy";
import { clamp01, wrap } from "../num";
import { BADGE_HALF, SPROUT_HEAD, sproutAt } from "./draw";
import { Laid } from "./fold";
import { DummyGhost } from "./ghost";
import { knotAt } from "./layout";

const TURN = Math.PI / 8;
const BUTTON = MENU.size / 2;
const SLOT = MENU.size + MENU.space;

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

/** Returns the earliest index of costs[0..n) that no later entry undercuts by more than tie. */
export function pickTurn(costs: Float64Array, n: number, tie: number): number {
  let best = 0;
  for (let k = 1; k < n; k++) if (costs[k]! < costs[best]! - tie) best = k;
  return best;
}

/** Returns the k-th turn step tried: 0, then side, −side, 2·side, −2·side, and so on. */
export function turnAt(k: number, side: number): number {
  return (k === 0 ? 0 : k % 2 === 1 ? (k + 1) / 2 : -k / 2) * side;
}

/** Returns the distance from (x, y) to the segment from (x0, y0) to (x1, y1). */
function toSegment(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? clamp01(((x - x0) * dx + (y - y0) * dy) / len) : 0;
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}

/** Returns the share of a cost that a button at distance d inside reach r pays, from 1 at the centre to 0.5 at the rim. */
function over(d: number, r: number): number {
  return d < r ? 1 - (0.5 * d) / r : 0;
}

/** Hover picking and the action arc geometry for the dummy. */
export class DummyHover extends DummyGhost {
  readonly menu: DummyMenu = {
    id: -1, pinned: false, aim: null, x: DUMMY_ACTIONS.map(() => 0), y: DUMMY_ACTIONS.map(() => 0),
    hasCut: false, hasGrow: false, hasLabel: false, hasPrune: false, canGrow: false, canLabel: false, nextLabel: 0,
  };
  protected menuId = -1;
  protected menuAction: DummyAction | null = null;
  protected pinned = false;
  /** Whether the arc keeps a slot for the cut tag. */
  protected tagged = false;
  /** Pointer point where the arc opened. */
  protected openX = Number.NaN;
  protected openY = Number.NaN;
  /** Open arc: centre, node reach, ring, middle angle, half span, and the node's drawn point when it opened. */
  private readonly arc = { x: 0, y: 0, nr: 0, ring: 0, mid: 0, half: 0, ox: 0, oy: 0, on: false };
  private readonly offered = DUMMY_ACTIONS.map(() => false);
  private readonly placedShown = DUMMY_ACTIONS.map(() => false);
  private onMenu: (() => void) | null = null;
  private readonly seg = new Float64Array(4);
  private readonly dots = new Float64Array(3 * PREVIEW_HEADS);
  private dotCount = 0;
  private readonly sprouted = new Float64Array(5);
  private readonly costs = new Float64Array(2 * MENU.turns + 1);
  private readonly copyLaid = new Laid();
  private readonly hangOf = new Int16Array(VIEW.maxNodes);
  private readonly copySeg = new Float64Array(5 * VIEW.maxNodes);
  private copyCount = 0;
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
    return Math.max(MENU.reach.min, i === 0 ? this.reach(0) : this.rad[i] * this.camS.value * MENU.reach.factor);
  }

  protected pick(x: number, y: number, skip = -1): number {
    const { buf } = this;
    const S = this.camS.value;
    let best = -1;
    let near = Infinity;
    for (let i = 0; i < buf.count; i++) {
      if (i === skip || this.drawn[i] <= 0) continue;
      const d = Math.hypot(this.sx(i) - x, this.sy(i) - y);
      const r = skip >= 0 ? Math.min(MENU.reach.core, i === 0 ? this.reach(0) * 0.7 : this.rad[i] * S) : this.hitReach(i);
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
    return i < 0 && this.holds(x, y, m) ? m : i;
  }

  /** Returns whether (x, y) lies within hold reach of arc node m, where it is or was drawn at opening. */
  protected holds(x: number, y: number, m: number): boolean {
    const r = this.hitReach(m) * MENU.hold;
    const a = this.arc;
    return Math.hypot(this.sx(m) - x, this.sy(m) - y) < r || (a.on && Math.hypot(a.ox - x, a.oy - y) < r);
  }

  /** Returns whether a click at (x, y) acts on arc node m. */
  protected onArcNode(x: number, y: number, m: number): boolean {
    if (x === this.openX && y === this.openY) return true;
    const a = this.arc;
    const r = this.hitReach(m);
    const near = Math.hypot(this.sx(m) - x, this.sy(m) - y) < r || (a.on && !this.pinned && (Math.hypot(a.x - x, a.y - y) < r || Math.hypot(a.ox - x, a.oy - y) < r));
    return near && !this.inBand(x, y);
  }

  /** Marks the arc stale, so the next publish turns it anew and no old centre acts meanwhile. */
  protected dropArc(): void {
    this.arc.on = false;
  }

  /** Forgets where the arc opened, so only the node's drawn point acts and holds. */
  protected forgetOpening(): void {
    this.openX = this.openY = this.arc.ox = this.arc.oy = Number.NaN;
  }

  /** Returns whether (x, y) lies in the open arc's sector from the inner edge of its button band outward. */
  protected inBand(x: number, y: number): boolean {
    const a = this.arc;
    if (!a.on) return false;
    const dx = x - a.x;
    const dy = y - a.y;
    return Math.hypot(dx, dy) >= a.ring - BUTTON - MENU.pad && Math.abs(wrap(Math.atan2(dy, dx) - a.mid)) <= a.half;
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
    this.offered[0] = m.hasGrow;
    this.offered[1] = m.hasLabel;
    this.offered[2] = m.hasPrune;
    const x = this.rx(i);
    const y = this.ry(i);
    let unplaced = false;
    for (let k = 0; k < DUMMY_ACTIONS.length; k++) if (this.offered[k] && !this.placedShown[k]) unplaced = true;
    const moved = Math.abs(x - s.x) > 0.5 || Math.abs(y - s.y) > 0.5 || this.vx !== s.l || this.vy !== s.t || this.vw !== s.w || this.vh !== s.h;
    const a = this.arc;
    const turn = !a.on || unplaced || id !== s.id || (!this.pinned && (moved || version !== s.v || s.pin));
    if (id !== s.id) {
      a.ox = this.sx(i);
      a.oy = this.sy(i);
    }
    if (turn) this.turnArc(i, a.on && !unplaced && id === s.id && version === s.v && !s.pin);
    else if (version === s.v && this.pinned === s.pin && action === s.aim) return;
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
    this.tagX = this.openX = this.openY = Number.NaN;
    if (had) {
      this.sent.id = -1;
      this.onMenu?.();
    }
  }

  /** Draws a faint line from a pinned arc to its node once the node moves away. */
  protected override overlay(): void {
    super.overlay();
    const m = this.menuId >= 0 ? this.indexOf.get(this.menuId) : undefined;
    const a = this.arc;
    if (!a.on || m === undefined || this.drawn[m] <= 0) return;
    const x = this.sx(m);
    const y = this.sy(m);
    if (Math.hypot(x - a.x, y - a.y) <= this.hitReach(m)) return;
    const inner = a.ring - BUTTON;
    const bx = a.x + Math.cos(a.mid) * inner;
    const by = a.y + Math.sin(a.mid) * inner;
    const d = Math.hypot(x - bx, y - by);
    const span = d - this.aimRadius(m);
    if (span < BUTTON) return;
    const k = span / d;
    this.pen.bar(bx, by, bx + (x - bx) * k, by + (y - by) * k, MENU.tether, this.act, this.tetherAlpha);
  }

  /** Turns the arc of node i to its least covering side; keep holds the current turn unless clearly beaten. */
  private turnArc(i: number, keep: boolean): void {
    let count = 0;
    for (let k = 0; k < DUMMY_ACTIONS.length; k++) if (this.offered[k]) count++;
    const lead = this.tagged ? 1 : 0;
    const slots = count + lead;
    const nx = this.rx(i);
    const ny = this.ry(i);
    const p = this.buf.parent[i];
    const out = i === 0 ? Math.PI / 2 : Math.atan2(ny - this.ry(p), nx - this.rx(p));
    this.previews(i, out);
    this.layCopies();
    const rest = Math.max(this.aimRadius(i) + MENU.gap + BUTTON, this.hitReach(i) + BUTTON + MENU.pad, ((slots - 1) * SLOT) / MENU.span);
    let ring = rest;
    let step = SLOT / ring;
    const cx = this.camX.value;
    const cy = this.camY.value;
    const side = Math.hypot(nx - Math.sin(out) - cx, ny + Math.cos(out) - cy) > Math.hypot(nx + Math.sin(out) - cx, ny - Math.cos(out) - cy) ? 1 : -1;
    const n = 2 * MENU.turns;
    for (let k = 0; k < n; k++) this.costs[k] = this.arcCost(i, out + turnAt(k, side) * TURN, Math.abs(turnAt(k, side)), slots, ring, step);
    const pick = pickTurn(this.costs, n, MENU.tie);
    let mid = out + turnAt(pick, side) * TURN;
    const held = Math.round(wrap(this.arc.mid - out) / TURN);
    if (keep && this.arcCost(i, out + held * TURN, Math.abs(held), slots, ring, step) <= this.costs[pick]! + MENU.keep) mid = out + held * TURN;
    ring = rest + Math.hypot(this.sx(i) - nx, this.sy(i) - ny);
    step = SLOT / ring;
    const first = mid - ((slots - 1) / 2) * step;
    this.tagX = lead ? nx + Math.cos(first) * ring : Number.NaN;
    this.tagY = ny + Math.sin(first) * ring;
    this.tagUX = Math.sin(first);
    this.tagUY = -Math.cos(first);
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

  /** Returns the cost of node i's arc centred at angle mid, steps turns from outward. */
  private arcCost(i: number, mid: number, steps: number, slots: number, ring: number, step: number): number {
    const nx = this.rx(i);
    const ny = this.ry(i);
    let cost = steps * MENU.cover.turn;
    for (let j = 0; j < slots; j++) {
      const b = mid + (j - (slots - 1) / 2) * step;
      cost += this.cover(i, nx + Math.cos(b) * ring, ny + Math.sin(b) * ring);
    }
    return cost;
  }

  /** Writes the screen rods and head radii of the regrown copies the previewed cut adds. */
  private layCopies(): void {
    this.copyCount = 0;
    const cut = this.wantHit?.cut;
    if (!this.want || !cut || cut.fresh.size === 0) return;
    const g = this.copyLaid;
    this.fold.lay(g, this.want, this.wantFocus);
    const b = g.buf;
    const S = this.camS.value;
    const hang = this.hangOf;
    const seg = this.copySeg;
    for (let i = 0; i < b.count; i++) {
      if (!cut.fresh.has(g.ids[i])) {
        hang[i] = i;
        continue;
      }
      const p = b.parent[i];
      const a = (hang[i] = hang[p]);
      const live = this.repOf.get(g.ids[a]);
      if (live === undefined || this.drawn[live] <= 0) continue;
      const ax = this.rx(live);
      const ay = this.ry(live);
      const o = 5 * this.copyCount++;
      seg[o] = ax + (b.x[p] - b.x[a]) * S;
      seg[o + 1] = ay + (b.y[p] - b.y[a]) * S;
      seg[o + 2] = ax + (b.x[i] - b.x[a]) * S;
      seg[o + 3] = ay + (b.y[i] - b.y[a]) * S;
      seg[o + 4] = b.radius[i] * S;
    }
  }

  /** Writes the Add ghost segment and Label preview heads of node i, for outward angle out. */
  private previews(i: number, out: number): void {
    const S = this.camS.value;
    const dx = i === 0 ? 0 : Math.cos(out);
    const dy = i === 0 ? -1 : Math.sin(out);
    const from = (i === 0 ? VIEW.bodyRadius : knotAt(this.buf, i) ? LOOK.peg : VIEW.headRadius) * S;
    const g = this.seg;
    const x = this.rx(i);
    const y = this.ry(i);
    const to = from + (LOOK.ghost + VIEW.headRadius) * S;
    const m = this.menu;
    g[0] = x + dx * from;
    g[1] = y + dy * from;
    g[2] = x + dx * to;
    g[3] = y + dy * to;
    if (!m.canGrow) g.fill(Number.NaN);
    const heads = !m.canLabel ? 0 : Math.min(PREVIEW_HEADS, m.nextLabel > 0 ? m.nextLabel : this.buf.kind[i]);
    const d = this.dots;
    const at = this.sprouted;
    const r = this.rad[i] * S;
    for (let j = 0; j < heads; j++) {
      const unit = sproutAt(x, y, Math.atan2(dx, -dy), r, !knotAt(this.buf, i), heads, j, at);
      d[3 * j] = at[2]!;
      d[3 * j + 1] = at[3]!;
      d[3 * j + 2] = SPROUT_HEAD * unit;
    }
    this.dotCount = heads;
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
    const d = this.dots;
    const at = this.sprouted;
    let cost = C.rod * over(toSegment(x, y, g[0]!, g[1]!, g[2]!, g[3]!), rod + r);
    for (let j = 0; j < this.dotCount; j++) cost += C.rod * over(Math.hypot(x - d[3 * j]!, y - d[3 * j + 1]!), d[3 * j + 2]! + r);
    const cs = this.copySeg;
    for (let j = 0; j < 5 * this.copyCount; j += 5) {
      cost += C.rod * over(toSegment(x, y, cs[j]!, cs[j + 1]!, cs[j + 2]!, cs[j + 3]!), rod + r);
      cost += C.rod * over(Math.hypot(x - cs[j + 2]!, y - cs[j + 3]!), cs[j + 4]! + r);
    }
    for (let k = 0; k < buf.count; k++) {
      if (this.drawn[k] <= 0) continue;
      const kx = this.rx(k);
      const ky = this.ry(k);
      if (k !== i) cost += C.node * over(Math.hypot(x - kx, y - ky), this.reach(k) + r);
      if (k > 0) cost += C.rod * over(toSegment(x, y, this.rx(buf.parent[k]), this.ry(buf.parent[k]), kx, ky), rod + r);
      if (k === 0) continue;
      if (this.countAt(k) > F.shadows) {
        const off = this.badgeOff(k);
        cost += C.node * over(Math.hypot(x - kx - off - BADGE_HALF, y - ky + off), BADGE_HALF + r);
      }
      if (k === i || buf.kind[k] === 0) continue;
      const knot = knotAt(buf, k);
      const p = buf.parent[k];
      const dir = Math.atan2(kx - this.rx(p), this.ry(p) - ky);
      for (let j = 0; j < buf.kind[k]; j++) {
        const unit = sproutAt(kx, ky, dir, this.rad[k] * S, !knot, buf.kind[k], j, at);
        cost += C.rod * over(Math.hypot(x - at[2]!, y - at[3]!), SPROUT_HEAD * unit + r);
      }
    }
    const cx = this.camX.value;
    const cy = this.camY.value;
    const foot = cy + (LOOK.post + LOOK.postWidth) * S;
    cost += C.rod * over(toSegment(x, y, cx, cy, cx, foot), LOOK.postWidth * S * 0.5 + r);
    if (y + BUTTON > foot + LOOK.footGap) cost += C.label;
    return cost;
  }
}
