import { type Ord, ZERO, cmp } from "../../math/ordinal";
import { clamp, smooth, smoother } from "../ease";
import { FrondLayout } from "./layout";
import { AEGIS_GAP, AEGIS_MIN, AEGIS_PAD, AEGIS_SPAN, AEGIS_STEPS, AEGIS_W, BEAD, BG, BODY, CLEAR, CORE, CROWN_DETAIL, CROWN_FOLD, CROWN_HEAD, CROWN_HEADS, CUT, DEG, DEPTHS, DETAIL, FALL_SPIN, FALL_X, FALL_Y, FLY, FOE, GROW_FROM, HEAD, HEAD_MIN, HEAD_SIZE, HELD, INNER, KNOT, MOVE, NECK, NECK_W, QUEUE, ROOT_FOLD, RUNS, RUSH, RUSH_FROM, RUSH_IN, RUSH_OPEN, RUSH_TO, SHOWN, SLASH_ARC, SLASH_R, SLASH_SEGS, SLASH_W, STALK, STALK_W, STEM, STEMS, STEM_W, SWEEP, SWIPE_S, SWIPE_SIZE, TINY, TRUNK, TRUNK_W, WAITING, WAIT_A0, WAIT_LEN, WAIT_SCALE, WAIT_SPAN, WATER, WILT_CLOSE, WILT_LAG, WILT_SHRINK } from "./consts";
import { depthOf, hasStems, height } from "./runs";

/** Draws the necks, crowns, base stems, blade, and band of a frond hydra. */
export class FrondDraw extends FrondLayout {
  /** Draws the stems that wait behind the Spire stem, and the stem while it stands. */
  protected drawBase(t: number): void {
    const pen = this.pen;
    const B = this.scale;
    const show = (this.lift ? 1 : this.stand) * (this.kind === CLEAR ? 1 - smooth((t - 0.1) / 0.7) : 1);
    const run = smooth((t - this.hit) / (0.92 - this.hit));
    const hadB = Math.min(this.waitB, WAITING);
    const hadA = Math.min(this.waitA, WAITING);
    const keep = this.waitA < this.waitB ? hadB + (hadA - hadB) * run : hadB;
    const far = this.waitB > WAITING ? 1 : this.waitA > WAITING ? run : 0;
    if (show > 0.01) {
      for (let u = Math.ceil(keep) - 1; u >= 0; u--) this.waiting(u, 1, show * clamp(keep - u, 0, 1) * (1 - far * clamp((u - WAITING + 5) / 4, 0, 1)));
      const fresh = this.waitNew && this.waitA > this.waitB ? (hadA > hadB ? hadA - hadB : FLY) : 0;
      for (let i = fresh - 1; i >= 0 && t > this.hit; i--) {
        const p = smooth((run - (0.3 * i) / fresh) / 0.7);
        if (p > 0.01) this.waiting(hadA > hadB ? hadB + i : i, p, show * (hadA > hadB ? clamp(p * 3, 0, 1) : Math.sin(p * Math.PI)));
      }
    }
    if (!this.lift) return;
    if (this.stand > 0.02) pen.line(this.x, this.y, this.ox, this.oy, NECK_W * TRUNK_W * B, NECK, 0, this.stand, 0);
    pen.disc(this.x, this.y, BODY * B, NECK, 0, 1, 0);
    pen.disc(this.x, this.y, CORE * B * this.heart, HEAD, 0, 1, 2);
  }

  /** Draws the waiting stem at place u, share p of the way from the Spire stem to its place. */
  private waiting(u: number, p: number, alpha: number): void {
    const q = QUEUE ** u;
    const a = Math.PI / 2 + ((WAIT_A0 + WAIT_SPAN * (1 - q)) * DEG - Math.PI / 2) * p;
    const len = TRUNK * (1 + (WAIT_LEN * (0.55 + 0.45 * q) - 1) * p);
    this.drawMiniSpire(this.waitExp, a, len, 0.9 + (WAIT_SCALE * q - 0.9) * p, alpha);
  }

  /** Draws one compact sibling Spire silhouette at angle a and frond length len. */
  private drawMiniSpire(exp: Ord, a: number, len: number, sc: number, alpha: number): void {
    if (alpha <= 0.01 || len < 4 || sc < 0.04) return;
    const pen = this.pen;
    const B = this.scale;
    const ang = a + this.sway(a, sc);
    const l = len * B;
    const kx = this.x + Math.cos(ang) * l;
    const ky = this.y - Math.sin(ang) * l;
    const fade = clamp((1 - sc) * 1.1, 0, 1);
    pen.line(this.x, this.y, kx, ky, Math.max(0.8, NECK_W * B * sc ** 0.85), NECK, fade, alpha, 0);
    const buds = Math.min(4, Math.max(1, exp.length));
    const deep = depthOf(exp) >= 2;
    const span = buds > 1 ? 0.82 : 0;
    const twig = 22 * B * sc;
    const hs = 10.5 * B * sc;
    for (let j = 0; j < buds; j++) {
      const off = buds === 1 ? 0 : -span / 2 + (span * j) / (buds - 1);
      const ta = ang + off;
      const tx = kx + Math.cos(ta) * twig;
      const ty = ky - Math.sin(ta) * twig;
      pen.line(kx, ky, tx, ty, Math.max(0.6, 2.4 * B * sc), NECK, fade, alpha, 1);
      if (deep && j === buds - 1) {
        pen.disc(tx, ty, Math.max(1, 2.5 * B * sc), NECK, fade, alpha, 2);
        const hx = tx + Math.cos(ta + 0.18) * twig * 0.55;
        const hy = ty - Math.sin(ta + 0.18) * twig * 0.55;
        pen.line(tx, ty, hx, hy, Math.max(0.5, 1.8 * B * sc), NECK, fade, alpha, 2);
        pen.head(hx, hy, ta + 0.18, hs * 0.82, fade, alpha, 2);
      } else {
        pen.head(tx, ty, ta, hs, fade, alpha, 1);
      }
    }
    const kr = Math.max(1.2, KNOT * 0.85 * B * sc);
    pen.disc(kx, ky, kr, NECK, fade, alpha, 0);
    if (deep && kr > 2.2) pen.disc(kx, ky, kr * 0.42, BG, 0, alpha);
  }

  /** Draws one arc per beat, or one glide across a group sweep. */
  protected drawSlash(t: number): void {
    const kind = this.kind;
    const hold = this.hold;
    if (kind === SWEEP && this.tipCount > 1) {
      const env = clamp(t / 0.1, 0, 1) * clamp((0.96 - t) / 0.14, 0, 1) * (1 - hold);
      if (env > 0.01) this.drawMultiSweep(t, env);
      if (hold > 0.01) this.drawCrescent(this.ax, this.ay, this.aa, this.as, 0.5, HELD * hold);
      return;
    }
    const p = 0.5 + (this.swing(t) - 0.5) * (1 - hold);
    const size = kind >= SWEEP ? 1 + (SWIPE_SIZE - 1) * (1 - hold) : 1;
    if (p > 0 && p < 1) this.drawCrescent(this.ax, this.ay, this.aa, this.as * size, p, 1 - (1 - HELD) * hold);
  }

  /** Returns the share of the swing done at beat share t. */
  private swing(t: number): number {
    const kind = this.kind;
    if (kind >= CUT && kind <= MOVE) return clamp((t - (this.hit - 0.16)) / 0.38, 0, 1);
    if (kind !== RUSH) return clamp((t * this.dur) / SWIPE_S, 0, 1);
    const from = this.rushVast ? RUSH_OPEN : RUSH_FROM;
    const lead = SWIPE_S / 2 / this.dur;
    if (t < from + lead) return RUSH_IN * smooth((t - from) / lead);
    if (t > RUSH_TO - lead) return 1 - RUSH_IN * (1 - smooth((t - RUSH_TO + lead) / lead));
    return RUSH_IN + ((1 - 2 * RUSH_IN) * (t - from - lead)) / (RUSH_TO - from - 2 * lead);
  }

  /** Draws one tapered curved arc sweeping smoothly across (cx, cy) perpendicular to ang. */
  private drawCrescent(cx: number, cy: number, ang: number, sc: number, p: number, gain: number): void {
    const alpha = Math.sin(p * Math.PI) ** 0.72 * 0.92 * gain;
    if (alpha <= 0.01) return;
    const S = this.os;
    const r = SLASH_R * S * sc;
    const back = r * 0.85 + 4 * S * sc;
    const ox = cx - Math.cos(ang) * back;
    const oy = cy + Math.sin(ang) * back;
    const lead = 1 - (1 - p) * (1 - p);
    const tail = p * p;
    const a0 = ang + (-SLASH_ARC + 2 * SLASH_ARC * tail);
    const a1 = ang + (-SLASH_ARC + 2 * SLASH_ARC * lead);
    if (Math.abs(a1 - a0) < 0.02) return;
    const wMax = SLASH_W * S * clamp(sc, 0.6, 1.1) + 0.6;
    let px = ox + Math.cos(a0) * r;
    let py = oy - Math.sin(a0) * r;
    for (let i = 1; i <= SLASH_SEGS; i++) {
      const f = i / SLASH_SEGS;
      const a = a0 + (a1 - a0) * f;
      const qx = ox + Math.cos(a) * r;
      const qy = oy - Math.sin(a) * r;
      const w = wMax * (0.28 + 0.72 * Math.sin(((i - 0.5) / SLASH_SEGS) * Math.PI));
      this.pen.stroke(px, py, qx, qy, w, FOE, alpha);
      px = qx;
      py = qy;
    }
  }

  /** Draws one continuous curved glide interpolating smoothly across multiple draining runs. */
  private drawMultiSweep(t: number, env: number): void {
    const n = this.tipCount;
    const progress = clamp((t - 0.06) / 0.86, 0, 1);
    const headF = smooth(progress) * (n - 1);
    const span = Math.min(1.25, Math.max(0.45, (n - 1) * 0.48));
    const tailF = Math.max(0, headF - span);
    const S = this.os;
    const wMax = SLASH_W * S + 0.8;
    const sampleX = (f: number): number => {
      const i0 = Math.floor(f);
      const i1 = Math.min(n - 1, i0 + 1);
      return this.tipX[i0] + (this.tipX[i1] - this.tipX[i0]) * smooth(f - i0);
    };
    const sampleY = (f: number): number => {
      const i0 = Math.floor(f);
      const i1 = Math.min(n - 1, i0 + 1);
      return this.tipY[i0] + (this.tipY[i1] - this.tipY[i0]) * smooth(f - i0);
    };
    const leadX = sampleX(headF);
    const leadY = sampleY(headF);
    if (headF - tailF <= 0.04) {
      this.drawCrescent(leadX, leadY, this.ta, this.ts, clamp(progress * 2.5, 0.1, 0.9), env * 0.88);
      return;
    }
    let px = sampleX(tailF);
    let py = sampleY(tailF);
    for (let i = 1; i <= SLASH_SEGS; i++) {
      const frac = i / SLASH_SEGS;
      const f = tailF + (headF - tailF) * frac;
      const qx = sampleX(f);
      const qy = sampleY(f);
      const taper = Math.sin(frac * Math.PI * 0.85);
      this.pen.stroke(px, py, qx, qy, wMax * (0.28 + 0.72 * taper), FOE, env * 0.9 * (0.3 + 0.7 * frac));
      px = qx;
      py = qy;
    }
  }

  /** Draws a run at place v from copy `from`, advanced by p, up to limit. */
  protected frond(exp: Ord, m: number, v: number, from: number, p: number, alpha: number, limit: number): void {
    const leaf = exp.length === 0 && this.bare < 0;
    const last = Math.min(m - 1, Math.floor(limit + p) + 1, SHOWN + 2);
    for (let i = last; i >= from; i--) {
      const u = i - p;
      if (u < -0.999 || u > limit) continue;
      this.place(v, Math.max(0, u), leaf);
      const fade = u < 0 ? 1 + u : m === Infinity ? clamp((SHOWN - u) / 5, 0, 1) : 1;
      const grown = clamp((limit - u) * 2, 0, 1);
      if (u < 0) this.pl *= 1 + u * 0.35;
      else if (grown < 1 && limit < SHOWN) this.pl *= GROW_FROM + (1 - GROW_FROM) * grown;
      this.pen.queue?.(i);
      this.copy(exp, alpha * fade * grown, null, 0);
    }
  }

  /** Draws one root neck at the pose in pa, pl, ps. */
  protected copy(exp: Ord, alpha: number, to: Ord | null, morph: number): void {
    const pen = this.pen;
    const S = this.os;
    const s = this.ps;
    const a = this.sunk(this.pa + this.sway(this.pa, s));
    const len = this.pl * S;
    if (alpha <= 0.01 || len < 1 || s < TINY) return;
    const x = this.ox + Math.cos(a) * len;
    const y = this.oy - Math.sin(a) * len;
    const fade = clamp((1 - s) * 1.15, 0, 1);
    const leaf = exp.length === 0 && this.bare < 0;
    pen.line(this.ox, this.oy, x, y, Math.max(0.7, NECK_W * S * s ** 0.85), NECK, fade, alpha, 0);
    if (leaf) return pen.head(x, y, a, HEAD_SIZE * S * s, fade, alpha, 0);
    const knot = Math.max(0.9, KNOT * S * s);
    if (this.hydria && s >= DETAIL) {
      const r = (BODY + 2) * S;
      pen.disc(this.ox + Math.cos(a) * r, this.oy - Math.sin(a) * r, knot * BEAD + S, WATER, 0, alpha);
    }
    if (s < DETAIL) {
      if (s >= ROOT_FOLD) this.foldedBud(x, y, a, s, exp, 0, fade, alpha);
      else pen.disc(x, y, knot, NECK, fade, alpha, 0);
      return;
    }
    this.fade = fade;
    this.alpha = alpha;
    if (to !== null) this.shift(x, y, a, s, exp, to, 0);
    else this.crown(x, y, a, s, exp, 0);
    if (morph > 0) pen.head(x, y, a, HEAD_SIZE * S * s * (0.3 + 0.7 * morph), fade, alpha * morph, 0);
    const kAlpha = alpha * (1 - morph);
    pen.disc(x, y, knot, NECK, fade, kAlpha, 0);
    if (hasStems(exp) && knot > 2.4) pen.disc(x, y, knot * 0.42, BG, 0, kAlpha);
  }

  /** Draws a compact folded crown silhouette for deep or far branches. */
  private foldedBud(x: number, y: number, a: number, s: number, exp: Ord, depth: number, fade: number, alpha: number): void {
    const pen = this.pen;
    const S = this.os;
    const tone = Math.min(4, depth + 1);
    const maxBuds = s >= 0.14 ? 3 : s >= 0.08 ? 2 : 1;
    const buds = Math.min(maxBuds, Math.max(1, exp.length));
    const twig = 22 * S * s;
    const hs = 10.5 * S * s;
    const span = buds > 1 ? 0.68 : 0;
    for (let j = 0; j < buds; j++) {
      const ta = a + (buds === 1 ? 0 : -span / 2 + (span * j) / (buds - 1)) * this.slack;
      const tx = x + Math.cos(ta) * twig;
      const ty = y - Math.sin(ta) * twig;
      if (twig > 1.5) pen.line(x, y, tx, ty, Math.max(0.55, 2.1 * S * s), NECK, fade, alpha, tone);
      if (hs >= HEAD_MIN) pen.head(tx, ty, ta, hs, fade, alpha, tone);
    }
    const kr = Math.max(0.9, KNOT * 0.8 * S * s);
    pen.disc(x, y, kr, NECK, fade, alpha, depth);
  }

  /** Draws the heads and necks that a knot of size s carries. */
  private crown(x: number, y: number, a: number, s: number, exp: Ord, depth: number): void {
    const n = exp.length;
    const extra = depth === 0 && this.bare >= 0;
    if (depth >= DEPTHS || n > RUNS) return;
    const base = depth * RUNS;
    const vb = this.cvb;
    for (let j = n - 1, prev = extra ? 0 : -1; j >= 0; j--) vb[base + j] = prev = Math.max(height(exp[j].exp), prev + 1);
    const lone = n === 1 && !extra;
    for (let j = 0; j < n; j++) {
      const t = exp[j];
      if (t.exp.length === 0) {
        this.tuft(x, y, a, s, t.coef, lone, lone, false, 1, depth);
        continue;
      }
      const v = vb[base + j];
      const tailFade = v > 8 ? clamp((12 - v) / 4, 0, 1) : 1;
      if (tailFade <= 0.01) continue;
      const cap = depth === 0 ? (v > 5 ? 1 : v > 3 ? 3 : STEMS) : v > 3 ? 1 : 6;
      const shown = Math.min(t.coef, cap);
      for (let u = shown - 1; u >= 0; u--) {
        this.cpose(v, u, false, lone, t.coef, depth);
        const sub = s * this.cs;
        if (sub < CROWN_FOLD) continue;
        const copyFade = t.coef > SHOWN ? clamp((cap - 2 - u) / 4, 0, 1) : 1;
        this.pen.queue?.(u);
        this.limb(x, y, a, s, t.exp, null, this.co, this.cl, this.cs, copyFade * tailFade, depth);
      }
    }
    if (extra) this.tuft(x, y, a, s, this.bare, n === 0, n === 0, this.f > 0, 1, depth);
  }

  /** Draws a knot between the crowns of exp and to, one cut apart. */
  private shift(x: number, y: number, a: number, s: number, exp: Ord, to: Ord, depth: number): void {
    const n = exp.length;
    const m = to.length;
    if (depth >= DEPTHS) return;
    const base = depth * RUNS;
    const vb = this.cvb;
    const va = this.cva;
    for (let j = n - 1, prev = -1; j >= 0; j--) vb[base + j] = prev = Math.max(height(exp[j].exp), prev + 1);
    for (let j = m - 1, prev = -1; j >= 0; j--) va[base + j] = prev = Math.max(height(to[j].exp), prev + 1);
    const pb = exp[n - 1];
    const bare = pb.exp.length === 0;
    const loneB = n === 1;
    const loneA = m === 1;
    const step = bare ? smooth(this.f * 1.6) : smooth((this.g - 0.15) / 0.6);
    for (let j = 0; j < n - 1; j++) {
      const t = exp[j];
      const v = vb[base + j];
      const tailFade = v > 8 ? clamp((12 - v) / 4, 0, 1) : 1;
      if (tailFade <= 0.01) continue;
      const cap = depth === 0 ? (v > 5 ? 1 : v > 3 ? 3 : STEMS) : v > 3 ? 1 : 6;
      const shown = Math.min(t.coef, cap);
      for (let u = shown - 1; u >= 0; u--) {
        this.blend(v, u, false, t.coef, va[base + j], u, loneA, t.coef, false, step, depth);
        if (s * this.cs < CROWN_FOLD) continue;
        const copyFade = t.coef > SHOWN ? clamp((cap - 2 - u) / 4, 0, 1) : 1;
        this.limb(x, y, a, s, t.exp, null, this.co, this.cl, this.cs, copyFade * tailFade, depth);
      }
    }
    if (bare) return this.tuft(x, y, a, s, pb.coef, loneB, loneA, true, 1, depth);
    const la = m > 0 ? to[m - 1] : null;
    const fresh = la !== null && cmp(la.exp, pb.exp) < 0;
    const kept = base + (fresh ? m - 2 : m - 1);
    const c = pb.coef;
    const vB = vb[base + n - 1];
    for (let u = Math.min(c, STEMS) - 1; u >= 1; u--) {
      this.blend(vB, u, loneB, c, va[kept], u - 1, loneA, c - 1, false, step, depth);
      this.limb(x, y, a, s, pb.exp, null, this.co, this.cl, this.cs, c > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
    }
    const grow = smooth((this.g - 0.28) / 0.64);
    if (fresh && la.exp.length > 0) {
      const r = la.coef;
      const vD = va[base + m - 1];
      const shown = Math.min(r, STEMS);
      for (let u = shown - 1; u >= 1; u--) {
        const gr = clamp(grow * (shown + 2) - u, 0, 1);
        if (gr <= 0) continue;
        this.cpose(vD, u, false, loneA, r, depth);
        this.limb(x, y, a, s, la.exp, null, this.co, this.cl * gr, this.cs * gr, r > SHOWN ? clamp((STEMS - 2 - u) / 4, 0, 1) : 1, depth);
      }
      this.blend(vB, 0, loneB, c, vD, 0, loneA, r, false, step, depth);
      return this.limb(x, y, a, s, pb.exp, la.exp, this.co, this.cl, this.cs, 1, depth);
    }
    if (fresh) this.tuft(x, y, a, s, la.coef, loneA, loneA, false, grow, depth);
    const keep = 1 - smooth((this.g - 0.14) / 0.32);
    const gone = fresh ? ZERO : this.lost;
    if (keep <= 0.02 || gone === null) return;
    this.cpose(vB, 0, false, loneB, c, depth);
    const pen = this.pen;
    const S = this.os;
    const ang = a + this.co;
    const size = s * this.cs;
    const l = STEM * S * s * this.cl * keep;
    const kx = x + Math.cos(ang) * l;
    const ky = y - Math.sin(ang) * l;
    const hold = this.alpha;
    const tone = Math.min(4, depth + 1);
    pen.line(x, y, kx, ky, Math.max(0.6, STEM_W * S * size ** 0.85), NECK, this.fade, hold, tone);
    this.alpha = hold * keep;
    if (size * INNER >= CROWN_DETAIL) this.shift(kx, ky, ang, size * INNER, pb.exp, gone, depth + 1);
    pen.disc(kx, ky, Math.max(0.9, KNOT * S * size), NECK, this.fade, this.alpha, tone);
    this.alpha = hold;
  }

  /** Draws one neck with its crown or folded bud on a knot. */
  private limb(x: number, y: number, a: number, s: number, exp: Ord, to: Ord | null, off: number, len: number, size: number, show: number, depth: number): void {
    const pen = this.pen;
    const S = this.os;
    const alpha = this.alpha * show;
    const sub = s * size;
    if (alpha <= 0.01 || len <= 0 || sub < CROWN_FOLD) return;
    const ang = a + off * this.slack;
    const l = STEM * S * s * len;
    const kx = x + Math.cos(ang) * l;
    const ky = y - Math.sin(ang) * l;
    const tone = Math.min(4, depth + 1);
    pen.line(x, y, kx, ky, Math.max(0.6, STEM_W * S * sub ** 0.85), NECK, this.fade, alpha, tone);
    if (sub * INNER >= CROWN_DETAIL) {
      const hold = this.alpha;
      this.alpha = alpha;
      if (to !== null) this.shift(kx, ky, ang, sub * INNER, exp, to, depth + 1);
      else this.crown(kx, ky, ang, sub * INNER, exp, depth + 1);
      this.alpha = hold;
      const kr = Math.max(0.9, KNOT * S * sub);
      pen.disc(kx, ky, kr, NECK, this.fade, alpha, tone);
      if (hasStems(exp) && kr > 2.4) pen.disc(kx, ky, kr * 0.42, BG, 0, alpha);
    } else {
      this.foldedBud(kx, ky, ang, sub * INNER, exp, tone, this.fade, alpha);
    }
  }

  /** Draws c bare heads on a knot; fall drops the front one smoothly. */
  private tuft(x: number, y: number, a: number, s: number, c: number, lone: boolean, loneTo: boolean, fall: boolean, grow: number, depth: number): void {
    const pen = this.pen;
    const S = this.os;
    const fade = this.fade;
    const tone = Math.min(4, depth + 1);
    const shown = Math.min(c, CROWN_HEADS);
    const f = fall ? this.f : 0;
    const step = smooth(f * 1.55);
    for (let i = shown - 1; i >= 0; i--) {
      if (fall && i > 0) this.blend(0, i, lone, c, 0, i - 1, loneTo, c - 1, true, step, depth);
      else this.cpose(0, i, true, lone, c, depth);
      const gr = clamp(grow * (shown + 2) - i, 0, 1);
      if (gr <= 0) continue;
      const far = c > SHOWN ? clamp((CROWN_HEADS - 2 - i) / 4, 0, 1) : 1;
      const ang = a + this.co * this.slack;
      const l = STALK * S * s * this.cl * gr;
      const hx = x + Math.cos(ang) * l;
      const hy = y - Math.sin(ang) * l;
      const hs = CROWN_HEAD * S * s * this.cs * gr;
      if (hs < HEAD_MIN) continue;
      if (fall && i === 0 && f > 0 && !this.quiet) {
        if (f >= 0.99) continue;
        const ef = smooth(f);
        pen.head(hx + ef * FALL_X * S * s, hy + f * f * FALL_Y * S * s, ang - ef * FALL_SPIN, hs, fade, this.alpha * (1 - ef), tone);
        continue;
      }
      const lose = fall && this.quiet && i === 0 ? 1 - f : 1;
      if (lose <= 0.01) continue;
      const ex = x + (hx - x) * lose;
      const ey = y + (hy - y) * lose;
      pen.queue?.(lone && c <= 4 ? 0 : i);
      pen.line(x, y, ex, ey, Math.max(0.6, STALK_W * S * (s * this.cs) ** 0.85), NECK, fade, this.alpha * far * lose, tone);
      pen.head(ex, ey, ang, hs * lose, fade, this.alpha * far, tone);
    }
  }

  /** Returns neck angle a lowered to the ground by the wilt share; closes its crown. */
  private sunk(a: number): number {
    this.slack = 1;
    if (this.droop <= 0) return a;
    const p = smoother((this.droop - WILT_LAG * Math.sin(a)) / (1 - WILT_LAG));
    this.pl *= 1 - (1 - WILT_SHRINK) * p;
    this.slack = 1 - WILT_CLOSE * p;
    return a + ((a > Math.PI / 2 ? Math.PI : 0) - a) * p;
  }

  /** Draws the band over the bare root heads. */
  protected shield(shift: number): void {
    const k = this.n - 1;
    if (k < 0 || this.exps[k].length > 0) return;
    const pen = this.pen;
    const S = this.os;
    const m = Math.max(1, Math.min(SHOWN, Math.max(this.cb[k], this.ca[k])));
    const v = this.vb[k] + (this.va[k] - this.vb[k]) * shift;
    this.place(v, m - 1, true);
    const a1 = this.pa + AEGIS_PAD;
    this.place(v, 0, true);
    const a0 = this.pa - AEGIS_PAD;
    const r = Math.max(AEGIS_MIN * BODY, this.pl + AEGIS_GAP * this.ps + HEAD_SIZE * 0.56 * this.ps) * S;
    const wide = Math.max(0, AEGIS_SPAN - (a1 - a0)) / 2;
    const width = AEGIS_W * S * Math.max(0.5, this.ps);
    let px = this.ox + Math.cos(a0 - wide) * r;
    let py = this.oy - Math.sin(a0 - wide) * r;
    for (let i = 1; i <= AEGIS_STEPS; i++) {
      const a = a0 - wide + ((a1 - a0 + 2 * wide) * i) / AEGIS_STEPS;
      const qx = this.ox + Math.cos(a) * r;
      const qy = this.oy - Math.sin(a) * r;
      pen.stroke(px, py, qx, qy, width, WATER, this.cover);
      px = qx;
      py = qy;
    }
  }
}
