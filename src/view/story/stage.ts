import { Container, Graphics } from "pixi.js";
import { sound } from "../../audio/sound";
import { VIEW } from "../../config";
import { type Aim, STORY_LOOK, type StoryLaw } from "../../config/story";
import { dummyTerm, strike } from "../../game/dummy";
import { type Regrowth, type Strength, evaluate, prepare, strengthHtml } from "../../math/battle";
import { type Hy, chainTo, maxLabel, ordOf, parse, termOf } from "../../math/cut";
import type { PNode } from "../../math/psi";
import type { Box } from "../../ui/contract";
import { reducedMotion } from "../anim";
import { HydraView } from "../hydra";
import { clamp01, smoother } from "../num";
import type { Textures } from "../textures";
import { TreeBuf, buildPsi } from "../tree";
import { Nest } from "./nest";

/** Returns the regrowth of a scene law. */
export function regrowthOf(law: StoryLaw): Regrowth {
  return law === "n" ? { kind: "lin" } : law === "root" ? { kind: "chorus" } : { kind: "const", c: law };
}

/** Returns the head id the standard order cuts: last children down to a head. */
export function standardHead(root: Hy): number {
  let at = root;
  while (at.kids.length > 0) at = at.kids[at.kids.length - 1]!;
  return at === root ? -1 : at.id;
}

const toNode = (h: Hy): PNode => ({ label: h.label, kids: h.kids.map(toNode) });

export function buildHydra(buf: TreeBuf, root: Hy): void {
  buildPsi(buf, toNode(root));
}

/** Pairs each drawn node with the first hydra node of its run; false when the drawing folded the hydra. */
export function pairNodes(buf: TreeBuf, root: Hy, nodes: Hy[], taken: Int16Array): boolean {
  nodes.length = 0;
  taken.fill(0, 0, buf.count);
  nodes.push(root);
  for (let i = 1; i < buf.count; i++) {
    const p = buf.parent[i];
    const at = nodes[p]?.kids[taken[p]];
    if (!at || buf.stub[i] || buf.kind[i] !== at.label) return false;
    taken[p] += buf.times[i];
    nodes.push(at);
  }
  return true;
}

/** Interlude hydra in the game's renderer, cut by rule, zoomed about its centre or out of its deepest tip. */
export class HydraScene {
  readonly layer = new Container();
  n = 0;
  law: Regrowth = { kind: "lin" };
  /** Holds the hydra; zoom and fades act on it alone. */
  private readonly frame = new Container();
  /** Keeps a zoomed hydra off the counter picture and the text. */
  private readonly clip = new Graphics();
  /** Endless nesting that a mark cut past the drawn copies leaves. */
  private readonly nest: Nest;
  protected readonly view: HydraView;
  private readonly buf = new TreeBuf();
  protected hydra: Hy | null = null;
  /** Screen box of the hydra's frame, inside the stage's viewport below any reserved top. */
  protected readonly box: Box = { x: 0, y: 0, w: 0, h: 0 };
  private readonly port: Box = { x: 0, y: 0, w: 0, h: 0 };
  private reserved = 0;
  private zoom = 1;
  /** Zoom centre in the unzoomed frame, and the screen point it sits at when zoomed to the peak. */
  private cx = 0;
  private cy = 0;
  private ax = 0;
  private ay = 0;
  private peak = 1;
  /** Screen point the zoom centre sits at now. */
  private px = 0;
  private py = 0;
  private readonly nodes: Hy[] = [];
  private readonly taken = new Int16Array(VIEW.maxNodes);
  private mapped = false;
  private time = 0;
  private from = 1;
  private to = 1;
  private t = 1;
  private span = 0;
  private countKey = "";
  private countText = "";

  constructor(tex: Textures) {
    this.view = new HydraView(tex);
    this.view.pace = STORY_LOOK.pace;
    this.frame.addChild(this.view.world);
    this.nest = new Nest(tex, this.view.headShapes);
    this.frame.addChild(this.nest.layer);
    this.layer.addChild(this.frame, this.clip);
    this.frame.mask = this.clip;
    this.layer.visible = false;
  }

  get shown(): boolean {
    return this.hydra !== null;
  }

  /** Whether the hydra has a head left to cut. */
  get alive(): boolean {
    return this.hydra !== null && this.hydra.kids.length > 0;
  }

  setTheme(dark: boolean): void {
    this.view.setTheme(dark);
    this.nest.setTheme(dark);
  }

  /** Resets the hydra's idle time so it stays awake while the reader is active. */
  wake(): void {
    this.view.wake();
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    const v = this.port;
    v.x = x;
    v.y = y;
    v.w = w;
    v.h = h;
    this.layout();
  }

  /** Keeps the hydra's frame below a screen y, or frees it with 0. */
  reserve(y: number): void {
    if (y === this.reserved) return;
    this.reserved = y;
    this.layout();
  }

  private layout(): void {
    const { box: b, port: v } = this;
    b.x = v.x;
    b.y = Math.max(v.y + v.h * STORY_LOOK.top, this.reserved);
    b.w = v.w;
    b.h = Math.max(v.h * STORY_LOOK.minFrame, v.y + v.h * STORY_LOOK.floor - b.y);
    this.view.setViewport(b.x, b.y, b.w, b.h);
    const top = this.reserved > 0 ? this.reserved - STORY_LOOK.reserveGap / 2 : v.y;
    this.clip.clear().rect(v.x, top, v.w, v.y + v.h * STORY_LOOK.clipFloor - top).fill(0xffffff);
  }

  /** Shows the hydra of a spec in cut notation. */
  show(spec: string): void {
    this.hydra = parse(spec);
    this.unnest();
    this.rebuild();
  }

  /** Clears the stage and its zoom. */
  clear(): void {
    this.hydra = null;
    this.unnest();
    this.zoom = this.from = this.to = this.t = this.peak = 1;
  }

  private unnest(): void {
    if (!this.nest.active) return;
    this.nest.hide();
    this.view.world.alpha = 1;
  }

  /** Eases the zoom to factor over seconds, in log scale about the hydra's centre. */
  zoomTo(factor: number, seconds: number): void {
    if (this.nest.active) return this.nest.rise(seconds);
    if (this.zoom === 1) this.center();
    this.from = this.zoom;
    this.to = factor;
    this.span = reducedMotion() ? 0 : seconds;
    this.t = 0;
  }

  /** Eases over seconds to a zoom that frames the hydra's deepest heads in the middle; zooming back to 1 brings them home. */
  zoomTip(seconds: number): void {
    if (this.nest.active) return this.nest.dive(seconds);
    const { view, buf, box } = this;
    let deep = 0;
    for (let i = 1; i < buf.count; i++) deep = Math.max(deep, buf.depth[i]!);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 1; i < buf.count; i++) {
      const slot = view.slotOf(i);
      if (buf.depth[i]! < deep - STORY_LOOK.tipDepth || slot < 0) continue;
      const x = view.slotScreenX(slot);
      const y = view.slotScreenY(slot);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    if (minX > maxX) return;
    const fit = STORY_LOOK.tipShare / Math.max((maxX - minX) / box.w, (maxY - minY) / box.h, 1e-3);
    this.cx = (minX + maxX) / 2;
    this.cy = (minY + maxY) / 2;
    this.ax = box.x + box.w / 2;
    this.ay = box.y + box.h / 2;
    this.peak = Math.max(1, fit);
    this.from = this.zoom;
    this.to = this.peak;
    this.span = reducedMotion() ? 0 : seconds;
    this.t = 0;
  }

  /** Returns the tree index of the head under a screen point, or −1. */
  headAt(x: number, y: number): number {
    if (!this.mapped) return -1;
    const { view, buf } = this;
    const lx = this.cx + (x - this.px) / this.zoom;
    const ly = this.cy + (y - this.py) / this.zoom;
    let best = -1;
    let bestD = Infinity;
    for (let i = 1; i < buf.count; i++) {
      const slot = view.slotOf(i);
      if (buf.kids[i] !== 0 || slot < 0) continue;
      const r = Math.max(STORY_LOOK.reachPx / this.zoom, view.slotRadius(slot) * STORY_LOOK.reach);
      const d = Math.hypot(view.slotScreenX(slot) - lx, view.slotScreenY(slot) - ly);
      if (d <= r && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }

  /** Returns the tree index of the head under a screen point that an aim allows, or −1. */
  aimAt(x: number, y: number, aim: Aim): number {
    const i = this.headAt(x, y);
    if (i < 0 || aim === "any") return i;
    const h = this.nodes[i]!;
    if (aim === "mark") return h.label > 0 ? i : -1;
    const branch = this.hydra ? chainTo(this.hydra, h.id)?.[1] : undefined;
    return branch && maxLabel(branch) === 0 ? i : -1;
  }

  /** Cuts the head under a screen point that an aim allows; a plain aim lets the unmarked branches fall. False when no such head is there. */
  cutAt(x: number, y: number, aim: Aim = "any"): boolean {
    const i = this.aimAt(x, y, aim);
    if (i < 0) return false;
    if (aim === "plain") return this.fall();
    return this.cut(this.nodes[i]!.id);
  }

  /** Lets the unmarked branches fall at once; false when the stage cannot. */
  protected fall(): boolean {
    return false;
  }

  /** Cuts the head the standard order picks; false when none is left. */
  cutNext(): boolean {
    return this.hydra !== null && this.cut(standardHead(this.hydra));
  }

  /** Returns the hydra's ordinal as HTML. */
  ordinalHtml(): string {
    return this.hydra ? dummyTerm(this.hydra)[0] : "";
  }

  setCounter(n: number): void {
    this.n = n;
  }

  /** Returns the counter with its relation, such as "= 64". */
  counterHtml(): string {
    return `= ${this.n}`;
  }

  /** Returns the counter the hydra dies at under the scene's law as HTML; empty without heads. */
  countHtml(): string {
    const root = this.hydra;
    if (!root || root.kids.length === 0) return "";
    const key = `${root.key}|${this.n}|${JSON.stringify(this.law)}`;
    if (key === this.countKey) return this.countText;
    this.countKey = key;
    const s = this.deathCount(root);
    this.countText = s ? strengthHtml(s) : "";
    return this.countText;
  }

  /** Returns the counter a hydra dies at from the current counter under the scene's law, or null when it cannot be evaluated. */
  protected deathCount(root: Hy): Strength | null {
    const plain = maxLabel(root) === 0;
    const f = { ord: plain ? ordOf(root) : [], term: plain ? null : termOf(root), label: "", n0: this.n, rawN0: this.n, regrowth: this.law, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
    try {
      return evaluate({}, prepare({}, f));
    } catch {
      return null;
    }
  }

  update(dt: number, pointerX: number, pointerY: number): void {
    if (!this.layer.visible) return;
    this.time += dt;
    if (this.t < 1) {
      this.t = this.span > 0 ? Math.min(1, this.t + dt / this.span) : 1;
      this.zoom = this.from * (this.to / this.from) ** smoother(this.t);
    }
    const k = this.peak > 1 ? clamp01(Math.log(this.zoom) / Math.log(this.peak)) : 0;
    this.px = this.cx + (this.ax - this.cx) * k;
    this.py = this.cy + (this.ay - this.cy) * k;
    this.frame.pivot.set(this.cx, this.cy);
    this.frame.position.set(this.px, this.py);
    this.frame.scale.set(this.zoom);
    this.view.world.visible = this.hydra !== null;
    if (this.nest.active) this.nest.update(dt);
    const lx = this.cx + (pointerX - this.px) / this.zoom;
    const ly = this.cy + (pointerY - this.py) / this.zoom;
    this.view.update(dt, this.time, lx, ly);
  }

  /** Takes the hydra's visual centre as the zoom centre. */
  private center(): void {
    this.cx = this.view.screenX(0);
    this.cy = (this.view.screenY(0) + this.view.toScreenY(this.view.top)) / 2;
    this.peak = 1;
  }

  /** Hands the hydra to the endless nest when a lone one-head mark is cut past the drawn copies; false otherwise. */
  private nests(root: Hy, id: number): boolean {
    if (this.n <= STORY_LOOK.cutCap || root.kids.length !== 1 || !this.mapped) return false;
    const chain = chainTo(root, id);
    const knot = chain?.[1];
    const head = chain?.[2];
    if (!chain || chain.length !== 3 || !knot || !head || head.label !== 1 || knot.label !== 0) return false;
    const fig = this.nest.figure;
    this.view.pose(fig);
    const at = (h: Hy): number => {
      const slot = this.view.slotOf(this.nodes.indexOf(h));
      if (slot < 0) return -1;
      const x = this.view.slotScreenX(slot);
      const y = this.view.slotScreenY(slot);
      for (let i = 1; i < fig.count; i++) if (Math.abs(fig.x[i]! - x) < 0.5 && Math.abs(fig.y[i]! - y) < 0.5) return i;
      return -1;
    };
    if (!this.nest.show(at(knot), at(head), this.box)) return false;
    this.view.world.alpha = 0;
    sound.play("cut", this.px);
    return true;
  }

  protected rebuild(): void {
    const root = this.hydra!;
    buildHydra(this.buf, root);
    this.view.apply(this.buf);
    this.mapped = pairNodes(this.buf, root, this.nodes, this.taken);
  }

  private cut(id: number): boolean {
    const root = this.hydra;
    if (!root || id < 0) return false;
    if (this.nests(root, id)) return true;
    const hit = strike(root, Math.min(this.n, STORY_LOOK.cutCap), id, this.law);
    if (!hit) return false;
    const i = this.nodes.findIndex((h) => h.id === id);
    if (i >= 0 && this.mapped) {
      this.view.hit(i);
      const slot = this.view.slotOf(i);
      sound.play("cut", slot >= 0 ? this.px + (this.view.slotScreenX(slot) - this.cx) * this.zoom : Number.NaN);
    }
    this.hydra = hit.hydra;
    this.n = hit.n;
    this.rebuild();
    return true;
  }
}
