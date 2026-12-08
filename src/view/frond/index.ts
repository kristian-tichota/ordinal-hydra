import { type Ord, type Term, ZERO, cmp, finiteValue, isSucc, nat, pred } from "../../math/ordinal";
import { crown } from "../../math/stride";
import { BG, FOE, HEAD, NECK, type Pen } from "../duel/pen";
import { approach, clamp, smooth, smoother } from "../num";
import { FrondDraw } from "./draw";
import { AIM_W, BARE_SWEEP, BASE_LOOSE, BODY, CLEAR, CORE, CUT, FALL_SPIN, FALL_X, FALL_Y, GHOST, HEAD_SIZE, HEART_W, IDLE, KNOT, LIFT, MORPH, MOVE, NECK_W, RUSH, RUSH_BLUR, RUSH_FRONDS, SEED, SEED_SIZE, SHOWN, SHOW_W, SOW, SOW_FLY, SOW_GROW, SOW_LEAD, SOW_SPAN, SOW_STEP, SOW_TAIL, STAGGER, SWEEP, SWEEP_BASE, SWEEP_MAX, TIPS, TORCH, TRUNK, TRUNK_W, UNFOLD, WILT, WILT_FADE, WILT_FALL, WILT_FROM } from "./consts";
import { drawnCount, limitOf, sameStem, smoothScroll, sweepEase } from "./runs";

export { CLEAR, CUT, IDLE, MORPH, MOVE, SOW, SWEEP, TORCH, UNFOLD, WILT } from "./consts";

/** Draws a duel hydra as fronds and plays one beat between two of its states. */
export class Fronds extends FrondDraw {
  /** Sets the stems waiting behind the Spire stem before and after the beat. */
  setQueue(exp: Ord, before: number, after: number, fresh: boolean): void {
    this.waitExp = exp;
    this.waitB = before;
    this.waitA = after;
    this.waitNew = fresh;
    this.computeBounds();
  }

  /** Shows a hydra at rest. */
  rest(terms: readonly Term[]): void {
    this.load(terms, terms);
    this.set(IDLE);
  }

  /** Plays one cut of the copy under the blade; torch sears the stump. */
  cut(before: readonly Term[], after: readonly Term[], torch = false): void {
    this.load(before, after);
    const { exps, cb, ca, src, n } = this;
    if (src < 0) return this.set(IDLE);
    const from = exps[src];
    const leaf = from.length === 0;
    const down = !leaf && isSucc(from) ? pred(from) : null;
    let dst = -1;
    let odd = cb[src] !== Infinity && cb[src] - ca[src] !== 1;
    for (let k = 0; k < n; k++) {
      if (k === src) continue;
      if (ca[k] > cb[k] && dst < 0 && k > src) dst = k;
      else if (ca[k] !== cb[k]) odd = true;
      else if (down && dst < 0 && cb[k] === Infinity && cmp(exps[k], down) === 0) dst = k;
    }
    this.dst = dst;
    this.gone = down;
    this.torch = false;
    if (odd || (leaf && dst >= 0)) return this.set(MORPH);
    if (leaf) return this.set(CUT);
    if (dst < 0) return this.set(down && this.trace(from, down) ? UNFOLD : MORPH);
    if (!this.trace(from, exps[dst])) return this.set(MORPH);
    const step = down !== null && cmp(exps[dst], down) === 0;
    this.torch = torch && step;
    this.set(this.torch ? TORCH : step ? UNFOLD : MOVE);
  }

  /** Plays runs draining in turn; ghosts is the regrowth shown below one run. */
  sweep(before: readonly Term[], after: readonly Term[], ghosts = 0): void {
    this.load(before, after);
    const { exps, cb, ca, vb, src, n, order } = this;
    if (src < 0) return this.set(IDLE);
    let drains = 0;
    order.fill(-1, 0, n);
    for (let j = 0; j < n; j++) {
      const k = this.canopy ? j : n - 1 - j;
      if (ca[k] < cb[k] || (k === src && ca[k] === cb[k])) order[k] = drains++;
    }
    const from = exps[src];
    const kind = finiteValue(from);
    this.ghosts.length = 0;
    this.ghostCount = ghosts;
    this.ghostTop = kind !== null ? Math.min(kind - 1, 3) : isSucc(from) ? vb[src] - 1 : Math.min(2, vb[src] - 1);
    this.ghostVast = ghosts > 0 && drains === 1 && kind === null && !isSucc(from);
    if (ghosts > 0 && drains === 1) {
      if (kind === null && isSucc(from)) for (let g = this.ghostTop, e = from; g >= 0 && isSucc(e); g--) this.ghosts.push((e = pred(e)));
      else for (let g = this.ghostTop; g >= 0; g--) this.ghosts.push(nat(g));
    }
    this.set(drains > 0 ? SWEEP : MORPH);
    this.base = from.length === 0 ? BARE_SWEEP : SWEEP_BASE;
    this.lag = drains > 1 ? Math.min(STAGGER, (SWEEP_MAX - this.base) / (drains - 1)) : 0;
    this.dur = this.base + this.lag * Math.max(0, drains - 1);
    let tips = 0;
    for (let idx = 0; idx < drains && tips < TIPS; idx++) {
      for (let k = 0; k < n; k++) {
        if (order[k] === idx) {
          this.tipRun[tips++] = k;
          break;
        }
      }
    }
    this.tipCount = tips;
  }

  /** Plays any change of the runs in place. */
  morph(before: readonly Term[], after: readonly Term[]): void {
    this.load(before, after);
    this.set(MORPH);
  }

  /** Plays every run draining. */
  clear(before: readonly Term[]): void {
    this.load(before, ZERO);
    this.set(CLEAR);
  }

  /** Plays the whole hydra dying: the core goes out and every neck sinks. */
  wilt(before: readonly Term[]): void {
    this.load(before, ZERO);
    this.set(WILT);
    this.dead = true;
  }

  /** Shows the body without necks at once. */
  empty(): void {
    this.lift = false;
    this.stand = 0;
    this.waitA = this.waitB = 0;
    this.rest(ZERO);
  }

  /** Plays seeds from (x, y) to the body, each growing out as a root head. */
  sow(before: readonly Term[], after: readonly Term[], x: number, y: number): void {
    this.load(before, after);
    this.set(SOW);
    const k = this.n - 1;
    this.seeds = k >= 0 && this.exps[k].length === 0 ? Math.max(0, Math.min(SHOWN, this.ca[k]) - this.cb[k]) : 0;
    this.seedX = x;
    this.seedY = y;
    this.seedStep = Math.min(SOW_STEP, SOW_SPAN / Math.max(1, this.seeds));
    this.dur = SOW_LEAD + Math.max(0, this.seeds - 1) * this.seedStep + SOW_FLY + SOW_GROW + SOW_TAIL;
  }

  /** Returns the seeds that have left for the body at beat share t. */
  sown(t: number): number {
    return this.kind === SOW ? clamp(Math.floor((t * this.dur - SOW_LEAD) / this.seedStep) + 1, 0, this.seeds) : 0;
  }

  /** Sets the band and the stem look to their goals at once. */
  poise(): void {
    let necks = 0;
    for (let k = 0; k < this.n; k++) if (this.exps[k].length > 0 && this.cb[k] > 0) necks = 1;
    this.cover = this.aegis ? necks : 0;
    this.sole = this.alone(this.kind === IDLE ? this.cb : this.ca) >= 0 ? 1 : 0;
    this.computeBounds();
  }

  /** Plays a chain of cuts down to `to` heads; vast makes every frond endless. */
  rush(before: readonly Term[], after: readonly Term[], from: number, to: number, vast = false): void {
    this.load(before, after);
    const { exps, cb, ca, src, n, chain } = this;
    if (src < 0 || crown(exps[src]) !== from || to >= from) return this.set(MORPH);
    const top = exps[src];
    this.stem = top.slice(0, -1);
    this.rushFrom = from;
    this.rushTo = to;
    this.rushFront = drawnCount(cb[src]);
    this.rushFrontTo = this.rushFront;
    this.rushRestFrom = 0;
    this.rushRest = 0;
    let maxAfter = to;
    chain.fill(0, 0, n);
    chain[src] = 1;
    for (let k = 0; k < n; k++) {
      if (!sameStem(exps[k], top)) continue;
      const c = crown(exps[k]);
      if (c === to && ca[k] > 0) this.rushFrontTo = drawnCount(ca[k]);
      if (c > to && c <= from + 1) {
        if (cb[k] > 0 && c === from + 1) this.rushRestFrom = drawnCount(cb[k]);
        if (ca[k] > 0) {
          chain[k] = 1;
          if (c === to + 1) this.rushRest = drawnCount(ca[k]);
          if (c > maxAfter) maxAfter = c;
        }
      }
    }
    if (this.rushRest === 0) this.rushRest = this.rushRestFrom;
    this.rushLimit = Math.min(RUSH_FRONDS, Math.max(0, maxAfter - to));
    this.rushVast = vast;
    if (vast) {
      this.rushFrontTo = this.rushRest = Infinity;
      this.rushLimit = RUSH_FRONDS;
    }
    this.set(RUSH);
  }

  /** Returns the share of a chain of cuts that is done at beat share t. */
  chainShare(t: number): number {
    return smoother((t - 0.04) / 0.9);
  }

  /** Advances the sway, trunk stand, and charms by dt at beat share t. */
  step(dt: number, t: number): void {
    this.clock += dt;
    const kind = this.kind;
    const slow = 1 - Math.exp(-dt * SHOW_W);
    const trunk = !this.lift ? 0 : t < (kind >= SWEEP ? 0.85 : this.hit) ? this.trunkFrom : this.trunkTo;
    this.stand += (trunk - this.stand) * slow;
    this.loose = 1 - (1 - BASE_LOOSE) * this.stand;
    this.ox = this.x;
    this.oy = this.y - (this.lift ? TRUNK * this.scale * this.stand : 0);
    this.os = this.scale * (this.lift ? LIFT : this.loose);
    this.updateAim(t);
    const near = this.hold > 0 ? 1 - Math.exp(-dt * AIM_W) : 1;
    this.ax += (this.tx - this.ax) * near;
    this.ay += (this.ty - this.ay) * near;
    this.aa += (this.ta - this.aa) * near;
    this.as += (this.ts - this.as) * near;
    let necks = 0;
    const counts = t < this.flip ? this.cb : this.ca;
    for (let k = 0; k < this.n; k++) if (this.exps[k].length > 0 && counts[k] > 0) necks = 1;
    this.cover += ((this.aegis ? necks : 0) - this.cover) * slow;
    this.sole += ((this.alone(counts) >= 0 ? 1 : 0) - this.sole) * slow;
    const out = this.dead && (kind !== WILT || t >= this.hit);
    this.heart = approach(this.heart, out ? 0 : 1, HEART_W, dt);
    this.droop = kind === WILT ? clamp((t - WILT_FROM) / WILT_FALL, 0, 1) : 0;
  }

  /** Resets transient animation state between duels. */
  reset(): void {
    this.cover = 0;
    this.clock = 0;
    this.stand = this.lift ? 1 : 0;
    this.waitB = 0;
    this.waitA = 0;
    this.waitNew = false;
    this.dead = false;
    this.heart = 1;
    this.droop = 0;
    this.sole = 0;
  }

  /** Draws the hydra at share t of the beat. */
  draw(pen: Pen, t: number): void {
    this.pen = pen;
    const { kind, n, exps, cb, vb, va, src, dst } = this;
    const hit = this.hit;
    const shift = kind === IDLE ? 0 : smooth((t - hit) / (0.94 - hit));
    if (this.lift || this.stand > 0.02) this.drawBase(t);
    if (kind === RUSH) this.rushing(t);
    else {
      const held = this.pack(t, shift);
      for (let i = 0; i < n; i++) {
        const exp = exps[i];
        const m = drawnCount(cb[i]);
        const v = this.order[i] >= 0 && kind === SWEEP ? this.packed[i] + (va[i] - vb[i]) * shift : vb[i] + (va[i] - vb[i]) * (this.order[i] < 0 ? held : shift);
        if (kind === WILT) this.frond(exp, m, v, 0, 0, 1 - smooth((t - WILT_FADE) / (1 - WILT_FADE)), SHOWN);
        else if (kind === SOW) this.sowing(i, exp, v, t);
        else if (kind === CUT && i === src) this.cutting(m, v, t);
        else if (kind >= UNFOLD && kind <= MOVE && i === src) this.leaving(exp, m, v, t);
        else if (kind >= UNFOLD && kind <= MOVE && i === dst) this.arriving(exp, m, v, t);
        else if (kind === SWEEP || kind >= MORPH) this.flowing(i, exp, v, t);
        else if (m > 0) this.frond(exp, m, v, 0, 0, 1, SHOWN);
      }
      if (kind === SWEEP && (this.ghostVast || this.ghosts.length > 0)) {
        if (this.ghostVast) this.drawVastGhost(t);
        else {
          const show = GHOST * Math.sin(smooth((t - 0.08) / 0.8) * Math.PI);
          for (let g = 0; g < this.ghosts.length; g++) this.frond(this.ghosts[g], drawnCount(this.ghostCount), this.ghostTop - g, 0, 0, show, SHOWN);
        }
      }
    }
    const B = this.scale;
    const top = this.y - TRUNK * B * this.stand;
    if (!this.lift) {
      if (this.stand > 0.02) pen.line(this.x, this.y, this.x, top, NECK_W * TRUNK_W * B, NECK, 0, this.stand, 0);
      pen.disc(this.x, this.y, BODY * B, NECK, 0, 1, 0);
      pen.disc(this.x, this.y, CORE * B * this.heart, HEAD, 0, 1, 2);
    }
    if (this.stand > 0.02) {
      const r = KNOT * TRUNK_W * B * this.stand;
      pen.disc(this.x, top, r, NECK, 0, this.stand, 0);
      pen.disc(this.x, top, r * 0.44, BG, 0, this.stand);
    }
    if (this.cover > 0.02) this.shield(shift);
    if (this.armed && this.foe && kind !== IDLE) this.drawSlash(t);
  }

  /** Draws a receding phantom cascade fanning toward the vanishing horizon for limit-ordinal sweeps. */
  private drawVastGhost(t: number): void {
    const p = smoothScroll(clamp((t - 0.1) / 0.82, 0, 1), 3) % 1;
    const baseV = this.vb[this.src];
    const rows = 7;
    const os = this.os;
    this.os = os * 0.85;
    this.quiet = true;
    for (let j = rows - 1; j >= 0; j--) {
      const waveIn = smooth((t - 0.06 - j * 0.028) / 0.24);
      const waveOut = 1 - smooth((t - 0.56 - j * 0.025) / 0.34);
      const tailFade = clamp((rows - j) / 3, 0, 1);
      const a = GHOST * 1.15 * waveIn * waveOut * tailFade;
      if (a <= 0.01) continue;
      this.bare = j < 3 ? j + 2 : 64;
      this.frond(ZERO, Infinity, baseV + 1 + j, 0, p, a, SHOWN * waveIn);
    }
    this.bare = -1;
    for (let g = 0; g < this.ghosts.length; g++) {
      const waveIn = smooth((t - 0.06) / 0.24);
      const waveOut = 1 - smooth((t - 0.56) / 0.34);
      const a = GHOST * 1.1 * waveIn * waveOut;
      if (a > 0.01) this.frond(this.ghosts[g], Infinity, this.ghostTop - g, 0, p, a, SHOWN * waveIn);
    }
    this.quiet = false;
    this.os = os;
  }

  /** Draws a run of root heads whose new copies arrive as seeds. */
  private sowing(i: number, exp: Ord, v: number, t: number): void {
    const had = drawnCount(this.cb[i]);
    const made = drawnCount(this.ca[i]);
    if (exp.length > 0 || made <= had) {
      if (had > 0) this.frond(exp, had, v, 0, 0, 1, SHOWN);
      return;
    }
    const pen = this.pen;
    const S = this.os;
    const last = Math.min(made, SHOWN) - 1;
    for (let u = last; u >= 0; u--) {
      this.place(v, u, true);
      if (u < had) {
        this.copy(exp, 1, null, 0);
        continue;
      }
      const at = t * this.dur - SOW_LEAD - (u - had) * this.seedStep;
      if (at <= 0) continue;
      const fly = smoother(at / SOW_FLY);
      const out = smooth((at - SOW_FLY) / SOW_GROW);
      const r = SEED * S * (1 - 0.35 * fly);
      if (out <= 0) {
        pen.disc(this.seedX + (this.x - this.seedX) * fly, this.seedY + (this.y - this.seedY) * fly, r, HEAD, 0, clamp(at / 0.12, 0, 1), 2);
        continue;
      }
      this.pl *= out;
      this.ps *= SEED_SIZE + (1 - SEED_SIZE) * out;
      this.copy(exp, 1, null, 0);
    }
  }

  private cutting(m: number, v: number, t: number): void {
    const pen = this.pen;
    const S = this.os;
    const hit = this.hit;
    this.frond(ZERO, m, v, 1, smooth((t - hit) / 0.68), 1, SHOWN);
    this.place(v, 0, true);
    if (t < hit) return this.copy(ZERO, 1, null, 0);
    const f = clamp((t - hit) / 0.48, 0, 1);
    const ef = smooth(f);
    const a = this.pa + this.sway(this.pa, this.ps);
    const len = this.pl * S;
    if (f < 0.99) {
      pen.head(this.ox + Math.cos(a) * len + ef * FALL_X * S, this.oy - Math.sin(a) * len + f * f * FALL_Y * S, a - ef * FALL_SPIN, HEAD_SIZE * S, 0, 1 - ef, 0);
    }
    const l = len * (1 - ef);
    if (l <= 2) return;
    const ex = this.ox + Math.cos(a) * l;
    const ey = this.oy - Math.sin(a) * l;
    pen.line(this.ox, this.oy, ex, ey, NECK_W * S, NECK, 0, 1, 0);
    pen.disc(ex, ey, (NECK_W * S) / 2, NECK, 0, 1, 0);
  }

  /** Draws the run that loses its front copy. */
  private leaving(exp: Ord, m: number, v: number, t: number): void {
    const hit = this.hit;
    this.frond(exp, m, v, 1, smooth((t - hit) / 0.72), 1, SHOWN);
    if (t >= hit && this.dst >= 0) return;
    this.place(this.vb[this.src], 0, false);
    if (t < hit) return this.copy(exp, 1, null, 0);
    this.f = clamp((t - hit) / 0.46, 0, 1);
    this.g = 0;
    this.pl *= 1 - smooth(this.f);
    this.copy(exp, 1, this.gone, 0);
  }

  /** Draws the joined run, cut neck, and regrown copies. */
  private arriving(exp: Ord, m: number, v: number, t: number): void {
    const hit = this.hit;
    const S = this.os;
    const had = Math.min(m, SHOWN);
    this.frond(exp, m, v, 0, 0, 1, SHOWN);
    if (t < hit) return;
    const leaf = exp.length === 0;
    const span = Math.max(0.1, 1 - hit);
    const go = smooth((t - hit) / (0.64 * span));
    this.place(this.vb[this.src], 0, false);
    const fa = this.pa;
    const fl = this.pl;
    const fs = this.ps;
    this.place(v, had, leaf);
    const ta = fa + (this.pa - fa) * go;
    const tl = fl + (this.pl - fl) * go;
    const ts = fs + (this.ps - fs) * go;
    const made = drawnCount(this.ca[this.dst]);
    const cap = Math.min(made, SHOWN + 2);
    const extra = Math.max(1, cap - 1 - had);
    for (let i = cap - 1; i > had; i--) {
      const idx = i - had - 1;
      const delay = 0.1 * span + (extra > 1 ? 0.24 * span * (idx / (extra - 1)) : 0);
      const travel = 0.6 * span;
      const tt = smooth((t - hit - delay) / travel);
      if (tt <= 0) continue;
      this.place(v, i, leaf);
      this.pa = ta + (this.pa - ta) * tt;
      this.pl = tl + (this.pl - tl) * tt;
      this.ps = ts + (this.ps - ts) * tt;
      this.copy(exp, (made === Infinity ? clamp((SHOWN - i) / 5, 0, 1) : 1) * clamp(tt * 3, 0, 1), null, 0);
    }
    this.pa = ta;
    this.pl = tl;
    this.ps = ts;
    this.g = (t - hit) / span;
    this.f = this.kind === MOVE ? clamp(this.g / 0.34, 0, 1) : clamp((t - hit) / (0.44 * span), 0, 1);
    this.copy(this.exps[this.src], had >= SHOWN ? 1 - go : 1, exp, leaf ? go : 0);
    if (!this.torch || this.f >= 1) return;
    const f = this.f;
    this.pen.disc(this.tx, this.ty - smooth(f) * 14 * S, (7 - 4 * f) * S, FOE, 0, (1 - smooth(f)) * (1 - this.hold));
  }

  /** Draws a run that drains from the front or grows at the tail. */
  private flowing(i: number, exp: Ord, v: number, t: number): void {
    const kind = this.kind;
    const mB = drawnCount(this.cb[i]);
    const mA = drawnCount(this.ca[i]);
    const late = kind === CLEAR ? 0.04 * clamp(this.vb[i] - 3, -1, 6) : 0;
    const drains = this.ca[i] < this.cb[i] || (kind === SWEEP && this.order[i] >= 0);
    if (kind === SWEEP && drains) t = (t * this.dur - this.order[i] * this.lag) / this.base;
    const run = kind === CLEAR ? smooth((t - 0.05 - late) / 0.62) : smooth((t - 0.06) / 0.84);
    if (!drains) return this.frond(exp, Math.max(mB, mA), v, 0, 0, 1, limitOf(mB) + (limitOf(mA) - limitOf(mB)) * run);
    if (mB === Infinity) {
      if (mA < SHOWN) {
        const cap = 3;
        const extra = Number.isFinite(this.cb[i]) ? Math.min(cap, Math.max(0, this.cb[i] - SHOWN)) : cap;
        const total = extra + (SHOWN - mA);
        const s = kind === CLEAR ? clamp((t - 0.04 - late) / 0.72, 0, 1) : clamp((t - 0.02) / 0.94, 0, 1);
        const q = total * sweepEase(s);
        const end = total + mA - 1;
        const leaf = exp.length === 0;
        const lo = Math.max(0, Math.floor(q));
        const hi = Math.min(end, Math.floor(q + SHOWN) + 1);
        for (let k = hi; k >= lo; k--) {
          const u = k - q;
          if (u < -0.999 || u > SHOWN) continue;
          this.place(v, Math.max(0, u), leaf);
          const infFade = clamp((SHOWN - u) / 5, 0, 1);
          const fade = u < 0 ? 1 + u : mA > 0 ? infFade + (1 - infFade) * s : infFade;
          if (u < 0) this.pl *= 1 + u * 0.35;
          this.pen.queue?.(k - lo);
          this.copy(exp, fade, null, 0);
        }
        return;
      }
      const max = kind === CLEAR ? 5 : 6;
      const diff = this.cb[i] - this.ca[i];
      const turns = Number.isFinite(diff) && diff > 0 ? Math.min(max, diff) : max;
      const p = turns === 1 ? run : smoothScroll(clamp(t, 0, 1), turns);
      return this.frond(exp, mB, v, 0, p % 1, 1, SHOWN);
    }
    const leaf = exp.length === 0;
    const step = kind === SWEEP && mB - mA > 1 ? sweepEase(clamp((t - 0.02) / 0.94, 0, 1)) : run;
    const p = Math.max(0, mB - mA) * step;
    for (let k = mB - 1; k >= Math.floor(p); k--) {
      const u = k - p;
      this.place(v, Math.max(0, u), leaf);
      if (u < 0) this.pl *= 1 + u * 0.55;
      this.copy(exp, u < 0 ? 1 + u : 1, null, 0);
    }
  }

  /** Draws a cut chain ending cleanly on the final crown. */
  private rushing(t: number): void {
    const { n, exps, cb, vb, va, chain } = this;
    const share = this.chainShare(t);
    const from = this.rushFrom;
    const to = this.rushTo;
    const level = to > 0 ? from * (to / from) ** share : from + (to - from) * share;
    const maxRow = this.rushRestFrom > 0 ? from + 1 : from;
    const front = vb[this.src];
    const spawned = from > to ? clamp((from - level) / (from - to), 0, 1) : share;
    const far = front + Math.min(this.rushLimit, Math.max(0, maxRow - level)) + 1;
    const scroll = Math.min(from - to, 10) * share;
    const shift = share >= 1 ? 0 : scroll - Math.floor(scroll);
    const grown = this.rushVast ? smooth(t / 0.24) : 1;
    for (let i = 0; i < n; i++) {
      if (chain[i] || cb[i] <= 0) continue;
      const base = vb[i] + (va[i] - vb[i]) * spawned;
      const v = va[i] > vb[i] ? Math.min(va[i], Math.max(base, far)) : base;
      this.frond(exps[i], drawnCount(cb[i]), v, 0, 0, 1, SHOWN);
    }
    this.quiet = true;
    const frontCount = Math.max(this.rushFront, this.rushFrontTo);
    const restCount = Math.max(this.rushRestFrom, this.rushRest);
    const frontLim = limitOf(this.rushFront) + (limitOf(this.rushFrontTo) - limitOf(this.rushFront)) * share;
    const restLim = this.rushRestFrom > 0 ? limitOf(this.rushRestFrom) + (limitOf(this.rushRest) - limitOf(this.rushRestFrom)) * share : this.rushVast ? 0.5 + (SHOWN - 0.5) * grown : limitOf(this.rushRest);
    for (let k = this.rushLimit; k >= 0; k--) {
      const e = level + k + shift;
      const show = clamp(maxRow + 1 - e, 0, 1);
      if (show <= 0.01) continue;
      const edge = k === this.rushLimit ? 1 - shift : 1;
      const count = k === 0 ? Math.max(frontCount, restCount) : restCount;
      if (count <= 0) continue;
      const a = k === 0 ? show : show * edge * grown;
      if (a <= 0.01) continue;
      const lim = k === 0 ? frontLim + (restLim - frontLim) * shift : restLim;
      const heads = Math.ceil(e - 1e-6);
      this.bare = e > RUSH_BLUR ? 64 : heads;
      this.f = k === 0 && shift <= 1e-3 && e <= RUSH_BLUR ? clamp(heads - e, 0, 1) : 0;
      this.frond(this.stem, count, front + k + shift, 0, 0, a, lim);
    }
    if (shift > 1e-3 && frontCount > 0) {
      const heads = Math.ceil(level - 1e-6);
      this.bare = level > RUSH_BLUR ? 64 : heads;
      this.f = level > RUSH_BLUR ? shift : clamp(heads - level, 0, 1);
      this.frond(this.stem, frontCount, front, 0, 0, smooth(shift / 0.25), frontLim);
    }
    this.bare = -1;
    this.quiet = false;
    this.f = 0;
  }
}
