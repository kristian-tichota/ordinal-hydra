import { BitmapText, Container, Graphics, NineSliceSprite } from "pixi.js";
import { sound } from "../../audio/sound";
import { ROLE, SOLARIZED, VIEW } from "../../config";
import { type Aim, type HighlightStage, STORY_LOOK } from "../../config/story";
import { copiesOf, dummyTerm } from "../../game/dummy";
import { deathCount, nestsAt, readerHead, standardHead, storyStrike } from "../../game/story";
import { type Regrowth, type Strength, strengthHtml } from "../../math/battle";
import { type Hy, MARK, chainTo, parse } from "../../math/cut";
import type { PNode } from "../../math/psi";
import type { Box } from "../../ui/contract";
import { WholeFade, reducedMotion } from "../anim";
import { SPROUT } from "../heads";
import { HydraView } from "../hydra";
import { BENDS, Figure } from "../muster/figure";
import { approach, clamp01, mix, smooth, smoother } from "../num";
import { PILL_RADIUS, type Textures, inHead } from "../textures";
import { TreeBuf, buildPsi } from "../tree";
import { Nest } from "./nest";

const TAG_SCALE = 0.68;
const TAG_PAD = 8;
/** Ring radius around a head, in head radii. */
const HEAD_RING = 1.48;
/** Points per arc of the outline around a head and its index. */
const HULL_STEPS = 24;
/** Seconds over which a highlight fades after its cut. */
const GLOW_S = 0.35;
/** Seconds after a new hydra appears before its highlight fades in, and seconds of the fade. */
const HIGHLIGHT_DELAY_S = 0.35;
const HIGHLIGHT_FADE_S = 0.45;
/** Ring radius around a passed knot with an index, in knot radii. */
const WALK_HAT = 3.2;
/** Walk path capacity in points and passed knots, pixels over which a passed ring fades in, and seconds of the dot's fade at the knot. */
const WALK_POINTS = 1024;
const WALK_KNOTS = 64;
const WALK_EASE_PX = 24;
const WALK_MERGE_S = 0.3;
/** Seconds of the gold spot's fade, and its glide and shrink rates per second. */
const SPOT_FADE_S = 0.35;
const SPOT_GLIDE = 14;
const SPOT_SHRINK = 2;
/** Copied indexed nodes whose index the copy highlight can enclose. */
const HAT_HULLS = 24;
/** Bisection steps that find where the walk leaves the drawn head. */
const WALK_BISECT = 24;
const keyOf = (id: number): number => (Math.imul(id + 7, 0x9e3779b1) ^ 0x5bd1e995) | 0;

const toNode = (h: Hy): PNode => ({ label: h.label, kids: h.kids.map(toNode) });

export function buildHydra(buf: TreeBuf, root: Hy): void {
  buildPsi(buf, toNode(root));
}

/** Adds to g the outline around a circle and a smaller one, writing its points into pts; a lone circle when r2 is 0 or inside. */
function hull(g: Graphics, pts: number[], x1: number, y1: number, r1: number, x2: number, y2: number, r2: number): Graphics {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);
  if (r2 <= 0 || d + r2 <= r1) return g.circle(x1, y1, r1);
  const phi = Math.atan2(dy, dx);
  const a = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / d)));
  const back = HULL_STEPS + 1;
  for (let k = 0; k <= HULL_STEPS; k++) {
    const front = phi - a + (2 * a * k) / HULL_STEPS;
    pts[2 * k] = x2 + r2 * Math.cos(front);
    pts[2 * k + 1] = y2 + r2 * Math.sin(front);
    const rear = phi + a + ((2 * Math.PI - 2 * a) * k) / HULL_STEPS;
    pts[2 * (back + k)] = x1 + r1 * Math.cos(rear);
    pts[2 * (back + k) + 1] = y1 + r1 * Math.sin(rear);
  }
  return g.poly(pts);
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
  /** Fades the whole stage as one picture when an interlude ends. */
  readonly fade = new WholeFade(this.layer);
  n = 0;
  law: Regrowth = { kind: "lin" };
  /** Holds the hydra; zoom and fades act on it alone. */
  private readonly frame = new Container();
  /** Keeps a zoomed hydra off the counter picture and the text. */
  private readonly clip = new Graphics();
  private readonly under = new Graphics();
  private readonly over = new Container();
  private readonly overGfx = new Graphics();
  private readonly tag = new Container();
  private readonly tagPill: NineSliceSprite;
  private readonly tagText: BitmapText;
  private tagKey = "";
  private readonly inBranch = new Uint8Array(VIEW.maxNodes);
  private readonly highlightFig = new Figure();
  /** Outline points of the glow, ring, and gold ring around an indexed head. */
  private readonly hullGlow: number[] = new Array(4 * (HULL_STEPS + 1)).fill(0);
  private readonly hullRing: number[] = new Array(4 * (HULL_STEPS + 1)).fill(0);
  private readonly hullGold: number[] = new Array(4 * (HULL_STEPS + 1)).fill(0);
  private readonly hatHulls: number[][] = Array.from({ length: 2 * HAT_HULLS }, () => new Array(4 * (HULL_STEPS + 1)).fill(0));
  private readonly hatOut = new Float64Array(4);
  private markLeaf: number | null = null;
  private markStage: HighlightStage = "all";
  private hoverHead = -1;
  private preview = false;
  private dark = false;
  /** Share of the last highlight still shown after a cut. */
  private glow = 0;
  /** Whether the hydra waits for the nest to fold back before it shows. */
  private held = false;
  /** Running index cut: stages, spots, shown stage, last allowed stage, timer, and gap. */
  private stages: readonly Hy[] = [];
  private spots: readonly number[] = [];
  private stageAt = 0;
  private stageCap = Infinity;
  private stageTimer = 0;
  private stageGap = 0;
  /** Copies the next index cut shows before it holds the rest. */
  private holdNext = Infinity;
  /** The hydra before the running index cut, whose ordinal shows until the cut ends. */
  private before: Hy | null = null;
  /** Seconds since the highlight changed, for the walk down to the copied knot. */
  private markT = 0;
  /** Seconds since a new hydra began to grow, for the fade-in of its highlight. */
  private bornT = Infinity;
  /** Walk path points with their distance along the path, and passed indexed knots with theirs. */
  private readonly walkX = new Float64Array(WALK_POINTS);
  private readonly walkY = new Float64Array(WALK_POINTS);
  private readonly walkLen = new Float64Array(WALK_POINTS);
  private walkN = 0;
  private walkPX = 0;
  private walkPY = 0;
  /** Gold spot of a running index cut: position, ring radius, opacity, copies left, and its tag's position. */
  private spotX = 0;
  private spotY = 0;
  private spotR = 0;
  private spotA = 0;
  private spotLeft = 0;
  private spotSeen = false;
  private tagX = 0;
  private tagY = 0;
  private tagSeen = false;
  /** The cut head as drawn: x, y, rotation, and x and y scale per head unit. */
  private readonly headBox = new Float64Array(5);
  private readonly walkKnot = new Int32Array(WALK_KNOTS);
  private readonly walkKnotAt = new Float64Array(WALK_KNOTS);
  private walkKnots = 0;
  /** Counts finished index cuts, so the reader's view refreshes. */
  revision = 0;
  /** Applies index cuts at once, as during a jump. */
  instant = false;
  /** Seconds between automatic cuts whose regrowth keeps up, or 0, and the growth and shrink factors now. */
  private keepGap = 0;
  private growNow = 1;
  private shrinkNow = 1;
  /** Kid ids per node in drawn order, kept after an index cut. */
  private readonly drawn = new Map<number, number[]>();
  /** Drawn place of each node among its siblings, and the source of each node an index cut copied. */
  private readonly drawnAt = new Map<number, number>();
  private fresh: ReadonlyMap<number, number> = new Map();
  private stable = false;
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
    this.view.sprouting = true;
    this.tagPill = new NineSliceSprite({ texture: tex.pill, leftWidth: PILL_RADIUS, rightWidth: PILL_RADIUS, topHeight: PILL_RADIUS, bottomHeight: PILL_RADIUS });
    this.tagPill.pivot.set(0, PILL_RADIUS);
    this.tagPill.scale.set(TAG_SCALE);
    this.tagText = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 14, fontWeight: "800", fill: 0xffffff } });
    this.tagText.anchor.set(0, 0.5);
    this.tagText.position.set(TAG_PAD, 0);
    this.tag.addChild(this.tagPill, this.tagText);
    this.tag.visible = false;
    this.over.addChild(this.overGfx, this.tag);
    this.frame.addChild(this.under, this.view.world, this.over);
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
    this.dark = dark;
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

  /** Shows the hydra of a spec in cut notation, after any nest folds back. */
  show(spec: string): void {
    this.endCut();
    this.bornT = 0;
    this.stable = false;
    this.spotA = 0;
    this.hydra = parse(spec);
    this.markLeaf = null;
    this.hoverHead = -1;
    if (this.nest.active) {
      this.nest.leave();
      this.held = true;
      return;
    }
    this.rebuild();
  }

  /** Clears the stage and its zoom. */
  clear(): void {
    this.endCut();
    this.keepGap = 0;
    this.growNow = this.shrinkNow = 1;
    this.stable = false;
    this.spotA = 0;
    this.holdNext = Infinity;
    this.hydra = null;
    this.markLeaf = null;
    this.hoverHead = -1;
    this.preview = false;
    this.glow = 0;
    this.under.clear();
    this.overGfx.clear();
    this.tag.visible = false;
    this.unnest();
    this.zoom = this.from = this.to = this.t = this.peak = 1;
  }

  /** Highlights the regrowth rule on a 1-based leaf (0 for rightmost), or clears with null. */
  highlight(leaf: number | null, stage: HighlightStage = "all"): void {
    if (leaf !== null) this.preview = true;
    if (leaf !== this.markLeaf || stage !== this.markStage) this.markT = 0;
    this.markLeaf = leaf;
    this.markStage = stage;
  }

  /** Speeds up the growth of new heads and the shrinking of cut ones to suit gap seconds between automatic cuts; 0 returns to the story pace. */
  keepUp(gap: number): void {
    this.keepGap = gap;
  }

  /** Lets the next index cut show this many copies, then hold the rest until grow. */
  holdAfter(copies: number): void {
    this.holdNext = copies;
  }

  /** Grows more copies of a held index cut, all of them for Infinity. */
  grow(copies: number): void {
    if (!this.cutting) return;
    this.stageCap = Math.min(this.stages.length - 1, this.stageCap + copies);
    if (this.instant || reducedMotion()) return this.stepCut(this.stageCap);
    this.stageTimer = 0;
    this.tickCut(0);
  }

  /** Whether the endless nest still grows a visible copy. */
  get settling(): boolean {
    return this.nest.growing;
  }

  /** Whether an index cut still has copies to grow. */
  get cutting(): boolean {
    return this.stageAt < this.stages.length - 1;
  }

  /** Whether an index cut holds copies until grow. */
  get holding(): boolean {
    return this.cutting && this.stageCap < this.stages.length - 1;
  }

  /** Shows stage k of the running index cut; the last one ends it. */
  private stepCut(k: number): void {
    if (k === this.stageAt) return;
    this.stageAt = k;
    this.hydra = this.stages[k]!;
    this.rebuild();
    if (!this.cutting) this.endCut();
  }

  /** Ends the running index cut, showing all its copies. */
  private endCut(): void {
    const done = this.stages.length > 0;
    if (done && this.cutting) {
      this.hydra = this.stages[this.stages.length - 1]!;
      this.rebuild();
    }
    this.stages = this.spots = [];
    this.stageAt = 0;
    this.stageCap = Infinity;
    this.before = null;
    if (done) this.revision++;
  }

  private tickCut(dt: number): void {
    if (!this.cutting || this.stageAt >= this.stageCap) return;
    this.stageTimer -= dt;
    if (this.stageTimer > 0) return;
    this.stepCut(this.stageAt + 1);
    const L = STORY_LOOK;
    this.stageGap = Math.max(L.copyMin, this.stageGap * L.copyRatio);
    this.stageTimer = this.stageGap;
  }

  /** Tracks the hovered head an awaited cut may take; pass NaN to clear. */
  hover(x: number, y: number, aim: Aim): void {
    this.hoverHead = this.preview && !Number.isNaN(x) ? this.aimAt(x, y, aim) : -1;
  }

  private unnest(): void {
    this.held = false;
    if (!this.nest.active) return;
    this.nest.hide();
    this.view.world.alpha = 1;
  }

  /** Returns the stage to the view once the nest has folded back into the body. */
  private handBack(): void {
    this.bornT = 0;
    this.unnest();
    this.view.prune();
    if (this.hydra) this.rebuild();
  }

  /** Eases the zoom to factor over seconds, in log scale about the hydra's centre. */
  zoomTo(factor: number, seconds: number): void {
    if (this.zoom === 1) this.center();
    this.from = this.zoom;
    this.to = factor;
    this.span = reducedMotion() ? 0 : seconds;
    this.t = 0;
  }

  /** Eases over seconds to a zoom that frames the hydra's deepest heads in the middle. */
  zoomTip(seconds: number): void {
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
    if (!this.mapped || this.nest.active) return -1;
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
    return this.nodes[i]!.label > 0 ? i : -1;
  }

  /** Cuts the head under a screen point that an aim allows; false when no such head is there. */
  cutAt(x: number, y: number, aim: Aim = "any"): boolean {
    const i = this.aimAt(x, y, aim);
    return i >= 0 && this.cut(this.nodes[i]!.id);
  }

  /** Lets the unmarked branches fall at once; false when the stage cannot. */
  fall(): boolean {
    return false;
  }

  /** Cuts the head the standard order picks; false when none is left. */
  cutNext(): boolean {
    if (this.cutting) this.endCut();
    return this.hydra !== null && this.cut(standardHead(this.hydra));
  }

  /** Cuts the head `readerHead` picks for an awaited cut; false when none is allowed. */
  cutReader(aim: Aim): boolean {
    if (!this.hydra) return false;
    const i = this.stable && this.markLeaf !== null ? this.leafIndex(this.markLeaf) : -1;
    const lit = i > 0 && (aim === "any" || this.nodes[i]!.label > 0) ? this.nodes[i]!.id : -1;
    return this.cut(lit >= 0 ? lit : readerHead(this.hydra, aim, this.markLeaf));
  }

  /** Returns the hydra's ordinal as HTML, the pre-cut one while an index cut runs. */
  ordinalHtml(): string {
    const root = this.before ?? this.hydra;
    return root ? dummyTerm(root)[0] : "";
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
    const root = this.before ?? this.hydra;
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
    return deathCount(root, this.n, this.law);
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
    if (this.nest.active) {
      this.view.world.alpha = 0;
      this.nest.follow(this.view.toScreenX(0), this.view.toScreenY(0), this.view.scale);
      this.nest.update(dt);
    }
    if (this.held && this.nest.left) this.handBack();
    const lx = this.cx + (pointerX - this.px) / this.zoom;
    const ly = this.cy + (pointerY - this.py) / this.zoom;
    const L = STORY_LOOK;
    const keep = this.keepGap > 0 ? L.pace * this.keepGap : Infinity;
    this.growNow = approach(this.growNow, Math.max(1, L.grownPace / keep), L.paceEase, dt);
    this.shrinkNow = approach(this.shrinkNow, Math.max(1, L.dropPace / keep), L.paceEase, dt);
    this.view.pace = L.pace;
    this.view.grow = this.growNow;
    this.view.shrink = this.shrinkNow;
    this.tickCut(dt);
    this.markT += dt;
    this.bornT += dt;
    this.view.update(dt, this.time, lx, ly);
    this.drawHighlight(dt);
  }

  private leafIndex(leaf: number): number {
    if (!this.mapped) return -1;
    const buf = this.buf;
    let found = -1;
    let count = 0;
    for (let i = 1; i < buf.count; i++) {
      if (buf.kids[i] !== 0) continue;
      count++;
      found = i;
      if (leaf > 0 && count === leaf) return i;
    }
    return leaf === 0 ? found : -1;
  }

  private setTag(text: string, pillTint: number, textTint: number): number {
    const key = `${text}|${pillTint}|${textTint}`;
    if (key !== this.tagKey) {
      this.tagKey = key;
      this.tagText.text = text;
      this.tagText.tint = textTint;
      this.tagPill.tint = pillTint;
      this.tagPill.width = (this.tagText.width + TAG_PAD * 2) / TAG_SCALE;
    }
    this.tag.visible = true;
    return this.tagPill.width * TAG_SCALE;
  }

  private drawHighlight(dt: number): void {
    const under = this.under;
    const over = this.overGfx;
    if (this.glow > 0) {
      this.glow = Math.max(0, this.glow - dt / GLOW_S);
      under.alpha = this.over.alpha = smooth(this.glow);
      if (this.glow > 0) return;
    }
    under.alpha = this.over.alpha = smooth(clamp01((this.bornT - HIGHLIGHT_DELAY_S) / HIGHLIGHT_FADE_S));
    under.clear();
    over.clear();
    this.tag.visible = false;
    this.tag.alpha = 1;
    const root = this.hydra;
    if (!root || !this.mapped || this.nest.active || this.view.world.alpha < 0.05) return;
    if (this.cutting || this.spotA > 0) this.drawSpot(dt);
    if (this.cutting) return;
    const idx = this.hoverHead >= 0 ? this.hoverHead : this.markLeaf !== null ? this.leafIndex(this.markLeaf) : -1;
    const stage: HighlightStage = this.hoverHead >= 0 ? "all" : this.markStage;
    if (idx <= 0) return;
    const { view, buf, dark } = this;
    const hs = view.slotOf(idx);
    if (hs < 0) return;
    const parent = buf.parent[idx];
    const bare = parent === 0;
    const u = buf.kind[idx]! - 1;
    let base = parent;
    while (u >= 0 && buf.depth[base]! > 1 && buf.kind[base]! > u) base = buf.parent[base];
    const anchor = bare || u >= 0 ? -1 : buf.parent[parent];
    const pulse = reducedMotion() ? 1 : 1 + 0.05 * Math.sin(this.time * 4.2);

    const blue = dark ? mix(SOLARIZED.blue, 0xffffff, 0.25) : SOLARIZED.blue;
    const marked = u >= 0;
    if (marked && stage === "knot") this.drawWalk(idx, base, blue);
    else if (!bare && (stage === "copy" || stage === "all" || stage === "knot")) {
      const mark = this.inBranch;
      mark.fill(0, 0, buf.count);
      mark[base] = 1;
      for (let k = base + 1; k < buf.count; k++) if ((marked || k !== idx) && mark[buf.parent[k]]) mark[k] = 1;
      const fig = this.highlightFig;
      view.pose(fig);
      let hats = 0;
      for (let k = base; k < buf.count; k++) {
        if (!mark[k]) continue;
        const s = view.slotOf(k);
        if (s < 0) continue;
        const x = view.slotScreenX(s);
        const y = view.slotScreenY(s);
        const r = Math.max(6, view.slotRadius(s));
        const ring = buf.kids[k] === 0 ? r * HEAD_RING + 3 : r + 4.5;
        const sparse = marked && stage === "all";
        if (marked && k === base) {
          if (!sparse) over.circle(x, y, ring + 2).stroke({ color: blue, alpha: 0.9, width: 2.6 });
          continue;
        }
        const ps = view.slotOf(buf.parent[k]);
        if (ps >= 0) {
          const alpha = k === base ? (dark ? 0.34 : 0.26) : dark ? 0.44 : 0.36;
          this.strokeNeck(fig, view.slotScreenX(ps), view.slotScreenY(ps), x, y, k === base ? 10 : 12, blue, alpha);
        }
        if (sparse) continue;
        const label = buf.kind[k]!;
        if (k !== idx && label > 0 && hats < HAT_HULLS && view.hatFrame(s, this.hatOut)) {
          const o = this.hatOut;
          const fan = label > 1 ? SPROUT.splay / 2 : 0;
          const along = o[3]! * SPROUT.stem * Math.cos(fan);
          const cx = o[0]! + Math.sin(o[2]!) * along;
          const cy = o[1]! - Math.cos(o[2]!) * along;
          const cr = o[3]! * (SPROUT.stem * Math.sin(fan) + HEAD_RING * SPROUT.mini) + 3;
          const glow = this.hatHulls[2 * hats]!;
          const edge = this.hatHulls[2 * hats + 1]!;
          hats++;
          hull(under, glow, x, y, ring + 5, cx, cy, cr + 5).fill({ color: blue, alpha: dark ? 0.28 : 0.18 });
          hull(under, edge, x, y, ring, cx, cy, cr).fill({ color: blue, alpha: dark ? 0.46 : 0.34 });
          hull(over, edge, x, y, ring, cx, cy, cr).stroke({ color: blue, alpha: 0.9, width: 2.2 });
          continue;
        }
        under.circle(x, y, ring + 5).fill({ color: blue, alpha: dark ? 0.28 : 0.18 });
        under.circle(x, y, ring).fill({ color: blue, alpha: dark ? 0.46 : 0.34 });
        over.circle(x, y, ring).stroke({ color: blue, alpha: 0.9, width: 2.2 });
      }
    }

    const hx = view.slotScreenX(hs);
    const hy = view.slotScreenY(hs);
    const hr = Math.max(8, view.slotRadius(hs));
    const hBase = hr * HEAD_RING + 4;
    const hRing = hBase * pulse;
    let ix = hx;
    let iy = hy;
    let iBase = 0;
    if (u >= 0) {
      const fig = this.highlightFig;
      view.pose(fig);
      const fi = this.figureAt(fig, hx, hy);
      if (fi > 0) {
        const fan = u > 0 ? SPROUT.splay / 2 : 0;
        const along = hr * (SPROUT.tip + SPROUT.stem * Math.cos(fan));
        ix = hx + Math.cos(fig.turn[fi]!) * along;
        iy = hy - Math.sin(fig.turn[fi]!) * along;
        iBase = hr * (SPROUT.stem * Math.sin(fan) + HEAD_RING * SPROUT.mini) + 4;
      }
    }
    const iRing = iBase * pulse;
    const pad = (r: number): number => (r > 0 ? r + 5 : 0);
    if (marked && stage === "hat") {
      under.circle(ix, iy, iRing + 5).fill({ color: ROLE.foe, alpha: dark ? 0.28 : 0.2 });
      over.circle(ix, iy, iRing).stroke({ color: ROLE.foe, alpha: 0.95, width: 3 });
      return;
    }
    if (!marked || (stage !== "copy" && stage !== "all")) {
      hull(under, this.hullGlow, hx, hy, hRing + 5, ix, iy, pad(iRing)).fill({ color: ROLE.foe, alpha: dark ? 0.28 : 0.2 });
      hull(over, this.hullRing, hx, hy, hRing, ix, iy, iRing).stroke({ color: ROLE.foe, alpha: 0.95, width: 3 });
    }

    if (stage !== "all") return;
    const r = copiesOf(this.law, this.n, root);
    const copies = r > STORY_LOOK.cutCap ? "×n" : `×${r}`;
    if (bare || u >= 0) {
      if (!bare) hull(over, this.hullGold, hx, hy, hRing, ix, iy, iRing).stroke({ color: SOLARIZED.yellow, alpha: 0.95, width: 3.2 });
      const w = bare ? this.setTag("+1", ROLE.hydra, SOLARIZED.base03) : this.setTag(copies, SOLARIZED.yellow, SOLARIZED.base03);
      const cx = (hx + ix) / 2;
      const half = Math.max(Math.abs(hx - cx) + hBase, Math.abs(ix - cx) + iBase);
      const tx = this.pickTagX(idx, cx, half + (bare ? 10 : 16), w, true);
      this.tag.position.set(tx, (hy + iy) / 2 - hr * 0.35);
      return;
    }
    const as = view.slotOf(anchor);
    if (as < 0) return;
    const ax = view.slotScreenX(as);
    const ay = view.slotScreenY(as);
    const ar = Math.max(anchor === 0 ? VIEW.bodyRadius * view.scale : view.slotRadius(as), 7);
    const ringR = (ar + 7) * pulse;
    under.circle(ax, ay, ringR + 8).fill({ color: SOLARIZED.yellow, alpha: dark ? 0.32 : 0.24 });
    over.circle(ax, ay, ringR).stroke({ color: SOLARIZED.yellow, alpha: 0.95, width: 3.2 });
    const w = this.setTag(copies, SOLARIZED.yellow, SOLARIZED.base03);
    const preferRight = anchor === 0 || buf.x[parent]! <= buf.x[anchor]! + 1;
    const ty = anchor === 0 ? ay + 2 : ay;
    this.tag.position.set(this.pickTagX(anchor, ax, ar + 17, w, preferRight), ty);
  }

  /** Walks a dot down the drawn necks to the copied knot, then fades before repeating. */
  private drawWalk(idx: number, base: number, blue: number): void {
    const { view, buf, under, dark } = this;
    const over = this.overGfx;
    const L = STORY_LOOK;
    const fig = this.highlightFig;
    view.pose(fig);
    this.walkN = 0;
    this.walkKnots = 0;
    for (let k = idx; k !== base && k > 0; k = buf.parent[k]) {
      const p = buf.parent[k];
      const s = view.slotOf(k);
      const ps = view.slotOf(p);
      if (s < 0 || ps < 0) return;
      this.walkNeck(fig, view.slotScreenX(ps), view.slotScreenY(ps), view.slotScreenX(s), view.slotScreenY(s));
      if (p !== base && buf.kind[p]! > 0 && this.walkKnots < WALK_KNOTS) {
        this.walkKnot[this.walkKnots] = p;
        this.walkKnotAt[this.walkKnots++] = this.walkLen[this.walkN - 1]!;
      }
    }
    const n = this.walkN;
    if (n < 2) return;
    const { walkX: px, walkY: py, walkLen: len } = this;
    const total = len[n - 1]!;
    const t = reducedMotion() ? L.walkS + L.walkRest / 2 : this.markT % (L.walkS + L.walkRest + L.walkFade + L.walkGap);
    const go = smoother(clamp01(t / L.walkS));
    const shown = 1 - smooth(clamp01((t - L.walkS - L.walkRest) / L.walkFade));
    if (shown <= 0.01 || go <= 0) return;
    const from = this.underside(view.slotOf(idx), total);
    const at = from + go * (total - from);
    let i = this.walkPoint(from);
    under.moveTo(this.walkPX, this.walkPY);
    for (; i < n && len[i]! <= at; i++) under.lineTo(px[i]!, py[i]!);
    this.walkPoint(at);
    const ex = this.walkPX;
    const ey = this.walkPY;
    under.lineTo(ex, ey);
    under.stroke({ color: blue, alpha: (dark ? 0.5 : 0.42) * shown, width: 11, cap: "round", join: "round" });
    const dot = shown * (1 - smooth(clamp01((t - L.walkS) / WALK_MERGE_S)));
    if (dot > 0.01) under.circle(ex, ey, 5.5).fill({ color: blue, alpha: 0.95 * dot });
    for (let j = 0; j < this.walkKnots; j++) {
      const lit = shown * smooth(clamp01((at - this.walkKnotAt[j]!) / WALK_EASE_PX));
      const ks = view.slotOf(this.walkKnot[j]!);
      if (lit <= 0.01 || ks < 0) continue;
      const r = Math.max(6, view.slotRadius(ks));
      over.circle(view.slotScreenX(ks), view.slotScreenY(ks), r * WALK_HAT).stroke({ color: ROLE.foe, alpha: 0.85 * lit, width: 2.4 });
    }
    const ring = shown * smooth(clamp01((at - total + WALK_EASE_PX) / WALK_EASE_PX));
    const bs = view.slotOf(base);
    if (ring <= 0.01 || bs < 0) return;
    const x = view.slotScreenX(bs);
    const y = view.slotScreenY(bs);
    const r = Math.max(6, view.slotRadius(bs)) + 6.5;
    under.circle(x, y, r + 5).fill({ color: blue, alpha: (dark ? 0.32 : 0.22) * ring });
    over.circle(x, y, r).stroke({ color: blue, alpha: 0.95 * ring, width: 2.8 });
  }

  /** Appends the drawn neck from a node at x, y to its parent at px, py to the walk path. */
  private walkNeck(fig: Figure, px: number, py: number, x: number, y: number): void {
    const fi = this.neckAt(fig, px, py, x, y);
    if (fi > 0 && fig.bent[fi]! > 0) {
      const p = fig.parent[fi]!;
      const x0 = fig.x[p]!;
      const y0 = fig.y[p]!;
      const dx = fig.x[fi]! - x0;
      const dy = fig.y[fi]! - y0;
      const d = Math.hypot(dx, dy);
      if (d >= 1e-3) {
        const b = fig.bends;
        for (let k = BENDS - 1; k >= 0; k--) {
          const c = fi * BENDS * 3 + k * 3;
          this.walkTo(x0 + dx * b[c]! + (dy / d) * b[c + 1]!, y0 + dy * b[c]! - (dx / d) * b[c + 1]!);
        }
        return;
      }
    }
    this.walkTo(x, y);
    this.walkTo(px, py);
  }

  /** Returns the distance along the walk path at which it leaves the drawn head of a slot. */
  private underside(slot: number, total: number): number {
    if (!this.view.headFrame(slot, this.headBox) || !this.onHead(0)) return 0;
    if (this.onHead(total)) return total;
    let lo = 0;
    let hi = total;
    for (let k = 0; k < WALK_BISECT; k++) {
      const mid = (lo + hi) / 2;
      if (this.onHead(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** Whether the walk path point at distance s lies on the head written into headBox. */
  private onHead(s: number): boolean {
    this.walkPoint(s);
    const h = this.headBox;
    const dx = this.walkPX - h[0]!;
    const dy = this.walkPY - h[1]!;
    const c = Math.cos(h[2]!);
    const sn = Math.sin(h[2]!);
    return inHead((dx * c + dy * sn) / h[3]!, (dy * c - dx * sn) / h[4]!);
  }

  /** Writes the walk path point at distance s into walkPX, walkPY; returns the index of the next path point. */
  private walkPoint(s: number): number {
    const { walkX: px, walkY: py, walkLen: len, walkN: n } = this;
    let i = 1;
    while (i < n - 1 && len[i]! <= s) i++;
    const f = clamp01((s - len[i - 1]!) / Math.max(1e-6, len[i]! - len[i - 1]!));
    this.walkPX = px[i - 1]! + (px[i]! - px[i - 1]!) * f;
    this.walkPY = py[i - 1]! + (py[i]! - py[i - 1]!) * f;
    return i;
  }

  private walkTo(x: number, y: number): void {
    const n = this.walkN;
    if (n >= WALK_POINTS) return;
    const step = n > 0 ? Math.hypot(x - this.walkX[n - 1]!, y - this.walkY[n - 1]!) : 0;
    if (n > 0 && step < 0.01) return;
    this.walkX[n] = x;
    this.walkY[n] = y;
    this.walkLen[n] = n > 0 ? this.walkLen[n - 1]! + step : 0;
    this.walkN = n + 1;
  }

  /** Rings the head the next copy grows on in gold, with the copies left. */
  private drawSpot(dt: number): void {
    const { view, buf, under, dark } = this;
    const over = this.overGfx;
    this.spotA = Math.max(0, Math.min(1, this.spotA + (this.cutting ? dt : -dt) / SPOT_FADE_S));
    if (this.cutting) {
      const id = this.spots[this.stageAt];
      let idx = -1;
      for (let i = 1; i < this.nodes.length; i++) if (this.nodes[i]!.id === id) idx = i;
      const s = idx > 0 ? view.slotOf(idx) : -1;
      if (s >= 0) {
        const x = view.slotScreenX(s);
        const y = view.slotScreenY(s);
        const r = Math.max(8, view.slotRadius(s)) * HEAD_RING + 4;
        this.spotLeft = this.stages.length - 1 - this.stageAt;
        if (!this.spotSeen) {
          this.spotSeen = true;
          this.spotX = x;
          this.spotY = y;
          this.spotR = r;
        }
        this.spotX = approach(this.spotX, x, SPOT_GLIDE, dt);
        this.spotY = approach(this.spotY, y, SPOT_GLIDE, dt);
        this.spotR = r > this.spotR ? approach(this.spotR, r, SPOT_GLIDE, dt) : approach(this.spotR, r, SPOT_SHRINK, dt);
        const w = this.setTag(`×${this.spotLeft}`, SOLARIZED.yellow, SOLARIZED.base03);
        const tx = this.pickTagX(idx, this.spotX, this.spotR + 8, w, buf.x[idx]! >= 0);
        const ty = this.spotY - this.spotR * 0.3;
        this.tagX = this.tagSeen ? approach(this.tagX, tx, SPOT_GLIDE, dt) : tx;
        this.tagY = this.tagSeen ? approach(this.tagY, ty, SPOT_GLIDE, dt) : ty;
        this.tagSeen = true;
      }
    }
    if (this.spotA <= 0.01 || !this.spotSeen) return;
    const a = smooth(this.spotA);
    const ring = this.spotR * (reducedMotion() ? 1 : 1 + 0.05 * Math.sin(this.time * 4.2));
    under.circle(this.spotX, this.spotY, ring + 6).fill({ color: SOLARIZED.yellow, alpha: (dark ? 0.32 : 0.24) * a });
    over.circle(this.spotX, this.spotY, ring).stroke({ color: SOLARIZED.yellow, alpha: 0.95 * a, width: 3.2 });
    if (!this.tagSeen) return;
    this.setTag(`×${this.spotLeft}`, SOLARIZED.yellow, SOLARIZED.base03);
    this.tag.alpha = a;
    this.tag.position.set(this.tagX, this.tagY);
  }

  /** Returns the figure node drawn at a screen point, or −1. */
  private figureAt(fig: Figure, x: number, y: number): number {
    for (let i = 1; i < fig.count; i++) if (Math.abs(fig.x[i]! - x) < 1 && Math.abs(fig.y[i]! - y) < 1) return i;
    return -1;
  }

  /** Returns the figure node whose neck runs from px, py to x, y, or −1. */
  private neckAt(fig: Figure, px: number, py: number, x: number, y: number): number {
    for (let i = 1; i < fig.count; i++) {
      const p = fig.parent[i]!;
      if (p >= 0 && Math.abs(fig.x[i]! - x) < 1 && Math.abs(fig.y[i]! - y) < 1 && Math.abs(fig.x[p]! - px) < 1 && Math.abs(fig.y[p]! - py) < 1) return i;
    }
    return -1;
  }

  private strokeNeck(fig: Figure, px: number, py: number, x: number, y: number, width: number, color: number, alpha: number): void {
    const under = this.under;
    const fi = this.neckAt(fig, px, py, x, y);
    if (fi > 0 && fig.bent[fi]! > 0) {
      const p = fig.parent[fi]!;
      const x0 = fig.x[p]!;
      const y0 = fig.y[p]!;
      const dx = fig.x[fi]! - x0;
      const dy = fig.y[fi]! - y0;
      const len = Math.hypot(dx, dy);
      if (len >= 1e-3) {
        const nx = dy / len;
        const ny = -dx / len;
        const at = fi * BENDS * 3;
        const b = fig.bends;
        under.moveTo(x0 + dx * b[at]! + nx * b[at + 1]!, y0 + dy * b[at]! + ny * b[at + 1]!);
        for (let k = 1; k < BENDS; k++) {
          const c = at + k * 3;
          under.lineTo(x0 + dx * b[c]! + nx * b[c + 1]!, y0 + dy * b[c]! + ny * b[c + 1]!);
        }
        under.stroke({ color, alpha, width, cap: "round", join: "round" });
        return;
      }
    }
    under.moveTo(px, py).lineTo(x, y).stroke({ color, alpha, width, cap: "round" });
  }

  private pickTagX(skip: number, ax: number, gap: number, w: number, preferRight: boolean): number {
    const { buf, view } = this;
    const sc = view.scale;
    const ox = buf.x[skip]!;
    const oy = buf.y[skip]!;
    const clearance = (dx: number): number => {
      let best = Infinity;
      for (let k = 0; k < buf.count; k++) {
        if (k === skip) continue;
        const d = Math.hypot((buf.x[k]! - ox) * sc - dx, (buf.y[k]! - oy) * sc) - buf.radius[k]! * sc;
        if (d < best) best = d;
      }
      return best;
    };
    const rx = ax + gap;
    const lx = ax - gap - w;
    const rc = clearance(gap + w / 2);
    const lc = clearance(-(gap + w / 2));
    if (preferRight) return rc + 6 >= lc ? rx : lx;
    return lc + 6 >= rc ? lx : rx;
  }

  /** Takes the hydra's visual centre as the zoom centre. */
  private center(): void {
    this.cx = this.view.screenX(0);
    this.cy = (this.view.screenY(0) + this.view.toScreenY(this.view.top)) / 2;
    this.peak = 1;
  }

  /** Hands the hydra to the endless nest when a lone one-head mark is cut past the drawn copies; false otherwise. */
  private nests(root: Hy, id: number): boolean {
    if (!this.mapped || !nestsAt(root, this.n, id)) return false;
    const [, knot, head] = chainTo(root, id) as [Hy, Hy, Hy];
    const fig = this.nest.figure;
    this.view.pose(fig);
    const at = (h: Hy): number => {
      const slot = this.view.slotOf(this.nodes.findIndex((x) => x.id === h.id));
      if (slot < 0) return -1;
      const x = this.view.slotScreenX(slot);
      const y = this.view.slotScreenY(slot);
      for (let i = 1; i < fig.count; i++) if (Math.abs(fig.x[i]! - x) < 0.5 && Math.abs(fig.y[i]! - y) < 0.5) return i;
      return -1;
    };
    if (!this.nest.show(at(knot), at(head), this.box)) return false;
    this.nest.anchor(this.view.toScreenX(0), this.view.toScreenY(0), this.view.scale);
    this.view.world.alpha = 0;
    sound.play("cut", this.px);
    return true;
  }

  /** Returns a node in drawing order: drawn kids keep their order, new kids follow in the order of their sources. */
  private ordered(h: Hy): Hy {
    if (h.kids.length === 0) return h;
    const was = this.drawn.get(h.id);
    const rank = (k: Hy): number => {
      const at = was ? was.indexOf(k.id) : -1;
      if (at >= 0) return at;
      const src = this.fresh.get(k.id);
      const from = src === undefined ? undefined : this.drawnAt.get(src);
      return from === undefined ? Infinity : VIEW.maxNodes + from;
    };
    const kids = h.kids.map((k) => this.ordered(k)).sort((a, b) => rank(a) - rank(b) || 0);
    this.drawn.set(h.id, kids.map((k) => k.id));
    for (let i = 0; i < kids.length; i++) this.drawnAt.set(kids[i]!.id, i);
    return kids.every((k, i) => k === h.kids[i]) ? h : { ...h, kids };
  }

  protected rebuild(): void {
    if (!this.stable) {
      this.drawn.clear();
      this.drawnAt.clear();
    }
    const root = this.stable ? this.ordered(this.hydra!) : this.hydra!;
    if (!this.stable) this.ordered(root);
    buildHydra(this.buf, root);
    this.mapped = pairNodes(this.buf, root, this.nodes, this.taken);
    if (this.mapped) {
      for (let i = 1; i < this.buf.count; i++) if (this.buf.times[i] === 1) this.buf.key[i] = keyOf(this.nodes[i]!.id);
    }
    this.view.apply(this.buf);
  }

  private cut(id: number): boolean {
    if (this.cutting) this.endCut();
    const root = this.hydra;
    const hold = this.holdNext;
    this.holdNext = Infinity;
    if (!root || id < 0) return false;
    const lit = (this.markLeaf !== null || this.hoverHead >= 0) && (this.nodes.find((h) => h.id === id)?.label ?? 0) > 0;
    if (this.nests(root, id)) {
      if (lit) this.glow = 1;
      return true;
    }
    const hit = storyStrike(root, Math.min(this.n, STORY_LOOK.cutCap), id, this.law);
    if (!hit) return false;
    const c = hit.cut;
    const stacked = c?.rule === MARK && c.spots !== undefined && c.stages.length > 1;
    const i = this.nodes.findIndex((h) => h.id === id);
    if (i >= 0 && this.mapped) {
      if (!stacked && this.keepGap <= 0) this.view.hit(i);
      const slot = this.view.slotOf(i);
      sound.play("cut", slot >= 0 ? this.px + (this.view.slotScreenX(slot) - this.cx) * this.zoom : Number.NaN);
    }
    if (lit) this.glow = 1;
    this.markLeaf = null;
    this.hoverHead = -1;
    if (!hit.cut) this.n++;
    if (stacked && c?.spots) {
      this.stable = true;
      this.fresh = c.fresh;
      this.spotSeen = this.tagSeen = false;
      this.spotA = 0;
      this.before = root;
      this.stages = c.stages;
      this.spots = c.spots;
      this.stageAt = -1;
      this.stageCap = Math.min(c.stages.length - 1, hold);
      this.stageGap = this.stageTimer = STORY_LOOK.copyS;
      this.stepCut(this.instant || reducedMotion() ? this.stageCap : Math.min(1, this.stageCap));
      return true;
    }
    this.hydra = hit.hydra;
    this.rebuild();
    return true;
  }
}
