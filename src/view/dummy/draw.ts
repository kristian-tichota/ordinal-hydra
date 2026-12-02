import { BitmapText, Container, NineSliceSprite, type Sprite } from "pixi.js";
import { DUMMY_FOLD as F, DUMMY_LOOK as LOOK, DUMMY_MENU, DUMMY_MOTION as M, ROLE, SOLARIZED, VIEW } from "../../config";
import { SpritePen } from "../duel/pen";
import { NEUTRAL } from "../mood";
import { BUST } from "../muster/figure";
import { mix, smooth } from "../num";
import { type HydraAtlas, PILL_RADIUS, RING_RADIUS, type Textures, centered } from "../textures";
import { DummyLayout, knotAt } from "./layout";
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

/** Radius of a label head per sprout unit. */
export const SPROUT_HEAD = 0.82;

/** Writes into out the base x, y and head x, y, angle of label head j; returns the sprout unit. */
export function sproutAt(x: number, y: number, dir: number, r: number, leaf: boolean, label: number, j: number, out: Float64Array): number {
  const tx = Math.sin(dir);
  const ty = -Math.cos(dir);
  const unit = leaf ? r * 1.08 : r * 2.6;
  out[0] = leaf ? x + tx * r * 1.45 : x - ty * r * 1.6;
  out[1] = leaf ? y + ty * r * 1.45 : y + tx * r * 1.6;
  const a = (leaf ? dir : dir + Math.PI / 2) + (label === 1 ? 0 : (j / (label - 1) - 0.5) * SPREAD);
  out[2] = out[0] + Math.sin(a) * 1.65 * unit;
  out[3] = out[1] - Math.cos(a) * 1.65 * unit;
  out[4] = a;
  return unit;
}
const DEPTH_FADE = 0.04;
const DEPTH_FADE_MAX = 0.2;
const BADGES = 48;
const BADGE_SCALE = 0.5;
const BADGE_MIN = 36;
/** Half the width of the narrowest ×n badge on screen. */
export const BADGE_HALF = (BADGE_MIN * BADGE_SCALE) / 2;
const STRAND_BOW = 1.25;
const STRAND_W = 0.36;
/** Length of the stub threads per rod width. */
const STRAND_LEN = 9;
const COUNTS: string[] = [];

/** Returns the copy count text ×n. */
function countText(n: number): string {
  return (COUNTS[n] ??= `×${n}`);
}

/** Draws the dummy: a stiff pastel cloth hydra on a post, with hover marks, rings, and a tag. */
export class DummyDraw extends DummyLayout {
  readonly layer = new Container();
  /** Hover mark of each node: QUIET, COPY, AIM, or VANISH. */
  protected readonly mark = new Uint8Array(VIEW.maxNodes);
  /** Node that shows a ghost head, a ghost label, the aim ring, and the anchor ring; −1 for none. */
  protected ghostAt = -1;
  protected labelAt = -1;
  /** Screen centre of the tag beside the arc, or NaN for its place beside the aimed node. */
  protected tagX = Number.NaN;
  protected tagY = 0;
  /** Unit direction along the arc away from its buttons, for a tag wider than a slot. */
  protected tagUX = 0;
  protected tagUY = 0;
  private readonly at = new Float64Array(5);
  protected labelNext = 0;
  protected aimAt = -1;
  protected anchorAt = -1;
  /** Whether the aimed action is refused. */
  protected refused = false;
  protected readonly pen: SpritePen;
  private readonly skin = new DummySkin();
  private readonly aimRing: Sprite;
  private readonly anchorRing: Sprite;
  private readonly tag = new Container();
  private readonly tagPill: NineSliceSprite;
  private readonly tagText: BitmapText;
  private readonly badges = new Container();
  private readonly pills: NineSliceSprite[] = [];
  private readonly counts: BitmapText[] = [];
  private readonly shownCount = new Int32Array(BADGES);
  /** Copies of each drawn stack still on their way this frame. */
  private readonly pend = new Uint16Array(VIEW.maxNodes);
  /** Point written by orbit. */
  protected ox = 0;
  protected oy = 0;
  private bg: number = SOLARIZED.base3;
  private cloth = 0;
  private rod = 0;
  private seam = 0;
  private eye = 0;
  private dim = 0;
  protected copy = 0;
  protected act: number = SOLARIZED.blue;
  protected tetherAlpha: number = DUMMY_MENU.tetherAlpha.light;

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
    for (let i = 0; i < BADGES; i++) {
      const pill = new NineSliceSprite({ texture: tex.pill, leftWidth: PILL_RADIUS, rightWidth: PILL_RADIUS, topHeight: PILL_RADIUS, bottomHeight: PILL_RADIUS });
      pill.pivot.set(0, PILL_RADIUS);
      pill.scale.set(BADGE_SCALE);
      const text = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 11, fontWeight: "700", fill: 0xffffff } });
      text.anchor.set(0.5);
      pill.visible = text.visible = false;
      this.badges.addChild(pill, text);
      this.pills.push(pill);
      this.counts.push(text);
    }
    this.layer.addChild(this.pen.layer, this.badges, this.anchorRing, this.aimRing, this.tag);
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
    this.tetherAlpha = dark ? DUMMY_MENU.tetherAlpha.dark : DUMMY_MENU.tetherAlpha.light;
    this.cloth = mix(mix(ROLE.hydra, light, P.light), grey, P.grey);
    this.rod = mix(this.cloth, shade, P.rod);
    this.seam = mix(this.cloth, shade, P.seam);
    this.eye = shade;
    this.dim = mix(this.rod, this.bg, 0.6);
    this.copy = mix(mix(SOLARIZED.blue, light, P.light * 0.7), grey, P.grey * 0.5);
    this.tagPill.tint = dark ? SOLARIZED.base2 : SOLARIZED.base02;
    this.tagText.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    for (const p of this.pills) p.tint = this.seam;
    for (const t of this.counts) t.tint = this.bg;
  }

  /** Sets the hover tag text, or hides it when empty. */
  protected setTag(text: string): void {
    this.tag.visible = text !== "";
    if (!this.tag.visible || this.tagText.text === text) return;
    this.tagText.text = text;
    this.tagPill.width = (this.tagText.width + TAG_PAD * 2) / TAG_SCALE;
  }

  protected sx(i: number): number {
    return this.camX.value + this.wx[i] * this.camS.value;
  }

  protected sy(i: number): number {
    return this.camY.value + this.wy[i] * this.camS.value;
  }

  /** Screen radius of a node, for picking and rings. */
  protected reach(i: number): number {
    return (i === 0 ? VIEW.bodyRadius : this.rad[i]) * this.camS.value;
  }

  private tone(c: number, depth: number): number {
    return depth <= 1 ? c : mix(c, this.bg, Math.min(DEPTH_FADE_MAX, DEPTH_FADE * (depth - 1)));
  }

  /** Draws the whole dummy for this frame. */
  protected draw(): void {
    const pen = this.pen;
    const S = this.camS.value;
    const X = this.camX.value;
    const Y = this.camY.value;
    pen.begin();
    const foot = Y + LOOK.post * S;
    pen.bar(X - LOOK.foot * 2.4 * S, foot + LOOK.postWidth * 0.5 * S, X + LOOK.foot * 2.4 * S, foot + LOOK.postWidth * 0.5 * S, 1.6, this.dim, 1);
    rod(pen, X, Y, X, foot, LOOK.postWidth * S, S, this.rod, this.seam, 1);
    rod(pen, X - LOOK.foot * S, foot, X + LOOK.foot * S, foot, LOOK.postWidth * 0.8 * S, S, this.rod, this.seam, 1);
    this.drawGone(true);
    this.drawStacks();
    this.drawRods();
    pen.round(this.skin.body, X, Y, VIEW.bodyRadius * S, this.cloth, 1);
    this.drawNodes();
    this.drawGone(false);
    this.drawGhost();
    this.overlay();
    pen.end();
    this.placeRings();
    this.placeBadges();
  }

  /** Writes into ox, oy the point x, y turned about px, py by an arc of length d. */
  protected orbit(px: number, py: number, x: number, y: number, d: number): void {
    const dx = x - px;
    const dy = y - py;
    const len = Math.sqrt(dx * dx + dy * dy);
    const a = len > 1 ? d / len : 0;
    const c = Math.cos(a);
    const s = Math.sin(a);
    this.ox = px + dx * c - dy * s;
    this.oy = py + dx * s + dy * c;
  }

  /** Draws one shadow copy: a rod from px, py ending in an eyeless head or a knot. */
  protected shadow(px: number, py: number, x: number, y: number, knot: boolean, r: number, S: number, tint: number, alpha: number): void {
    this.pen.bar(px, py, x, y, LOOK.rod * S * 0.85, tint, alpha);
    if (knot) this.peg(x, y, S, tint, alpha);
    else this.head(x, y, this.bearing(px, py, x, y, 0), r, tint, alpha, -1);
  }

  /** Copies drawn node i stands for at this moment: copies still on their way are not counted yet. */
  protected countAt(i: number): number {
    return this.run[i] - this.pend[i];
  }

  /** Draws the shadows behind each stacked front copy and the copies on their way to a stack. */
  private drawStacks(): void {
    const { buf, drawn, pend } = this;
    const S = this.camS.value;
    pend.fill(0, 0, buf.count);
    for (let f = 0; f < this.flyers; f++) if (this.clock < this.flyAt[f] + M.unroll) pend[this.flyTo[f]]++;
    for (let i = 1; i < buf.count; i++) {
      const n = Math.min(F.shadows, this.countAt(i) - 1);
      if (n < 1 || drawn[i] <= 0) continue;
      const p = buf.parent[i];
      const px = this.sx(p);
      const py = this.sy(p);
      const tint = this.tone(this.cloth, buf.depth[i] + 1);
      const fade = this.mark[i] === VANISH && i !== this.aimAt ? 0.4 : 1;
      const s = S * this.sc[i];
      for (let k = n; k >= 1; k--) {
        this.orbit(px, py, this.sx(i), this.sy(i), k * F.step * s);
        this.shadow(px, py, this.ox, this.oy, knotAt(buf, i), this.rad[i] * S * LOOK.head, s, tint, F.shadowAlpha[k - 1] * fade);
      }
    }
    for (let f = 0; f < this.flyers; f++) {
      const t = this.clock - this.flyAt[f];
      if (t < 0 || t >= M.unroll) continue;
      const e = smooth(t / M.unroll);
      const to = this.flyTo[f];
      const p = buf.parent[to];
      const px = this.sx(p);
      const py = this.sy(p);
      const stub = buf.stub[to] === 1;
      const s = S * this.sc[to];
      if (stub) {
        this.ox = this.sx(to);
        this.oy = this.sy(to);
      } else this.orbit(px, py, this.sx(to), this.sy(to), this.flySlot[f] * F.step * s);
      const from = this.flyFrom[f];
      const x = this.sx(from) + (this.ox - this.sx(from)) * e;
      const y = this.sy(from) + (this.oy - this.sy(from)) * e;
      const end = stub ? 0 : F.shadowAlpha[this.flySlot[f] - 1];
      const tint = mix(this.copy, this.tone(this.cloth, buf.depth[to] + 1), e);
      this.shadow(px, py, x, y, knotAt(buf, to), this.rad[to] * S * LOOK.head, s, tint, 1 + (end - 1) * e);
    }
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
      const w = LOOK.rod * (buf.depth[i] === 1 ? 1.2 : 1) * S * this.sc[i];
      rod(pen, this.sx(p), this.sy(p), this.sx(i), this.sy(i), w, S, tint, mix(this.seam, tint, m === QUIET ? 0 : 0.5), alpha);
      if (buf.stub[i]) this.strands(this.sx(p), this.sy(p), this.sx(i), this.sy(i), w, alpha);
    }
  }

  /** Draws the two threads that bow beside the rod of a folded branch. */
  private strands(x0: number, y0: number, x1: number, y1: number, w: number, alpha: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;
    const bow = w * STRAND_BOW;
    const nx = (-dy / len) * bow;
    const ny = (dx / len) * bow;
    const t = Math.max(1, w * STRAND_W);
    const tint = this.tone(this.rod, 2);
    const u1 = 0.9;
    const u0 = Math.max(0.5, u1 - (w * STRAND_LEN) / len);
    const ua = u0 + (u1 - u0) * 0.3;
    const ub = u0 + (u1 - u0) * 0.7;
    for (let side = -1; side <= 1; side += 2) {
      const ax = x0 + dx * ua + nx * side;
      const ay = y0 + dy * ua + ny * side;
      const bx = x0 + dx * ub + nx * side;
      const by = y0 + dy * ub + ny * side;
      this.pen.bar(x0 + dx * u0, y0 + dy * u0, ax, ay, t, tint, alpha);
      this.pen.bar(ax, ay, bx, by, t, tint, alpha);
      this.pen.bar(bx, by, x0 + dx * u1, y0 + dy * u1, t, tint, alpha);
    }
  }

  /** Returns the offset right and up from node i to its ×n badge's inner edge. */
  protected badgeOff(i: number): number {
    return knotAt(this.buf, i) ? LOOK.peg * this.camS.value * this.sc[i] * 1.6 : this.rad[i] * this.camS.value * 0.95;
  }

  /** Places a ×n badge beside every drawn stack, counting copies as they land. */
  private placeBadges(): void {
    const { buf, drawn } = this;
    let used = 0;
    for (let i = 1; i < buf.count && used < BADGES; i++) {
      const n = this.countAt(i);
      if (n <= F.shadows || drawn[i] <= 0) continue;
      const b = used++;
      const pill = this.pills[b];
      const text = this.counts[b];
      if (this.shownCount[b] !== n) {
        this.shownCount[b] = n;
        text.text = countText(n);
        pill.width = Math.max(BADGE_MIN, 2 * text.width + 18);
        pill.pivot.x = pill.width / 2;
      }
      const off = this.badgeOff(i);
      const x = this.sx(i) + off + pill.width * BADGE_SCALE * 0.5;
      const y = this.sy(i) - off;
      pill.position.set(x, y);
      text.position.set(x, y);
      pill.visible = text.visible = true;
    }
    for (let b = used; b < BADGES; b++) this.pills[b].visible = this.counts[b].visible = false;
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
      const r = this.rad[i] * S * grown[i] * LOOK.head;
      const leaf = !knotAt(buf, i);
      if (leaf && !this.knotted[i]) this.head(x, y, dir, r, tint, alpha, NEUTRAL);
      else this.peg(x, y, S * this.sc[i], tint, alpha);
      const label = i === this.labelAt ? this.labelNext : buf.kind[i];
      const ghost = i === this.labelAt;
      const asHead = leaf && !this.knotted[i];
      const lr = asHead ? this.rad[i] * grown[i] : this.knotted[i] ? VIEW.knotRadius * this.sc[i] : this.rad[i];
      if (label > 0 || (ghost && buf.kind[i] > 0)) this.sprout(x, y, dir, lr * S, asHead, ghost && label === 0 ? buf.kind[i] : label, ghost ? this.act : tint, ghost && label === 0 ? 0.3 : alpha);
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
        const w = LOOK.rod * S * this.gScale[j];
        if (!this.gFall[j]) rod(pen, qx, qy, x, y, w, S, this.rod, this.seam, a);
        else {
          const k = smooth(this.clock / (M.fall * 0.6));
          const ex = X + this.g0x[j] * S;
          const ey = Y + this.g0y[j] * S;
          if (k < 0.98) rod(pen, qx, qy, ex + (qx - ex) * k, ey + (qy - ey) * k, w, S, this.rod, this.seam, 1);
        }
        continue;
      }
      const dir = this.bearing(qx, qy, X + this.g0x[j] * S, Y + this.g0y[j] * S, 0) + (this.gFall[j] ? (1 - a) * 0.9 : 0);
      const r = this.gRadius[j] * S * LOOK.head;
      if (this.gLeaf[j]) this.head(x, y, dir, r, this.cloth, a, NEUTRAL);
      else this.peg(x, y, S * this.gScale[j], this.rod, a);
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
    const from = (i === 0 ? VIEW.bodyRadius : knotAt(this.buf, i) ? LOOK.peg : VIEW.headRadius) * S;
    const len = LOOK.ghost * S;
    const bx = x + Math.sin(dir) * from;
    const by = y - Math.cos(dir) * from;
    const hx = x + Math.sin(dir) * (from + len);
    const hy = y - Math.cos(dir) * (from + len);
    this.pen.bar(bx, by, hx, hy, LOOK.rod * S, this.copy, 0.5);
    this.head(hx, hy, dir, VIEW.headRadius * S * LOOK.head, this.copy, 0.6, -1);
  }

  /** Draws over the dummy before the rings; layers above fill it in. */
  protected overlay(): void {}

  /** Returns the bearing of a rod, clockwise from up; rest is used for a rod of no length. */
  protected bearing(x0: number, y0: number, x1: number, y1: number, rest: number): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    return dx * dx + dy * dy < 0.25 ? rest : Math.atan2(dx, -dy);
  }

  /** Draws a head of the dummy's skin with the hydra's slit eyes, or without eyes when look is −1. */
  protected head(x: number, y: number, dir: number, r: number, tint: number, alpha: number, look: number): void {
    const angle = Math.PI / 2 - dir;
    this.pen.face(this.skin.head, x, y, angle, BUST * r, tint, alpha);
    if (look >= 0) this.pen.eyes(x, y, angle, BUST * r, look, this.eye, alpha * LOOK.eyeAlpha);
  }

  /** Draws a knot as a button. */
  protected peg(x: number, y: number, S: number, tint: number, alpha: number): void {
    this.pen.dot(x, y, LOOK.peg * S, tint, alpha);
    this.pen.dot(x, y, LOOK.pin * S, this.seam, alpha);
  }

  /** Draws a label as a mini-hydra of label heads, from a head tip or beside a knot. */
  protected sprout(x: number, y: number, dir: number, r: number, leaf: boolean, label: number, tint: number, alpha: number, look = NEUTRAL): void {
    const at = this.at;
    const unit = sproutAt(x, y, dir, r, leaf, label, 0, at);
    this.pen.dot(at[0]!, at[1]!, 0.28 * unit, tint, alpha);
    for (let j = 0; j < label; j++) {
      sproutAt(x, y, dir, r, leaf, label, j, at);
      this.pen.bar(at[0]!, at[1]!, at[2]!, at[3]!, Math.max(1.6, 0.26 * unit), tint, alpha);
      this.head(at[2]!, at[3]!, at[4]!, SPROUT_HEAD * unit, tint, alpha, look);
    }
  }

  protected aimRadius(i: number, size = 1): number {
    const r = knotAt(this.buf, i) && i > 0 ? LOOK.peg * this.camS.value * this.sc[i] * 1.5 : this.reach(i) * size;
    return r + RING_PAD;
  }

  private placeRings(): void {
    const tint = this.refused ? this.dim : this.act;
    this.ring(this.aimRing, this.aimAt, 1, tint);
    this.ring(this.anchorRing, this.anchorAt, 0.7, tint);
    if (this.aimAt < 0 || !this.tag.visible) return;
    const r = this.reach(this.aimAt) + RING_PAD;
    if (Number.isNaN(this.tagX)) this.tag.position.set(this.sx(this.aimAt) + r * 0.75, this.sy(this.aimAt) - r * 0.95);
    else {
      const w = this.tagPill.width * TAG_SCALE;
      const push = Math.max(0, w / 2 - DUMMY_MENU.size / 2);
      this.tag.position.set(this.tagX + this.tagUX * push - w / 2, this.tagY + this.tagUY * push);
    }
  }

  private ring(s: Sprite, i: number, size: number, tint: number): void {
    s.visible = i >= 0 && this.drawn[i] > 0;
    if (!s.visible) return;
    s.position.set(this.sx(i), this.sy(i));
    s.scale.set(this.aimRadius(i, size) / RING_RADIUS);
    s.tint = tint;
  }
}
