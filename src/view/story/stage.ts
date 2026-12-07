import { Container } from "pixi.js";
import { sound } from "../../audio/sound";
import { VIEW } from "../../config";
import { STORY_LOOK, type StoryLaw } from "../../config/story";
import { dummyTerm, strike } from "../../game/dummy";
import { type Regrowth, evaluate, prepare, strengthHtml } from "../../math/battle";
import { type Hy, maxLabel, ordOf, parse, termOf } from "../../math/cut";
import type { PNode } from "../../math/psi";
import { reducedMotion } from "../anim";
import { HydraView } from "../hydra";
import { smoother } from "../num";
import type { Textures } from "../textures";
import { TreeBuf, buildPsi } from "../tree";
import { Queue } from "./queue";

/** Returns the regrowth of a scene law. */
export function regrowthOf(law: StoryLaw): Regrowth {
  return law === "n" ? { kind: "lin" } : law === "root" ? { kind: "chorus" } : { kind: "const", c: law };
}

/** Draws a run of more identical siblings than this as one copy with a queue behind it. */
export const SPLIT = 3;

function runsOf(kids: readonly Hy[]): PNode[] {
  const out: PNode[] = [];
  for (let i = 0; i < kids.length; ) {
    let j = i + 1;
    while (j < kids.length && kids[j]!.key === kids[i]!.key) j++;
    if (j - i > SPLIT) out.push({ ...toNode(kids[i]!), copies: j - i });
    else for (let k = i; k < j; k++) out.push(toNode(kids[k]!));
    i = j;
  }
  return out;
}

const toNode = (h: Hy): PNode => ({ label: h.label, kids: runsOf(h.kids) });

/** Builds a tree in the story's look: every run kept whole, with room for the full ordinal structure. */
export function buildRuns(buf: TreeBuf, tree: PNode): void {
  buildPsi(buf, tree, undefined, 0, STORY_LOOK.cap, false);
}

/** Returns the head id the standard order cuts: last children down to a head. */
export function standardHead(root: Hy): number {
  let at = root;
  while (at.kids.length > 0) at = at.kids[at.kids.length - 1]!;
  return at === root ? -1 : at.id;
}

const plainNode = (h: Hy): PNode => ({ label: h.label, kids: h.kids.map(plainNode) });

/** Builds a hydra in the main hydra's look, or in the story's queued look. */
export function buildHydra(buf: TreeBuf, root: Hy, queued = false): void {
  if (queued) buildRuns(buf, toNode(root));
  else buildPsi(buf, plainNode(root));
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

/** Interlude hydra in the game's renderer, cut by rule, zoomed about its centre. */
export class HydraScene {
  readonly layer = new Container();
  n = 0;
  law: Regrowth = { kind: "lin" };
  /** Holds the hydra; zoom and fades act on it alone. */
  protected readonly frame = new Container();
  protected readonly view: HydraView;
  protected readonly buf = new TreeBuf();
  protected hydra: Hy | null = null;
  protected zoom = 1;
  protected cx = 0;
  protected cy = 0;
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
  private readonly queue: Queue;
  private queued = false;

  constructor(tex: Textures) {
    this.view = new HydraView(tex);
    this.queue = new Queue(tex.bar, this.view.headShapes);
    this.frame.addChild(this.queue.layer, this.view.world);
    this.layer.addChild(this.frame);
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
  }

  /** Resets the hydra's idle time so it stays awake while the reader is active. */
  wake(): void {
    this.view.wake();
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.view.setViewport(x, y + h * STORY_LOOK.top, w, h * (STORY_LOOK.floor - STORY_LOOK.top));
  }

  /** Shows the hydra of a spec in cut notation. */
  show(spec: string): void {
    this.hydra = parse(spec);
    this.rebuild();
  }

  /** Clears the stage and its zoom. */
  clear(): void {
    this.hydra = null;
    this.zoom = this.from = this.to = this.t = 1;
  }

  /** Eases the zoom to factor over seconds, in log scale about the hydra's centre. */
  zoomTo(factor: number, seconds: number): void {
    if (this.zoom === 1) this.center();
    this.from = this.zoom;
    this.to = factor;
    this.span = reducedMotion() ? 0 : seconds;
    this.t = 0;
  }

  /** Returns the tree index of the head under a screen point, or −1. */
  headAt(x: number, y: number): number {
    if (!this.mapped) return -1;
    const { view, buf } = this;
    const lx = this.cx + (x - this.cx) / this.zoom;
    const ly = this.cy + (y - this.cy) / this.zoom;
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

  /** Cuts the head under a screen point; false when no head is there. */
  cutAt(x: number, y: number): boolean {
    const i = this.headAt(x, y);
    return i >= 0 && this.cut(this.nodes[i]!.id);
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
    const plain = maxLabel(root) === 0;
    const f = { ord: plain ? ordOf(root) : [], term: plain ? null : termOf(root), label: "", n0: this.n, rawN0: this.n, regrowth: this.law, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
    try {
      this.countText = strengthHtml(evaluate({}, prepare({}, f)));
    } catch {
      this.countText = "";
    }
    return this.countText;
  }

  update(dt: number, pointerX: number, pointerY: number): void {
    if (!this.layer.visible) return;
    this.time += dt;
    if (this.t < 1) {
      this.t = this.span > 0 ? Math.min(1, this.t + dt / this.span) : 1;
      this.zoom = this.from * (this.to / this.from) ** smoother(this.t);
    }
    this.frame.pivot.set(this.cx, this.cy);
    this.frame.position.set(this.cx, this.cy);
    this.frame.scale.set(this.zoom);
    this.view.world.visible = this.hydra !== null;
    const lx = this.cx + (pointerX - this.cx) / this.zoom;
    const ly = this.cy + (pointerY - this.cy) / this.zoom;
    this.view.update(dt, this.time, lx, ly);
    if (this.hydra && this.queued) this.queue.draw(this.view, this.buf);
    else this.queue.clear();
  }

  /** Stops any eased zoom and holds the given factor. */
  protected holdZoom(factor: number): void {
    this.zoom = this.from = this.to = factor;
    this.t = 1;
  }

  /** Takes the hydra's visual centre as the zoom centre. */
  protected center(): void {
    this.cx = this.view.screenX(0);
    this.cy = (this.view.screenY(0) + this.view.toScreenY(this.view.top)) / 2;
  }

  /** Switches between the main hydra's look and runs drawn whole with queues behind them. */
  protected setQueued(on: boolean): void {
    this.queued = on;
    this.view.setRunMarks(!on);
  }

  protected rebuild(): void {
    const root = this.hydra!;
    buildHydra(this.buf, root, this.queued);
    this.view.apply(this.buf);
    this.mapped = pairNodes(this.buf, root, this.nodes, this.taken);
  }

  /** Draws a tree without pairing it to a hydra, so no head can be cut. */
  protected draw(tree: PNode): void {
    if (this.queued) buildRuns(this.buf, tree);
    else buildPsi(this.buf, tree);
    this.view.apply(this.buf);
    this.mapped = false;
  }

  private cut(id: number): boolean {
    const root = this.hydra;
    if (!root || id < 0) return false;
    const hit = strike(root, this.n, id, this.law);
    if (!hit) return false;
    const i = this.nodes.findIndex((h) => h.id === id);
    if (i >= 0 && this.mapped) {
      this.view.hit(i);
      const slot = this.view.slotOf(i);
      sound.play("cut", slot >= 0 ? this.cx + (this.view.slotScreenX(slot) - this.cx) * this.zoom : Number.NaN);
    }
    this.hydra = hit.hydra;
    this.n = hit.n;
    this.rebuild();
    return true;
  }
}
