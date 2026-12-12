import { Container, Sprite, type Texture } from "pixi.js";
import type { Heartbeat } from "./body";
import type { Moods } from "./mood";
import { BUST, type Figure } from "./muster";
import type { Palette } from "./palette";
import { wrap } from "./num";
import { DEPTHS, FREE, LIVE, SLOTS, Slots } from "./slots";
import { settle } from "./spring";
import { DISC_RADIUS, HEAD, HydraAtlas, type Textures, centered, placeBar } from "./textures";
import { PLAIN } from "./tree";
import { FLOOR_KIND, type FloorNode, floorOf } from "./floors";

const HEAD_ANCHOR = HEAD.midY / HEAD.h;
const TIP = HEAD.midY - HEAD.tipY;
const SHOWN = 0.3;
const FADE_SPAN = 1.6;
const SPROUT_STRETCH = 0.1;
const GHOST_BACK = 0.75;
const GHOST_SCALE = 0.88;
const GAZE_X = 0.07 * HEAD.unit;
const GAZE_Y = 0.05 * HEAD.unit;
const MINI_HEADS = 384;
const MINI_KNOTS = 256;
const MINI = 0.72;
const STEM = 1.6;
const SPLAY = 1.8;
const KNOT_UNIT = 2.6;
const TURN = 1;
const MAX_MINI_DEPTH = 4;
const MAX_MINI_FAN = 9;
const MAX_FLOORS = 3;
const SPROUT_KNOT = 0.2;
const SPROUT_WIDTH = 0.13;
const LABEL_W = 14;

/** A head's label mini-hydra in head units: base offset toward the tip, stem length and width, knot radius, mini head scale, and fan angle of several heads. */
export const SPROUT = { tip: TIP / HEAD.unit, stem: STEM, width: SPROUT_WIDTH, knot: SPROUT_KNOT, mini: MINI, splay: SPLAY } as const;

/** Per-node sprites: knot discs, arrowheads with eyes and a ghost copy, and label mini-hydras. */
export class Heads {
  readonly layer = new Container();
  private readonly atlas = new HydraAtlas();
  private readonly ghost: Sprite[] = [];
  private readonly core: Sprite[] = [];
  private readonly mask: Sprite[] = [];
  private readonly eyes: Sprite[] = [];
  private readonly minis = new Container();
  private readonly stem: Sprite[] = [];
  private readonly mini: Sprite[] = [];
  private readonly miniEyes: Sprite[] = [];
  private readonly miniKnot: Sprite[] = [];
  private readonly headTint = new Uint32Array(SLOTS);
  private readonly neckTint = new Uint32Array(SLOTS);
  private eyeTint = 0;
  private bgTint = 0;
  private heads = 0;
  private knots = 0;
  private shownHeads = 0;
  private shownKnots = 0;
  /** The sprite block each slot draws with; receding copies take blocks beneath their front's. */
  private readonly at = new Int16Array(SLOTS);
  private readonly tone = new Uint8Array(SLOTS);
  private readonly bare = new Uint8Array(SLOTS);
  private palette: Palette | null = null;
  private readonly mark = new Uint32Array(SLOTS);
  private readonly used = new Uint8Array(SLOTS);
  private readonly group = new Int16Array(SLOTS);
  private readonly blocks = new Int16Array(SLOTS);
  private marked = 0;
  private readonly proxy = new Int16Array(SLOTS);
  private readonly proxyAt = new Uint32Array(SLOTS);
  private frame = 0;
  private labelBase = 10;
  /** Each label mini-hydra's eased direction and bob, with their velocities, the key it eases for, and the frame it was last drawn. */
  private readonly tilt = new Float32Array(SLOTS);
  private readonly vtilt = new Float32Array(SLOTS);
  private readonly nod = new Float32Array(SLOTS);
  private readonly vnod = new Float32Array(SLOTS);
  private readonly tiltKey = new Int32Array(SLOTS);
  private readonly tiltAt = new Uint32Array(SLOTS);
  /** Base point, direction, unit, and draw frame of each slot's label mini-hydra. */
  private readonly hatX = new Float64Array(SLOTS);
  private readonly hatY = new Float64Array(SLOTS);
  private readonly hatDir = new Float64Array(SLOTS);
  private readonly hatUnit = new Float64Array(SLOTS);
  private readonly hatAt = new Uint32Array(SLOTS);

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < SLOTS; i++) {
      const ghost = centered(this.atlas.body, this.layer);
      ghost.anchor.set(0.5, HEAD_ANCHOR);
      const core = centered(tex.disc, this.layer);
      const mask = centered(tex.disc, this.layer);
      const eyes = centered(this.atlas.eyes[0], this.layer);
      eyes.anchor.set(0.5, HEAD_ANCHOR);
      ghost.visible = core.visible = mask.visible = eyes.visible = false;
      this.ghost.push(ghost);
      this.core.push(core);
      this.mask.push(mask);
      this.eyes.push(eyes);
      this.at[i] = i;
    }
    this.layer.addChild(this.minis);
    for (let i = 0; i < MINI_KNOTS; i++) this.miniKnot.push(centered(tex.disc, this.minis));
    for (let i = 0; i < MINI_HEADS; i++) {
      const stem = centered(tex.bar, this.minis);
      stem.anchor.set(0, 0.5);
      const mini = centered(this.atlas.body, this.minis);
      mini.anchor.set(0.5, HEAD_ANCHOR);
      const eyes = centered(this.atlas.eyes[0], this.minis);
      eyes.anchor.set(0.5, HEAD_ANCHOR);
      this.stem.push(stem);
      this.mini.push(mini);
      this.miniEyes.push(eyes);
    }
    for (const s of [...this.miniKnot, ...this.stem, ...this.mini, ...this.miniEyes]) s.visible = false;
  }

  /** Textures of the head silhouette and its eyes. */
  get shapes(): HydraAtlas {
    return this.atlas;
  }

  /** Whether slot s was drawn. */
  shown(s: number): boolean {
    return this.core[this.at[s]].visible;
  }

  /** Writes the drawn head or knot of slot s into figure node i. */
  pose(s: number, fig: Figure, i: number, scale: number, leaf: boolean): void {
    const k = this.at[s];
    const core = this.core[k];
    if (!leaf) return fig.knot(i, core.scale.x * DISC_RADIUS * scale, core.tint, core.alpha);
    const unit = HEAD.unit * BUST * scale;
    const fx = Math.sin(core.rotation);
    const fy = -Math.cos(core.rotation);
    const ghost = this.ghost[k];
    const eyes = this.eyes[k];
    fig.head(i, core.scale.y * unit, Math.PI / 2 - core.rotation, core.tint, core.alpha);
    if (ghost.visible) fig.shade(i, Math.hypot(ghost.x - core.x, ghost.y - core.y) * scale, ghost.scale.y * unit, ghost.tint, ghost.alpha);
    if (!eyes.visible) return;
    const dx = (eyes.x - core.x) * scale;
    const dy = (eyes.y - core.y) * scale;
    fig.gaze(i, this.atlas.eyes.indexOf(eyes.texture), dx * -fy + dy * fx, dx * fx + dy * fy, eyes.tint);
  }

  setTheme(palette: Palette): void {
    for (const e of this.eyes) e.tint = palette.eye;
    for (const e of this.miniEyes) e.tint = palette.eye;
    for (const m of this.mask) m.tint = palette.bg;
    this.eyeTint = palette.eye;
    this.bgTint = palette.bg;
  }

  /** Sets the base used to fold cardinal label mini-hydras into recursive trees. */
  setLabelBase(base: number): void {
    this.labelBase = Math.max(3, Math.floor(base));
  }

  /** Writes the drawn head of slot s as x, y, rotation, and x and y scale per head unit; false without one. */
  drawnHead(s: number, out: Float64Array): boolean {
    const core = this.core[this.at[s]];
    if (!core?.visible || this.bare[s] !== 1) return false;
    out[0] = core.x;
    out[1] = core.y;
    out[2] = core.rotation;
    out[3] = core.scale.x * HEAD.unit;
    out[4] = core.scale.y * HEAD.unit;
    return true;
  }

  /** Writes the drawn label mini-hydra of slot s as base x, y, direction, and unit; false without one. */
  drawnHat(s: number, out: Float64Array): boolean {
    if (this.hatAt[s] !== this.frame) return false;
    out[0] = this.hatX[s];
    out[1] = this.hatY[s];
    out[2] = this.hatDir[s];
    out[3] = this.hatUnit[s];
    return true;
  }

  /** Dresses slot s as an arrowhead or a knot of the given tone. */
  paint(s: number, tone: number, leaf: boolean, palette: Palette): void {
    this.tone[s] = tone;
    this.bare[s] = leaf ? 1 : 0;
    this.palette = palette;
    const k = this.at[s];
    const core = this.core[k];
    const mask = this.mask[k];
    core.texture = leaf ? this.atlas.body : this.tex.disc;
    core.anchor.set(0.5, leaf ? HEAD_ANCHOR : 0.5);
    core.tint = leaf ? palette.head[tone] : palette.neck[tone];
    mask.texture = leaf ? this.atlas.cutout : this.tex.disc;
    mask.anchor.set(0.5, leaf ? HEAD_ANCHOR : 0.5);
    mask.tint = palette.bg;
    this.ghost[k].tint = palette.ghost[tone];
    this.headTint[s] = palette.head[tone];
    this.neckTint[s] = palette.neck[tone];
  }

  hide(s: number): void {
    const k = this.at[s];
    this.core[k].visible = false;
    this.mask[k].visible = false;
    this.eyes[k].visible = false;
    this.ghost[k].visible = false;
  }

  /** Gives queued copies and their fronts sprite blocks by queue place, deeper places lowest. */
  order(slots: Slots): void {
    const { state, recede, mirrorOf } = slots;
    const { mark, used, group, blocks, at } = this;
    const stamp = ++this.marked;
    for (let s = 0; s < SLOTS; s++) {
      const f = mirrorOf[s];
      if (state[s] !== LIVE || recede[s] === 0 || f < 0 || state[f] !== LIVE) continue;
      mark[s] = stamp;
      mark[f] = stamp;
    }
    used.fill(0);
    let n = 0;
    for (let u = slots.maxRecede; u >= 0; u--) {
      for (let s = 0; s < SLOTS; s++) {
        if (mark[s] !== stamp || recede[s] !== u) continue;
        group[n++] = s;
        used[at[s]] = 1;
      }
    }
    for (let b = 0, j = 0; b < SLOTS; b++) if (used[b]) blocks[j++] = b;
    for (let j = 0; j < n; j++) {
      const s = group[j];
      if (at[s] === blocks[j]) continue;
      at[s] = blocks[j];
      if (this.palette) this.paint(s, this.tone[s], this.bare[s] === 1, this.palette);
    }
  }

  /** Returns the heartbeat swell at a fractional depth. */
  private swell(beat: Heartbeat, at: number): number {
    const d = Math.min(DEPTHS - 1, Math.floor(at));
    const f = at - d;
    return f > 0 && d < DEPTHS - 1 ? beat.swell[d] + (beat.swell[d + 1] - beat.swell[d]) * f : beat.swell[d];
  }

  /** Places every node sprite; heads take their facing, posture and eyes from the moods. */
  draw(slots: Slots, beat: Heartbeat, moods: Moods, step: number, hollow = 0, headScale = 1, headWidthScale = 1): void {
    const { state, parent, x, y, radius, restRadius, tangentX, tangentY } = slots;
    this.heads = 0;
    this.knots = 0;
    this.lead(slots);
    const frame = this.frame;
    const showMask = hollow > 0.02;
    const ghostTex = hollow > 0.45 ? this.atlas.hollow : this.atlas.body;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE || parent[s] < 0) continue;
      const r = Math.max(0, radius[s]);
      const swell = this.swell(beat, slots.depth[s] + slots.lag[s]);
      const k = this.at[s];
      const core = this.core[k];
      const mask = this.mask[k];
      const ghost = this.ghost[k];
      const eyes = this.eyes[k];
      const fade = r <= SHOWN ? 0 : Math.min(1, (r - SHOWN) / FADE_SPAN);
      core.visible = fade > 0;
      core.alpha = fade;
      const labelled = slots.shownKind[s] !== PLAIN && slots.sprout[s] > 0 && core.visible;
      const bud = Math.max(0, slots.sprout[s]);
      if (!slots.leaf[s]) {
        const ex = tangentX[s];
        const ey = tangentY[s];
        const kr = r * swell;
        core.position.set(x[s], y[s]);
        core.rotation = 0;
        core.scale.set(kr / DISC_RADIUS);
        mask.visible = showMask && core.visible;
        if (mask.visible) {
          mask.position.set(x[s], y[s]);
          mask.rotation = 0;
          mask.scale.set((kr * 0.58 * hollow) / DISC_RADIUS);
          mask.alpha = fade;
        }
        ghost.visible = false;
        eyes.visible = false;
        if (labelled && slots.kind[s] === PLAIN) {
          const a = this.ease(slots, s, Math.atan2(ex, -ey), moods.bob[s], step);
          this.sprout(s, slots.shownKind[s], x[s] + ex * kr, y[s] + ey * kr, a, kr * moods.size[s] * bud, fade, moods.eye(s), moods.eyeX[s], moods.eyeY[s], this.nod[s], hollow);
        } else if (labelled) {
          const h = this.proxyAt[s] === frame ? this.proxy[s] : s;
          const turn = moods.face[h] - Math.atan2(tangentX[h], -tangentY[h]);
          const dir = Math.atan2(ex, -ey) + Math.PI / 2 + TURN * Math.atan2(Math.sin(turn), Math.cos(turn));
          const a = this.ease(slots, s, dir, moods.bob[h], step);
          this.sprout(s, slots.shownKind[s], x[s] - ey * r, y[s] + ex * r, a, r * swell * KNOT_UNIT * bud, fade, moods.eye(h), moods.eyeX[h], moods.eyeY[h], this.nod[s], hollow);
        }
        continue;
      }
      const aim = moods.face[s];
      const fx = Math.sin(aim);
      const fy = -Math.cos(aim);
      const lift = moods.bob[s] * r;
      const hx = x[s] + fx * lift;
      const hy = y[s] + fy * lift;
      const grow = state[s] === LIVE && restRadius[s] > 0 ? Math.min(1, r / restRadius[s]) : 1;
      const stretch = 1 + SPROUT_STRETCH * (1 - grow);
      const sc = ((r * swell) / HEAD.unit) * moods.size[s] * headScale * stretch;
      const wide = (((r * swell) / HEAD.unit) * moods.size[s] * headScale * moods.flare[s] * headWidthScale) / Math.sqrt(stretch);
      core.position.set(hx, hy);
      core.rotation = aim;
      core.scale.set(wide, sc);
      mask.visible = showMask && core.visible;
      if (mask.visible) {
        mask.position.set(hx, hy);
        mask.rotation = aim;
        mask.scale.set(wide * hollow, sc * hollow);
        mask.alpha = fade;
      }
      eyes.visible = core.visible;
      if (eyes.visible) {
        const across = moods.eyeX[s] * GAZE_X * wide;
        const along = moods.eyeY[s] * GAZE_Y * sc;
        eyes.texture = this.atlas.eyes[moods.eye(s)];
        eyes.position.set(hx - fy * across + fx * along, hy + fx * across + fy * along);
        eyes.rotation = aim;
        eyes.scale.set(wide, sc);
        eyes.alpha = fade;
      }
      ghost.visible = slots.copies[s] > 1 && core.visible && slots.fronted[s] === 0 && slots.recede[s] === 0;
      if (ghost.visible) {
        ghost.texture = ghostTex;
        ghost.position.set(hx - fx * r * GHOST_BACK, hy - fy * r * GHOST_BACK);
        ghost.rotation = aim;
        ghost.scale.set(wide * GHOST_SCALE, sc * GHOST_SCALE);
        ghost.alpha = fade;
      }
      if (labelled) {
        const ly = TIP * sc;
        const a = this.ease(slots, s, aim, moods.bob[s], step);
        this.sprout(s, slots.shownKind[s], hx + fx * ly, hy + fy * ly, a, r * swell * moods.size[s] * bud, fade, moods.eye(s), moods.eyeX[s], moods.eyeY[s], this.nod[s], hollow);
      }
    }
    for (let i = this.heads; i < this.shownHeads; i++) this.stem[i].visible = this.mini[i].visible = this.miniEyes[i].visible = false;
    for (let i = this.knots; i < this.shownKnots; i++) this.miniKnot[i].visible = false;
    this.shownHeads = this.heads;
    this.shownKnots = this.knots;
  }

  /** Links every knot to the first head of its branch, whose face its mini-hydra borrows. */
  private lead(slots: Slots): void {
    const frame = ++this.frame;
    const { order, state, parent, leaf, orderCount } = slots;
    for (let n = orderCount - 1; n >= 0; n--) {
      const s = order[n];
      if (state[s] === FREE) continue;
      if (leaf[s]) {
        this.proxy[s] = s;
        this.proxyAt[s] = frame;
      }
      const p = parent[s];
      if (p >= 0 && this.proxyAt[s] === frame && this.proxyAt[p] !== frame) {
        this.proxy[p] = this.proxy[s];
        this.proxyAt[p] = frame;
      }
    }
  }

  /** Eases the label direction and bob of slot s toward dir and bob; returns the direction, and a label not drawn last frame starts at its goal. */
  private ease(slots: Slots, s: number, dir: number, bob: number, step: number): number {
    const { tilt, vtilt, nod, vnod } = this;
    if (this.tiltAt[s] === 0 || this.tiltAt[s] !== this.frame - 1 || this.tiltKey[s] !== slots.key[s]) {
      tilt[s] = dir;
      vtilt[s] = 0;
      nod[s] = bob;
      vnod[s] = 0;
    } else {
      tilt[s] = dir + wrap(tilt[s] - dir);
      settle(tilt, vtilt, s, dir, LABEL_W, step);
      settle(nod, vnod, s, bob, LABEL_W, step);
    }
    this.tiltAt[s] = this.frame;
    this.tiltKey[s] = slots.key[s];
    return tilt[s];
  }

  /** Grows a cardinal label mini-hydra as a recursive base-b tree from a base point. */
  private sprout(s: number, label: number, bx: number, by: number, dir: number, unit: number, fade: number, eye: number, gazeX: number, gazeY: number, bob: number, hollow = 0, depth = 0): void {
    if (label >= FLOOR_KIND) {
      const nodes = floorOf(label);
      if (nodes && depth < MAX_FLOORS) this.floor(s, nodes, bx, by, dir, unit, fade, eye, gazeX, gazeY, bob, hollow, depth);
      return;
    }
    if (this.knots >= MINI_KNOTS || label < 1) return;
    if (depth === 0) {
      this.hatX[s] = bx;
      this.hatY[s] = by;
      this.hatDir[s] = dir;
      this.hatUnit[s] = unit;
      this.hatAt[s] = this.frame;
    }
    const knot = this.miniKnot[this.knots++];
    knot.visible = true;
    knot.alpha = fade;
    knot.tint = hollow > 0.45 ? this.bgTint : this.neckTint[s];
    knot.position.set(bx, by);
    knot.scale.set((SPROUT_KNOT * unit) / DISC_RADIUS);

    const base = this.labelBase;
    const children: number[] = [];
    if (label < base || depth >= MAX_MINI_DEPTH) {
      const n = Math.min(MAX_MINI_FAN, label);
      for (let i = 0; i < n; i++) children.push(0);
    } else {
      let rem = label;
      let maxExp = Math.floor(Math.log(rem + 0.1) / Math.log(base));
      for (let e = maxExp; e >= 1 && rem >= base && children.length < MAX_MINI_FAN; e--) {
        const p = Math.pow(base, e);
        const c = Math.floor((rem + 0.1) / p);
        for (let i = 0; i < c && children.length < MAX_MINI_FAN; i++) children.push(e);
        rem -= c * p;
      }
      for (let i = 0; i < rem && children.length < MAX_MINI_FAN; i++) children.push(0);
    }

    const count = children.length;
    if (count === 0) return;
    const miniTex = hollow > 0.45 ? this.atlas.hollow : this.atlas.body;
    const span = count <= 1 ? 0 : count === 2 ? 0.95 : count === 3 ? 1.5 : Math.min(2.25, SPLAY + (count - 3) * 0.1);
    const baseMini = count <= 2 ? (depth === 0 ? MINI : 0.52) : count === 3 ? 0.48 : Math.max(0.28, 0.52 - 0.028 * count);
    const sc = (baseMini * unit) / HEAD.unit;
    const stagger = count >= 4;

    for (let j = 0; j < count && this.heads < MINI_HEADS; j++) {
      const exp = children[j];
      const a = dir + (count === 1 ? 0 : (j / (count - 1) - 0.5) * span) + (j % 2 === 0 ? 1.2 : -1.2) * bob;
      const fx = Math.sin(a);
      const fy = -Math.cos(a);
      const lenFactor = exp > 0 ? 1.72 : stagger ? (j % 2 === 1 ? 1.98 : 1.28) : count <= 2 ? STEM : 1.48;
      const len = lenFactor * unit;
      const stemLen = hollow > 0.45 ? len * 0.72 : len;
      const hx = bx + fx * len;
      const hy = by + fy * len;
      const i = this.heads++;
      const stem = this.stem[i];
      stem.visible = true;
      stem.alpha = fade;
      stem.tint = this.neckTint[s];
      placeBar(stem, bx, by, a - Math.PI / 2, stemLen, Math.max(0.08, SPROUT_WIDTH * (count >= 4 ? 0.8 : 1)) * unit);

      if (exp > 0) {
        this.mini[i].visible = false;
        this.miniEyes[i].visible = false;
        this.sprout(s, exp, hx, hy, a, unit * 0.72, fade, eye, gazeX, gazeY, bob, hollow, depth + 1);
        continue;
      }

      this.miniHead(s, i, hx, hy, a, sc, fade, eye, gazeX, gazeY, miniTex);
    }
  }

  /** Places mini head i with its eyes at a stem's end. */
  private miniHead(s: number, i: number, hx: number, hy: number, a: number, sc: number, fade: number, eye: number, gazeX: number, gazeY: number, tex: Texture): void {
    const fx = Math.sin(a);
    const fy = -Math.cos(a);
    const mini = this.mini[i];
    mini.visible = true;
    mini.alpha = fade;
    mini.texture = tex;
    mini.tint = this.headTint[s];
    mini.position.set(hx, hy);
    mini.rotation = a;
    mini.scale.set(sc);
    const eyes = this.miniEyes[i];
    const across = gazeX * GAZE_X * sc;
    const along = gazeY * GAZE_Y * sc;
    eyes.visible = true;
    eyes.alpha = fade;
    eyes.tint = this.eyeTint;
    eyes.texture = this.atlas.eyes[eye];
    eyes.position.set(hx - fy * across + fx * along, hy + fx * across + fy * along);
    eyes.rotation = a;
    eyes.scale.set(sc);
  }

  /** Grows a transfinite label as its floor: the mini-hydra of the label's own term, labels on its heads as the next floor. */
  private floor(s: number, nodes: readonly FloorNode[], bx: number, by: number, dir: number, unit: number, fade: number, eye: number, gazeX: number, gazeY: number, bob: number, hollow: number, depth: number): void {
    if (this.knots >= MINI_KNOTS || nodes.length === 0) return;
    const knot = this.miniKnot[this.knots++];
    knot.visible = true;
    knot.alpha = fade;
    knot.tint = hollow > 0.45 ? this.bgTint : this.neckTint[s];
    knot.position.set(bx, by);
    knot.scale.set((SPROUT_KNOT * unit) / DISC_RADIUS);
    const count = Math.min(MAX_MINI_FAN, nodes.length);
    const miniTex = hollow > 0.45 ? this.atlas.hollow : this.atlas.body;
    const span = count <= 1 ? 0 : count === 2 ? 0.95 : count === 3 ? 1.5 : Math.min(2.25, SPLAY + (count - 3) * 0.1);
    const sc = ((count <= 2 ? MINI : Math.max(0.28, 0.52 - 0.028 * count)) * unit) / HEAD.unit;
    for (let j = 0; j < count && this.heads < MINI_HEADS; j++) {
      const node = nodes[j];
      const a = dir + (count === 1 ? 0 : (j / (count - 1) - 0.5) * span) + (j % 2 === 0 ? 1.2 : -1.2) * bob;
      const len = (node.kids.length > 0 ? 1.72 : count <= 2 ? STEM : 1.48) * unit;
      const hx = bx + Math.sin(a) * len;
      const hy = by - Math.cos(a) * len;
      const i = this.heads++;
      const stem = this.stem[i];
      stem.visible = true;
      stem.alpha = fade;
      stem.tint = this.neckTint[s];
      placeBar(stem, bx, by, a - Math.PI / 2, hollow > 0.45 ? len * 0.72 : len, SPROUT_WIDTH * unit);
      if (node.kids.length > 0) {
        this.mini[i].visible = false;
        this.miniEyes[i].visible = false;
        this.floor(s, node.kids, hx, hy, a, unit * 0.72, fade, eye, gazeX, gazeY, bob, hollow, depth);
        continue;
      }
      this.miniHead(s, i, hx, hy, a, sc, fade, eye, gazeX, gazeY, miniTex);
      if (node.label > 0) this.sprout(s, node.label, hx + Math.sin(a) * TIP * sc * HEAD.unit, hy - Math.cos(a) * TIP * sc * HEAD.unit, a, unit * 0.6, fade, eye, gazeX, gazeY, bob, hollow, depth + 1);
    }
  }
}
