import { BitmapText, Container, NineSliceSprite, type Sprite } from "pixi.js";
import { DUMMY_LOOK as LOOK, DUMMY_MOTION as M, ROLE, SOLARIZED, VIEW } from "../../config";
import { SpritePen } from "../duel/pen";
import { BLINK, NEUTRAL } from "../mood";
import { BUST } from "../muster/figure";
import { mix, smooth } from "../num";
import { type HydraAtlas, PILL_RADIUS, RING_RADIUS, type Textures, centered } from "../textures";
import { DummyLayout } from "./layout";
import { DummySkin, rod } from "./skin";

export const QUIET = 0;
export const COPY = 1;
export const AIM = 2;
export const VANISH = 3;

const SPRITES = 6000;
const TAG_SCALE = 0.62;
const TAG_PAD = 7;
const RING_PAD = 6;
const SPREAD = 1.85;
const DEPTH_FADE = 0.04;
const DEPTH_FADE_MAX = 0.2;
const HASH = 0x9e3779b1;
const UNIT = 4294967296;

/** Draws the dummy: a stiff pastel hydra of cloth or wood on a post, with hover marks, rings, and a tag. */
export class DummyDraw extends DummyLayout {
  readonly layer = new Container();
  /** Texture of the dummy: STITCH, BURLAP, or GRAIN. */
  skin: number = LOOK.skin;
  /** Hover mark of each node: QUIET, COPY, AIM, or VANISH. */
  protected readonly mark = new Uint8Array(VIEW.maxNodes);
  /** Node that shows a ghost head, a ghost label, the aim ring, and the anchor ring; −1 for none. */
  protected ghostAt = -1;
  protected labelAt = -1;
  protected labelNext = 0;
  protected aimAt = -1;
  protected anchorAt = -1;
  /** Whether the aimed action is refused. */
  protected refused = false;
  private readonly pen: SpritePen;
  private readonly skins = new DummySkin();
  private time = 0;
  private readonly aimRing: Sprite;
  private readonly anchorRing: Sprite;
  private readonly tag = new Container();
  private readonly tagPill: NineSliceSprite;
  private readonly tagText: BitmapText;
  private bg: number = SOLARIZED.base3;
  private cloth = 0;
  private rod = 0;
  private seam = 0;
  private eye = 0;
  private dim = 0;
  private copy = 0;
  private act: number = SOLARIZED.blue;

  constructor(tex: Textures, atlas: HydraAtlas) {
    super();
    this.pen = new SpritePen(tex, atlas, SPRITES);
    this.aimRing = centered(tex.ring);
    this.anchorRing = centered(tex.ring);
    this.tagPill = new NineSliceSprite({ texture: tex.pill, leftWidth: PILL_RADIUS, rightWidth: PILL_RADIUS, topHeight: PILL_RADIUS, bottomHeight: PILL_RADIUS });
    this.tagPill.pivot.set(0, PILL_RADIUS);
    this.tagPill.scale.set(TAG_SCALE);
    this.tagText = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 13, fontWeight: "800", fill: 0xffffff } });
    this.tagText.anchor.set(0, 0.5);
    this.tagText.position.set(TAG_PAD, 0);
    this.tag.addChild(this.tagPill, this.tagText);
    this.tag.visible = false;
    this.layer.addChild(this.pen.layer, this.anchorRing, this.aimRing, this.tag);
    this.layer.visible = false;
    this.setTheme(false);
  }

  /** Pastel tints: the hydra and action hues lightened toward the theme's light tone and greyed. */
  setTheme(dark: boolean): void {
    const P = dark ? LOOK.pastelDark : LOOK.pastelLight;
    const light = dark ? SOLARIZED.base1 : SOLARIZED.base3;
    const grey = dark ? SOLARIZED.base0 : SOLARIZED.base1;
    const shade = dark ? SOLARIZED.base03 : SOLARIZED.base02;
    this.bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.cloth = mix(mix(ROLE.hydra, light, P.light), grey, P.grey);
    this.rod = mix(this.cloth, shade, P.rod);
    this.seam = mix(this.cloth, shade, P.seam);
    this.eye = shade;
    this.dim = mix(this.rod, this.bg, 0.6);
    this.copy = mix(mix(SOLARIZED.blue, light, P.light * 0.7), grey, P.grey * 0.5);
    this.tagPill.tint = dark ? SOLARIZED.base2 : SOLARIZED.base02;
    this.tagText.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
  }

  /** Sets the hover tag text, or hides it when empty. */
  protected setTag(text: string): void {
    this.tag.visible = text !== "";
    if (!this.tag.visible || this.tagText.text === text) return;
    this.tagText.text = text;
    this.tagPill.width = (this.tagText.width + TAG_PAD * 2) / TAG_SCALE;
  }

  protected sx(i: number): number {
    return this.camX.value + this.px[i] * this.camS.value;
  }

  protected sy(i: number): number {
    return this.camY.value + this.py[i] * this.camS.value;
  }

  /** Screen radius of a node, for picking and rings. */
  protected reach(i: number): number {
    return (i === 0 ? VIEW.bodyRadius : this.buf.radius[i]) * this.camS.value;
  }

  private tone(c: number, depth: number): number {
    return depth <= 1 ? c : mix(c, this.bg, Math.min(DEPTH_FADE_MAX, DEPTH_FADE * (depth - 1)));
  }

  /** Returns the eyes of the head of an id: open, or shut for a slow blink every few seconds. */
  private look(id: number): number {
    const h = (Math.imul(id + 11, HASH) >>> 0) / UNIT;
    const period = LOOK.blinkEvery + h * LOOK.blinkSpread;
    return (this.time + h * period) % period < LOOK.blinkHold ? BLINK : NEUTRAL;
  }

  /** Draws the whole dummy at a running time in seconds. */
  protected draw(time: number): void {
    this.time = time;
    const pen = this.pen;
    const S = this.camS.value;
    const X = this.camX.value;
    const Y = this.camY.value;
    pen.begin();
    const foot = Y + LOOK.post * S;
    pen.bar(X - LOOK.foot * 2.4 * S, foot + LOOK.postWidth * 0.5 * S, X + LOOK.foot * 2.4 * S, foot + LOOK.postWidth * 0.5 * S, 1.6, this.dim, 1);
    rod(pen, this.skin, X, Y, X, foot, LOOK.postWidth * S, S, this.rod, this.seam, 1);
    rod(pen, this.skin, X - LOOK.foot * S, foot, X + LOOK.foot * S, foot, LOOK.postWidth * 0.8 * S, S, this.rod, this.seam, 1);
    this.drawGone(true);
    this.drawRods();
    pen.round(this.skins.bodies[this.skin]!, X, Y, VIEW.bodyRadius * S, this.cloth, 1);
    this.drawNodes();
    this.drawGone(false);
    this.drawGhost();
    pen.end();
    this.placeRings();
  }

  private drawRods(): void {
    const { buf, drawn, mark, pen } = this;
    const S = this.camS.value;
    for (let i = 1; i < buf.count; i++) {
      if (drawn[i] <= 0) continue;
      const p = buf.parent[i];
      const m = mark[i];
      const tint = m === COPY ? this.copy : mix(this.tone(this.rod, buf.depth[i]), this.copy, this.fresh[i]);
      const alpha = m === VANISH ? 0.32 : m === AIM ? 0.55 : 1;
      const w = LOOK.rod * (buf.depth[i] === 1 ? 1.2 : 1) * S;
      rod(pen, this.skin, this.sx(p), this.sy(p), this.sx(i), this.sy(i), w, S, tint, mix(this.seam, tint, m === QUIET ? 0 : 0.5), alpha);
    }
  }

  private drawNodes(): void {
    const { buf, drawn, mark, grown } = this;
    const S = this.camS.value;
    for (let i = 1; i < buf.count; i++) {
      if (drawn[i] <= 0) continue;
      const p = buf.parent[i];
      const x = this.sx(i);
      const y = this.sy(i);
      const m = mark[i];
      const alpha = m === VANISH ? 0.32 : m === AIM && buf.kids[i] === 0 ? 0.55 : 1;
      const tint = m === COPY ? this.copy : mix(this.tone(this.cloth, buf.depth[i]), this.copy, this.fresh[i]);
      const dir = this.bearing(this.sx(p), this.sy(p), x, y, buf.angle[i]);
      const r = buf.radius[i] * S * grown[i] * LOOK.head;
      if (buf.kids[i] === 0 && !this.knotted[i]) this.head(x, y, dir, r, tint, alpha, this.look(this.ids[i]));
      else this.peg(x, y, S, tint, alpha);
      const label = i === this.labelAt ? this.labelNext : buf.kind[i];
      const ghost = i === this.labelAt;
      if (label > 0 || (ghost && buf.kind[i] > 0)) this.sprout(x, y, dir, buf.radius[i] * S, buf.kids[i] === 0, ghost && label === 0 ? buf.kind[i] : label, ghost ? this.act : tint, ghost && label === 0 ? 0.3 : alpha);
    }
  }

  /** Draws the nodes that left: falling heads and pruned or spent branches shrinking away. */
  private drawGone(rods: boolean): void {
    const { pen } = this;
    const S = this.camS.value;
    const X = this.camX.value;
    const Y = this.camY.value;
    for (let j = 0; j < this.gone; j++) {
      const a = this.gAlpha[j];
      if (a <= 0.01) continue;
      const x = X + this.gx[j] * S;
      const y = Y + this.gy[j] * S;
      const up = this.gUp[j];
      const live = this.gLive[j];
      const qx = up >= 0 ? X + this.gx[up] * S : live >= 0 ? this.sx(live) : X;
      const qy = up >= 0 ? Y + this.gy[up] * S : live >= 0 ? this.sy(live) : Y;
      if (rods) {
        if (!this.gFall[j]) rod(pen, this.skin, qx, qy, x, y, LOOK.rod * S, S, this.rod, this.seam, a);
        else {
          const k = smooth(this.clock / (M.fall * 0.6));
          const ex = X + this.g0x[j] * S;
          const ey = Y + this.g0y[j] * S;
          if (k < 0.98) rod(pen, this.skin, qx, qy, ex + (qx - ex) * k, ey + (qy - ey) * k, LOOK.rod * S, S, this.rod, this.seam, 1);
        }
        continue;
      }
      const dir = this.bearing(qx, qy, X + this.g0x[j] * S, Y + this.g0y[j] * S, 0) + (this.gFall[j] ? (1 - a) * 0.9 : 0);
      const r = this.gRadius[j] * S * LOOK.head;
      if (this.gLeaf[j]) this.head(x, y, dir, r, this.cloth, a, NEUTRAL);
      else this.peg(x, y, S, this.rod, a);
      if (this.gLabel[j] > 0) this.sprout(x, y, dir, r, this.gLeaf[j] === 1, this.gLabel[j], this.cloth, a);
    }
  }

  /** Draws the head a grow would add, in the action colour. */
  private drawGhost(): void {
    const i = this.ghostAt;
    if (i < 0 || this.refused) return;
    const S = this.camS.value;
    const x = this.sx(i);
    const y = this.sy(i);
    const dir = i === 0 ? 0 : this.bearing(this.sx(this.buf.parent[i]), this.sy(this.buf.parent[i]), x, y, this.buf.angle[i]);
    const from = (i === 0 ? VIEW.bodyRadius : this.buf.kids[i] === 0 ? VIEW.headRadius : LOOK.peg) * S;
    const len = LOOK.ghost * S;
    const bx = x + Math.sin(dir) * from;
    const by = y - Math.cos(dir) * from;
    const hx = x + Math.sin(dir) * (from + len);
    const hy = y - Math.cos(dir) * (from + len);
    this.pen.bar(bx, by, hx, hy, LOOK.rod * S, this.copy, 0.5);
    this.head(hx, hy, dir, VIEW.headRadius * S * LOOK.head, this.copy, 0.6, -1);
  }

  /** Returns the bearing of a rod, clockwise from up; rest is used for a rod of no length. */
  private bearing(x0: number, y0: number, x1: number, y1: number, rest: number): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    return dx * dx + dy * dy < 0.25 ? rest : Math.atan2(dx, -dy);
  }

  /** Draws a head of the dummy's skin with the hydra's slit eyes, or without eyes when look is −1. */
  private head(x: number, y: number, dir: number, r: number, tint: number, alpha: number, look: number): void {
    const angle = Math.PI / 2 - dir;
    this.pen.face(this.skins.heads[this.skin]!, x, y, angle, BUST * r, tint, alpha);
    if (look >= 0) this.pen.eyes(x, y, angle, BUST * r, look, this.eye, alpha * LOOK.eyeAlpha);
  }

  /** Draws a knot as a button. */
  private peg(x: number, y: number, S: number, tint: number, alpha: number): void {
    this.pen.dot(x, y, LOOK.peg * S, tint, alpha);
    this.pen.dot(x, y, LOOK.pin * S, this.seam, alpha);
  }

  /** Draws a label as a mini-hydra of label heads, from a head tip or beside a knot. */
  private sprout(x: number, y: number, dir: number, r: number, leaf: boolean, label: number, tint: number, alpha: number): void {
    const tx = Math.sin(dir);
    const ty = -Math.cos(dir);
    const unit = leaf ? r * 1.08 : r * 2.6;
    const bx = leaf ? x + tx * r * 1.45 : x - ty * r * 1.6;
    const by = leaf ? y + ty * r * 1.45 : y + tx * r * 1.6;
    const base = leaf ? dir : dir + Math.PI / 2;
    const len = 1.65 * unit;
    this.pen.dot(bx, by, 0.28 * unit, tint, alpha);
    for (let j = 0; j < label; j++) {
      const a = base + (label === 1 ? 0 : (j / (label - 1) - 0.5) * SPREAD);
      const hx = bx + Math.sin(a) * len;
      const hy = by - Math.cos(a) * len;
      this.pen.bar(bx, by, hx, hy, Math.max(1.6, 0.26 * unit), tint, alpha);
      this.head(hx, hy, a, 0.82 * unit, tint, alpha, NEUTRAL);
    }
  }

  private placeRings(): void {
    const tint = this.refused ? this.dim : this.act;
    this.ring(this.aimRing, this.aimAt, 1, tint);
    this.ring(this.anchorRing, this.anchorAt, 0.7, tint);
    if (this.aimAt < 0 || !this.tag.visible) return;
    const r = this.reach(this.aimAt) + RING_PAD;
    this.tag.position.set(this.sx(this.aimAt) + r * 0.75, this.sy(this.aimAt) - r * 0.95);
  }

  private ring(s: Sprite, i: number, size: number, tint: number): void {
    s.visible = i >= 0 && this.drawn[i] > 0;
    if (!s.visible) return;
    const r = this.buf.kids[i] > 0 && i > 0 ? LOOK.peg * this.camS.value * 1.5 : this.reach(i) * size;
    s.position.set(this.sx(i), this.sy(i));
    s.scale.set((r + RING_PAD) / RING_RADIUS);
    s.tint = tint;
  }
}
