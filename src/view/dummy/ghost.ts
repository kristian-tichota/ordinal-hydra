import { DUMMY_FOLD as F, DUMMY_LOOK as LOOK, DUMMY_MOTION as M, VIEW } from "../../config";
import { type DummyAction, type DummyMenu, type Hit, dummyTerm } from "../../game/dummy";
import type { Hy } from "../../math/cut";
import { approach, clamp } from "../num";
import { DummyDraw } from "./draw";
import { Laid } from "./fold";
import { copyRoots, knotAt, sway } from "./layout";
import { rod } from "./skin";

const MAX = VIEW.maxNodes;
const GONE = 0.02;
const MIN_REACH = 18;
const REACH = 1.6;
const CORE_REACH = 14;
const MENU_PAD = 8;
export const FOOT_GAP = 10;

const NO_TERM: readonly [string, string] = ["", ""];

/** Returns 2 in the menu rect, 1 in its funnel, or 0 outside. */
export function inMenuZone(px: number, py: number, nx: number, ny: number, nr: number, l: number, t: number, r: number, b: number, pad = MENU_PAD): number {
  const ml = l - pad;
  const mr = r + pad;
  if (px >= ml && px <= mr && py >= t - pad && py <= b + pad) return 2;
  const side = t >= ny ? 1 : b <= ny ? -1 : 0;
  if (side === 0) return 0;
  const y0 = ny + side * nr * 0.35;
  const edge = side > 0 ? t : b;
  if ((py - y0) * side < 0 || (edge - py) * side < 0) return 0;
  const u = clamp(((py - y0) * side) / Math.max(1, (edge - y0) * side), 0, 1);
  return px >= nx - nr + (ml - (nx - nr)) * u && px <= nx + nr + (mr - (nx + nr)) * u ? 1 : 0;
}

/** Hover picking, node menu geometry, and preview ghosts for the dummy. */
export class DummyGhost extends DummyDraw {
  readonly menu: DummyMenu = {
    id: -1, x: 0, y: 0, r: 0, left: 0, top: 0, room: 0, height: 0, foot: 0,
    isBody: false, pinned: false, hasCut: false, hasGrow: false, hasLabel: false, hasPrune: false,
    canCut: false, canGrow: false, canLabel: false, aim: null,
  };
  protected menuId = -1;
  protected menuAction: DummyAction | null = null;
  protected pinned = false;
  protected ghostLevel = 0;
  protected nextTerm = NO_TERM;
  private readonly menuRect = { l: 0, t: 0, r: 0, b: 0, on: false };
  private onMenu: (() => void) | null = null;
  private readonly sent = { id: -1, v: -1, pin: false, aim: null as DummyAction | null, x: 0, y: 0, r: 0, l: 0, t: 0, w: 0, h: 0 };
  private readonly ghostLaid = new Laid();
  private readonly ghost = this.ghostLaid.buf;
  private readonly ghostNew = new Uint8Array(MAX);
  private readonly ghostJoin = new Uint16Array(MAX);
  private readonly hangAt = new Int16Array(MAX);
  private readonly ghostAnchor = new Int32Array(MAX);
  private qx = 0;
  private qy = 0;
  private readonly ghostX = new Float32Array(MAX);
  private readonly ghostY = new Float32Array(MAX);
  private readonly ghostTurn = new Float32Array(MAX);
  private ghostCopies = false;
  private shownResult: Hy | null = null;
  private want: Hy | null = null;
  private wantHit: Hit | null = null;
  private wantFocus = -1;
  private dwell = 0;

  setMenuListener(fn: (() => void) | null): void {
    this.onMenu = fn;
    fn?.();
  }

  setMenuRect(l: number, t: number, r: number, b: number, on: boolean): void {
    this.menuRect.l = l;
    this.menuRect.t = t;
    this.menuRect.r = r;
    this.menuRect.b = b;
    this.menuRect.on = on;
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

  protected zoneOf(px: number, py: number, m: number): number {
    if (!this.menuRect.on) return 0;
    const r = this.menuRect;
    return inMenuZone(px, py, this.rx(m), this.ry(m), this.hitReach(m), r.l, r.t, r.r, r.b);
  }

  protected publishMenu(i: number, version: number, action: DummyAction | null): void {
    const m = this.menu;
    const id = this.ids[i];
    m.id = id;
    m.pinned = this.pinned;
    m.aim = action;
    m.x = this.rx(i);
    m.y = this.ry(i);
    m.r = this.aimRadius(i);
    m.left = this.vx;
    m.top = this.vy;
    m.room = this.vw;
    m.height = this.vh;
    m.foot = this.camY.value + (LOOK.post + LOOK.postWidth) * this.camS.value + FOOT_GAP;
    const s = this.sent;
    const moved = id !== s.id || version !== s.v || this.pinned !== s.pin || action !== s.aim || Math.abs(m.x - s.x) > 0.5 || Math.abs(m.y - s.y) > 0.5 || Math.abs(m.r - s.r) > 0.5 || m.left !== s.l || m.top !== s.t || m.room !== s.w || m.height !== s.h;
    if (!moved) return;
    s.id = id; s.v = version; s.pin = this.pinned; s.aim = action;
    s.x = m.x; s.y = m.y; s.r = m.r; s.l = m.left; s.t = m.top; s.w = m.room; s.h = m.height;
    this.onMenu?.();
  }

  protected hideMenu(): void {
    this.pinned = false;
    this.menuAction = null;
    const had = this.menuId >= 0 || this.sent.id >= 0;
    this.menuId = this.menu.id = -1;
    this.menu.aim = null;
    this.menu.pinned = this.menuRect.on = false;
    if (had) {
      this.sent.id = -1;
      this.onMenu?.();
    }
  }

  protected markBranch(i: number, shade: number): void {
    const { buf } = this;
    this.mark[i] = shade;
    for (let k = i + 1; k < buf.count && buf.depth[k] > buf.depth[i]; k++) this.mark[k] = shade;
  }

  protected preview(result: Hy | null, hit: Hit | null, focus = -1): void {
    if (result === this.want) return;
    this.want = result;
    this.wantHit = hit;
    this.wantFocus = focus;
    this.dwell = 0;
  }

  /** Fades the shown preview out before another takes its place after a short rest, then fades it in. */
  protected stepGhost(dt: number): void {
    this.dwell += dt;
    const want = this.want;
    if (want !== null && want === this.shownResult) {
      this.ghostLevel = approach(this.ghostLevel, 1, M.ghostIn, dt);
      return;
    }
    this.ghostLevel = approach(this.ghostLevel, 0, M.ghostOut, dt);
    if (this.ghostLevel > GONE) return;
    this.ghostLevel = 0;
    this.shownResult = null;
    if (!want || this.dwell < M.ghostDwell) return;
    this.shownResult = want;
    this.nextTerm = dummyTerm(want);
    const cut = this.wantHit?.cut;
    this.ghostCopies = cut !== null && cut !== undefined && cut.fresh.size > 0;
    if (!this.ghostCopies) return;
    const g = this.ghostLaid;
    this.fold.lay(g, want, this.wantFocus);
    for (let i = 0; i < this.ghost.count; i++) {
      this.ghostNew[i] = cut!.fresh.has(g.ids[i]) ? 1 : 0;
      this.ghostJoin[i] = 0;
      if (!this.ghostNew[i]) continue;
      const p = this.ghost.parent[i];
      this.hangAt[i] = this.ghostNew[p] ? this.hangAt[p] : p;
      this.ghostAnchor[i] = g.ids[this.hangAt[i]];
    }
    for (const id of copyRoots(want, cut!.fresh, [])) {
      const at = g.repOf.get(id);
      if (at !== undefined && !g.indexOf.has(id) && !this.ghostNew[at] && g.run[at] > 1 && g.ids[at] !== id) this.ghostJoin[at]++;
    }
  }

  protected override overlay(): void {
    const a = this.ghostLevel;
    if (a <= GONE || !this.shownResult || !this.ghostCopies) return;
    const g = this.ghost;
    sway(g.count, g.parent, g.depth, g.x, g.y, this.ghostX, this.ghostY, this.ghostTurn, this.wave);
    const S = this.camS.value;
    const alpha = a * LOOK.ghostCopy;
    for (let i = 1; i < g.count; i++) {
      if (this.ghostJoin[i] > 0) this.ghostShadows(i, alpha);
      if (!this.ghostNew[i] || !this.hang(i)) continue;
      rod(this.pen, this.qx, this.qy, this.ox, this.oy, LOOK.rod * S * this.ghostLaid.rings.scale[i], S, this.copy, this.copy, alpha);
    }
    for (let i = 1; i < g.count; i++) {
      if (!this.ghostNew[i] || !this.hang(i)) continue;
      const x = this.ox;
      const y = this.oy;
      const dir = this.bearing(this.qx, this.qy, x, y, g.angle[i]);
      if (!knotAt(g, i)) this.head(x, y, dir, g.radius[i] * S * LOOK.head, this.copy, alpha, -1);
      else this.peg(x, y, S * this.ghostLaid.rings.scale[i], this.copy, alpha);
      if (g.kind[i] > 0) this.sprout(x, y, dir, g.radius[i] * S, !knotAt(g, i), g.kind[i], this.copy, alpha, -1);
    }
  }

  /** Writes into ox, oy the screen point of preview copy node i and into qx, qy that of its parent, hung from the live node that stands for the copy's anchor; false while that node is not drawn. */
  private hang(i: number): boolean {
    const live = this.repOf.get(this.ghostAnchor[i]);
    if (live === undefined || this.drawn[live] <= 0) return false;
    const g = this.ghost;
    const a = this.hangAt[i];
    const p = g.parent[i];
    const S = this.camS.value;
    const bx = this.sx(live);
    const by = this.sy(live);
    this.ox = bx + (this.ghostX[i] - this.ghostX[a]) * S;
    this.oy = by + (this.ghostY[i] - this.ghostY[a]) * S;
    this.qx = bx + (this.ghostX[p] - this.ghostX[a]) * S;
    this.qy = by + (this.ghostY[p] - this.ghostY[a]) * S;
    return true;
  }

  /** Draws, beside the live front copy, the shadow slots that the copies joining the stack at ghost node i fill. */
  private ghostShadows(i: number, alpha: number): void {
    const at = this.indexOf.get(this.ghostLaid.ids[i]);
    if (at === undefined || at === 0 || this.drawn[at] <= 0) return;
    const { buf } = this;
    const p = buf.parent[at];
    const top = Math.min(F.shadows, this.ghostLaid.run[i] - 1);
    const S = this.camS.value;
    const s = S * this.sc[at];
    for (let k = Math.max(1, Math.min(top, this.countAt(at))); k <= top; k++) {
      this.orbit(this.sx(p), this.sy(p), this.sx(at), this.sy(at), k * F.step * s);
      this.shadow(this.sx(p), this.sy(p), this.ox, this.oy, knotAt(buf, at), this.rad[at] * S * LOOK.head, s, this.copy, alpha);
    }
  }
}
