import { Container } from "pixi.js";
import { LOOSE_SHOWN, SOLARIZED } from "../../config";
import type { Run, Side } from "../../game/puzzles";
import { type Hy, PORTAL_IN, PORTAL_OUT } from "../../math/cut";
import { HydraView } from "../hydra";
import type { Textures } from "../textures";
import { TreeBuf } from "../tree";

export const FOLD = -2;
export const FOLD2 = -3;
export const NONE = -1;
const REACH = 1.6;
const MIN_REACH = 18;
const keyOf = (id: number): number => (Math.imul(id + 7, 0x9e3779b1) ^ 0x5bd1e995) | 0;

interface PortalAnchor {
  id: number;
  side: Side;
}

/** The foe hydras of a puzzle: their trees, node ids, portals, viewports, and picking. */
export class PuzzleBoard {
  readonly world = new Container();
  readonly view: HydraView;
  readonly view2: HydraView;
  readonly layer = new Container();
  run: Run | null = null;
  private readonly buf = new TreeBuf();
  private readonly buf2 = new TreeBuf();
  private readonly idAt: number[] = [];
  private readonly idAt2: number[] = [];
  protected readonly indexOf = new Map<number, number>();
  protected readonly indexOf2 = new Map<number, number>();
  protected vx = 0;
  protected vy = 0;
  protected vw = 0;
  protected vh = 0;
  protected portalIn: PortalAnchor | null = null;
  protected portalOut: PortalAnchor | null = null;

  constructor(protected readonly tex: Textures) {
    this.view = new HydraView(tex, true);
    this.view2 = new HydraView(tex, true, SOLARIZED.base00);
    this.world.addChild(this.view.world, this.view2.world);
  }

  protected fitViews(): void {
    const dual = this.run?.pos.hydra2 !== null && this.run?.pos.hydra2 !== undefined;
    this.view2.world.visible = dual;
    if (this.vw <= 0 || this.vh <= 0) return;
    if (dual) {
      const half = this.vw * 0.5;
      this.view.setViewport(this.vx, this.vy, half, this.vh);
      this.view2.setViewport(this.vx + half, this.vy, half, this.vh);
    } else {
      this.view.setViewport(this.vx, this.vy, this.vw, this.vh);
    }
  }

  protected viewOf(side: Side): HydraView {
    return side === 0 ? this.view : this.view2;
  }

  protected bufOf(side: Side): TreeBuf {
    return side === 0 ? this.buf : this.buf2;
  }

  protected mapOf(side: Side): Map<number, number> {
    return side === 0 ? this.indexOf : this.indexOf2;
  }

  protected portalScreen(anchor: PortalAnchor | null): { x: number; y: number; r: number } | null {
    if (!anchor) return null;
    const idx = this.mapOf(anchor.side).get(anchor.id);
    if (idx === undefined) return null;
    const v = this.viewOf(anchor.side);
    const b = this.bufOf(anchor.side);
    return { x: v.screenX(idx), y: v.screenY(idx), r: Math.max(8, b.radius[idx]! * v.scale) };
  }

  protected drawAll(tree1: Hy, loose1: readonly number[], tree2: Hy | null, loose2: readonly number[]): void {
    this.portalIn = null;
    this.portalOut = null;
    this.drawSide(0, tree1, loose1);
    if (tree2) this.drawSide(1, tree2, loose2);
    else {
      this.buf2.reset();
      this.idAt2.length = 0;
      this.indexOf2.clear();
    }
  }

  /** Builds one drawn tree: necks, portal root heads, then loose heads or one folded head. */
  private drawSide(side: Side, tree: Hy, loose: readonly number[]): void {
    const buf = this.bufOf(side);
    const idAt = side === 0 ? this.idAt : this.idAt2;
    const indexOf = this.mapOf(side);
    const foldId = side === 0 ? FOLD : FOLD2;
    buf.reset();
    idAt.length = 0;
    indexOf.clear();
    idAt[0] = tree.id;
    indexOf.set(tree.id, 0);
    if (tree.portal === PORTAL_IN) this.portalIn = { id: tree.id, side };
    else if (tree.portal === PORTAL_OUT) this.portalOut = { id: tree.id, side };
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
        if (parent === 0 && k.kids.length === 0 && k.portal === 0) continue;
        const i = add(parent, k.label, k.id);
        if (k.portal === PORTAL_IN) this.portalIn = { id: k.id, side };
        else if (k.portal === PORTAL_OUT) this.portalOut = { id: k.id, side };
        if (i >= 0) walk(k, i);
      }
    };
    walk(tree, 0);
    let bare = loose.length;
    for (const k of tree.kids) if (k.kids.length === 0 && k.portal === 0) bare++;
    if (bare > LOOSE_SHOWN) add(0, 0, foldId, bare);
    else {
      for (const id of loose) add(0, 0, id);
      for (const k of tree.kids) if (k.kids.length === 0 && k.portal === 0) add(0, 0, k.id);
    }
    buf.rekey(true);
    for (let i = 1; i < buf.count; i++) buf.key[i] = keyOf(idAt[i]!);
    buf.layout();
    this.viewOf(side).apply(buf, false);
  }

  /** Returns the target node nearest a screen point across active hydras. */
  protected pick(x: number, y: number): { id: number; side: Side } {
    const run = this.run;
    const draining = run?.weapon === "drain";
    let best = NONE;
    let bestSide: Side = 0;
    let near = Infinity;
    const scan = (side: Side): void => {
      const buf = this.bufOf(side);
      const view = this.viewOf(side);
      const idAt = side === 0 ? this.idAt : this.idAt2;
      for (let i = 1; i < buf.count; i++) {
        if (draining ? buf.kind[i] === 0 : buf.kids[i] !== 0) continue;
        const d = Math.hypot(view.screenX(i) - x, view.screenY(i) - y);
        const reach = Math.max(MIN_REACH, buf.radius[i]! * view.scale * (draining ? REACH * 1.35 : REACH));
        if (d < reach && d < near) {
          near = d;
          best = idAt[i]!;
          bestSide = side;
        }
      }
    };
    scan(0);
    if (run?.pos.hydra2) scan(1);
    return { id: best, side: bestSide };
  }
}
