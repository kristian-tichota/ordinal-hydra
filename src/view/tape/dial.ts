import { Container, Graphics } from "pixi.js";
import { SOLARIZED } from "../../config";
import { type X, labelHtml } from "../../math/extended";
import { reducedMotion } from "../anim";
import { TAU, approach, clamp, clamp01, mix, smooth } from "../num";
import { settle } from "../spring";
import { DialMap, TapeMarks } from "./layout";
import { LANDMARKS, type TapeModel } from "./model";
import { RichText } from "./rich";

/** Candidate looks: a fixed dial with a tape strip above, a fixed dial with a lens riding the head, or a dial turning under a fixed head. */
export type TapeLook = "strip" | "lens" | "reel";

/** The active label dial look. */
export const TAPE_LOOK = "reel" as TapeLook;

const GAP = 0.2;
const TRACK_W = 1.1;
const INK_W = 2.2;
const TICK_IN = 1.5;
const TICK_LEN = 9;
const TICK_STEP = 1.2;
const TICK_MIN = 2;
const TICK_LO = 3;
const TICK_HI = 7;
const MAX_TICKS = 1600;
const LENS_PX = 26;
const LENS_W = 2.2;
const LENS_SPAN = 4;
const MARK_IN = 4;
const MARK_OUT = 13;
const LABEL_R = 17;
const LABEL_A = 0.78;
const CABLE_CLEAR = 40;
const BUTTON_PAD = 72;
const HEAD_W = 10;
const STRIP_W = 10;
const SLIDE_W = 12;
const CLOSE_W = 2.6;
const FADE_W = 4.5;
const LENS_RATE = 6;
const MARK_RATE = 7;
const PITCH = 18;
const CELL_W = 12;
const CELL_H = 7;
const CELLS = 5;
const TEXT_GAP = 17;
const CELL_SHARE = 0.68;
const CELL_LO = 9;
const CELL_HI = 18;
const ALPHA_SIZE = 15;
const MARK_SIZE = 10.5;
const S_HEAD = 0;
const S_STRIP = 1;
const S_SLIDE = 2;
const S_CLOSE = 3;
const S_FADE = 4;

/** The label dial: an outer bezel around the top ring for α's walk along the label tape L(s). */
export class LabelDial {
  readonly layer = new Container();
  private readonly gfx = new Graphics();
  private readonly texts: RichText[];
  private readonly marks: RichText[];
  private readonly markAlpha = new Float64Array(LANDMARKS.length);
  private readonly markShow = new Uint8Array(LANDMARKS.length);
  private readonly boxes = new Float64Array(LANDMARKS.length * 4);
  private readonly leads = new Float64Array(LANDMARKS.length * 4);
  private readonly leadOn = new Uint8Array(LANDMARKS.length);
  private readonly leadGfx = new Graphics();
  private leadShown = false;
  private readonly map = new DialMap();
  private readonly tape = new TapeMarks();
  private readonly x = new Float64Array(5);
  private readonly v = new Float64Array(5);
  private readonly ticks = new Float32Array(MAX_TICKS * 4);
  private readonly inked = new Uint8Array(MAX_TICKS);
  private front = 0;
  private lens = 1;
  private rank = -1;
  private size = -1;
  private shownAlpha: X | null = null;
  private shownClosed = false;
  private reduced = false;
  private recheck = 0;
  private dark = false;
  private last = new Float64Array(6).fill(NaN);
  private lastDark = false;
  private textY = 0;
  private textShift = 0;
  private boxTop = 0;
  private boxHalf = 0;
  private tickIn = TICK_IN;
  private tint = -1;

  constructor() {
    this.texts = [0, 1].map(() => new RichText(ALPHA_SIZE, "600", 340));
    this.marks = LANDMARKS.map((l) => {
      const t = new RichText(MARK_SIZE, "600", 150);
      t.set(l.name);
      t.sprite.visible = false;
      return t;
    });
    this.layer.addChild(this.gfx, this.leadGfx, ...this.texts.map((t) => t.sprite), ...this.marks.map((t) => t.sprite));
    this.layer.visible = false;
    this.reduced = reducedMotion();
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    this.tint = -1;
    for (const t of this.marks) t.sprite.tint = ink;
  }

  /** Steps and draws the dial around (cx, cy) at radius r; bounds are the stage edges relative to the centre. Returns the dial's fade-in, 0–1. */
  update(m: TapeModel, dt: number, cx: number, cy: number, r: number, left: number, right: number, top: number, shown: boolean): number {
    const x = this.x;
    const v = this.v;
    this.recheck -= dt;
    if (this.recheck <= 0) {
      this.recheck = 1;
      this.reduced = reducedMotion();
    }
    if (m.on) this.follow(m);
    this.step(S_FADE, m.on ? 1 : 0, FADE_W, dt);
    this.step(S_CLOSE, m.on && m.closed ? 1 : 0, CLOSE_W, dt);
    this.step(S_HEAD, this.rank, HEAD_W, dt);
    this.step(S_STRIP, 0, STRIP_W, dt);
    this.step(S_SLIDE, 1, SLIDE_W, dt);
    const lensGoal = this.reduced ? 1 : 1 - smooth((Math.abs(v[S_HEAD]) - 4) / 10);
    this.lens = Math.abs(this.lens - lensGoal) < 1e-4 ? lensGoal : approach(this.lens, lensGoal, LENS_RATE, dt);
    const fade = clamp01(x[S_FADE]);
    this.layer.visible = shown && fade > 0.002 && this.tape.n > 1;
    if (!this.layer.visible) return fade;
    this.layer.position.set(cx, cy);
    this.layer.alpha = fade;
    const l = this.last;
    if (this.lastDark !== this.dark || r !== l[0] || x[S_HEAD] !== l[1] || x[S_STRIP] !== l[2] || x[S_CLOSE] !== l[3] || this.lens !== l[4] || this.tape.n !== l[5]) {
      l[0] = r;
      l[1] = x[S_HEAD];
      l[2] = x[S_STRIP];
      l[3] = x[S_CLOSE];
      l[4] = this.lens;
      l[5] = this.tape.n;
      this.lastDark = this.dark;
      this.draw(r, left, right, top);
    }
    this.placeText();
    const open = 1 - clamp01(x[S_CLOSE]);
    for (let i = 0; i < this.marks.length; i++) {
      this.markAlpha[i] = approach(this.markAlpha[i], this.markShow[i], MARK_RATE, dt);
      const s = this.marks[i].sprite;
      s.alpha = this.markAlpha[i] * LABEL_A * open;
      s.visible = s.alpha > 0.01;
    }
    this.drawLeads(open);
    return fade;
  }

  private step(i: number, goal: number, omega: number, dt: number): void {
    if (this.reduced) {
      this.x[i] = goal;
      this.v[i] = 0;
      return;
    }
    settle(this.x, this.v, i, goal, omega, dt);
    if (Math.abs(this.x[i] - goal) < 1e-4 && Math.abs(this.v[i]) < 1e-3) {
      this.x[i] = goal;
      this.v[i] = 0;
    }
  }

  /** Takes the model's tape, rank, and α text; a new tape snaps the dial and fades it in. */
  private follow(m: TapeModel): void {
    if (this.tape.load(m.entries) || m.size !== this.size) {
      this.size = m.size;
      this.rank = m.rank;
      this.x[S_HEAD] = m.rank;
      this.v[S_HEAD] = 0;
      this.x[S_STRIP] = 0;
      this.v[S_STRIP] = 0;
      this.x[S_FADE] = 0;
      this.v[S_FADE] = 0;
    } else if (m.rank !== this.rank) {
      this.x[S_STRIP] = clamp(this.x[S_STRIP] + m.rank - this.rank, -2, 2);
      this.rank = m.rank;
    }
    if (m.alpha === this.shownAlpha && m.closed === this.shownClosed) return;
    this.shownAlpha = m.alpha;
    this.shownClosed = m.closed;
    const html = m.closed ? "Ω" : labelHtml(m.alpha);
    const was = this.texts[this.front].text;
    if (html === was) return;
    this.front = 1 - this.front;
    this.texts[this.front].set(html);
    this.x[S_SLIDE] = was === "" ? 1 : 0;
    this.v[S_SLIDE] = 0;
  }

  /** Cross-slides α's text: the old entry leaves left as the new one arrives from the right, like the tape. */
  private placeText(): void {
    const e = clamp01(this.x[S_SLIDE]);
    const now = this.texts[this.front].sprite;
    const old = this.texts[1 - this.front].sprite;
    now.position.set(this.textShift * (1 - e), this.textY);
    now.alpha = smooth((e - 0.3) / 0.7);
    old.position.set(-this.textShift * e, this.textY);
    old.alpha = clamp01(1 - e * 2.2);
    old.visible = old.alpha > 0.01;
    now.visible = true;
    const tint = mix(this.dark ? SOLARIZED.base1 : SOLARIZED.base01, SOLARIZED.yellow, clamp01(this.x[S_CLOSE]));
    if (tint !== this.tint) {
      this.tint = tint;
      now.tint = tint;
      old.tint = tint;
    }
  }

  private draw(r: number, left: number, right: number, top: number): void {
    const g = this.gfx;
    g.clear();
    const dark = this.dark;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    const faint = dark ? SOLARIZED.base01 : SOLARIZED.base1;
    const bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const close = clamp01(this.x[S_CLOSE]);
    const open = 1 - close;
    const n = this.tape.n;
    const lastRank = n - 1;
    const h = clamp(this.x[S_HEAD], 0, lastRank);
    const look = TAPE_LOOK;
    const gap = GAP * open;
    const map = this.map;
    map.set(n, TAU - gap, h, look === "strip" ? 0 : this.lens, LENS_PX / r, LENS_W, look === "reel" ? -Math.PI / 2 : -Math.PI / 2 + gap / 2, look === "reel");
    const a0 = map.angle(0);
    const a1 = map.angle(lastRank);
    const ah = map.angle(h);

    this.arc(g, r, a0, a1, TRACK_W, faint, 0.6);
    if (ah > a0 + 1e-4) this.arc(g, r, a0, ah, INK_W, ink, 0.78);

    this.tickIn = look === "strip" ? TICK_IN : CELL_H / 2 + 1;
    const count = this.collect(r, h, open);
    for (let want = 1; want >= 0; want--) {
      let any = false;
      for (let t = 0; t < count; t++) {
        if (this.inked[t] !== want) continue;
        const o = t * 4;
        g.moveTo(this.ticks[o], this.ticks[o + 1]);
        g.lineTo(this.ticks[o + 2], this.ticks[o + 3]);
        any = true;
      }
      if (any) g.stroke({ width: 1, color: want ? ink : faint, alpha: want ? 0.72 : 0.62 });
    }

    let marks = false;
    for (let i = 0; i < LANDMARKS.length; i++) {
      const p = this.tape.places[i];
      if (p < 0) continue;
      this.ray(g, map.angle(p), r - MARK_IN, r + MARK_OUT);
      marks = true;
    }
    if (marks) g.stroke({ width: 1.4, color: SOLARIZED.violet, alpha: 0.85 * open });

    this.ray(g, a0, r - 3, r + 6);
    g.stroke({ width: 1.4, color: ink, alpha: 0.7 * open });
    this.ray(g, a1, r - MARK_IN - 1, r + MARK_OUT);
    g.stroke({ width: 2, color: SOLARIZED.yellow, alpha: 0.9 * open });

    if (close > 0.001) {
      g.circle(0, 0, r);
      g.stroke({ width: INK_W + 0.6, color: SOLARIZED.yellow, alpha: 0.9 * close });
    }

    const cellPx = look === "strip" ? 0 : this.drawCells(g, r, h, lastRank, ink, faint, open);
    if (cellPx > 0.001) {
      const half = (map.slope(h) * r * CELL_SHARE) / 2 + 3;
      this.cell(g, ah - half / r, ah + half / r, r - CELL_H / 2 - 3, r + CELL_H / 2 + 3);
      g.stroke({ width: 1.5, color: SOLARIZED.cyan, alpha: 0.95 * open * cellPx });
    }
    if (cellPx < 0.999) {
      const dot = open * (1 - cellPx);
      this.ray(g, ah, r - 6, r + 10);
      g.stroke({ width: 1.6, color: SOLARIZED.cyan, alpha: 0.95 * dot });
      g.circle(Math.cos(ah) * r, Math.sin(ah) * r, 3);
      g.fill({ color: bg, alpha: 0.96 * dot });
      g.stroke({ width: 1.5, color: SOLARIZED.cyan, alpha: 0.95 * dot });
    }

    const room = -top - r;
    if (look === "strip") {
      const sy = -r - clamp(room * 0.3, 16, 26);
      this.drawStrip(g, sy, lastRank, ink, faint, open);
      this.textY = sy - TEXT_GAP;
      this.textShift = PITCH;
      this.boxHalf = Math.max(CELLS * PITCH, this.texts[this.front].width / 2 + 6);
    } else {
      if (look === "reel") {
        g.moveTo(-4.5, -r - 13);
        g.lineTo(4.5, -r - 13);
        g.lineTo(0, -r - 6);
        g.closePath();
        g.fill({ color: SOLARIZED.cyan, alpha: 0.95 * open });
      }
      this.textY = -r - (look === "reel" ? 26 : 22);
      this.textShift = 14;
      this.boxHalf = this.texts[this.front].width / 2 + 8;
    }
    this.boxTop = this.textY - ALPHA_SIZE * 0.75;
    this.placeMarks(r, left, right, top, open);
  }

  /** Draws entries as cells on the bezel where the dial spreads them wide enough; returns how far the head's cell shows, 0–1. */
  private drawCells(g: Graphics, r: number, h: number, lastRank: number, ink: number, faint: number, open: number): number {
    const map = this.map;
    const even = map.slope(h > lastRank / 2 ? 0 : lastRank) * r >= CELL_LO;
    const from = even ? 0 : Math.max(0, Math.ceil(h - LENS_SPAN * LENS_W));
    const to = even ? lastRank : Math.min(lastRank, Math.floor(h + LENS_SPAN * LENS_W));
    for (let j = from; j <= to; j++) {
      const px = map.slope(j) * r;
      const e = open * smooth((px - CELL_LO) / (CELL_HI - CELL_LO));
      if (e <= 0.02) continue;
      const a = map.angle(j);
      const half = (px * CELL_SHARE) / 2 / r;
      const fill = clamp01(1 + 2 * (h - j));
      this.cell(g, a - half, a + half, r - CELL_H / 2, r + CELL_H / 2);
      if (fill > 0.001) g.fill({ color: ink, alpha: 0.62 * fill * e });
      if (fill < 0.999) g.stroke({ width: 1, color: faint, alpha: 0.9 * e * (1 - fill) });
    }
    return smooth((map.slope(h) * r - CELL_LO) / (CELL_HI - CELL_LO));
  }

  private cell(g: Graphics, a: number, b: number, r0: number, r1: number): void {
    g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    g.arc(0, 0, r1, a, b);
    g.lineTo(Math.cos(b) * r0, Math.sin(b) * r0);
    g.arc(0, 0, r0, b, a, true);
    g.closePath();
  }

  private arc(g: Graphics, r: number, a: number, b: number, width: number, color: number, alpha: number): void {
    g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    g.arc(0, 0, r, a, b);
    g.stroke({ width, color, alpha });
  }

  private ray(g: Graphics, a: number, r0: number, r1: number): void {
    const c = Math.cos(a);
    const s = Math.sin(a);
    g.moveTo(c * r0, s * r0);
    g.lineTo(c * r1, s * r1);
  }

  /** Gathers ticks: an entry shows when its gap to the nearest entry of at most as many cells spans enough pixels; fewer cells draw longer. */
  private collect(r: number, h: number, open: number): number {
    const tp = this.tape;
    const map = this.map;
    const lensed = map.lensed;
    const lo = Math.max(0, Math.ceil(h - LENS_SPAN * LENS_W));
    const hi = Math.min(tp.n - 1, Math.floor(h + LENS_SPAN * LENS_W));
    const far = map.slope(lensed ? (h > tp.n / 2 ? 0 : tp.n - 1) : 0) * r;
    let count = 0;
    for (let i = 0; i < tp.n && count < MAX_TICKS; i++) {
      const j = tp.order[i];
      if (tp.gap[j] * far < TICK_LO) break;
      if (lensed && j >= lo && j <= hi) continue;
      count = this.tick(j, r, h, open, count);
    }
    if (lensed) for (let j = lo; j <= hi && count < MAX_TICKS; j++) count = this.tick(j, r, h, open, count);
    return count;
  }

  private tick(j: number, r: number, h: number, open: number, count: number): number {
    const tp = this.tape;
    const px = tp.gap[j] * this.map.slope(j) * r;
    const f = smooth((px - TICK_LO) / (TICK_HI - TICK_LO));
    if (f <= 0.01) return count;
    const len = Math.max(TICK_MIN, TICK_LEN - TICK_STEP * (tp.level[j] - 1)) * f * open;
    if (len < 0.3) return count;
    const a = this.map.angle(j);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const o = count * 4;
    this.ticks[o] = c * (r + this.tickIn);
    this.ticks[o + 1] = s * (r + this.tickIn);
    this.ticks[o + 2] = c * (r + this.tickIn + len);
    this.ticks[o + 3] = s * (r + this.tickIn + len);
    this.inked[count] = j <= h + 1e-6 ? 1 : 0;
    return count + 1;
  }

  /** Draws the tape strip: cells pass under a fixed head and ink as they arrive; the ends of the tape show as missing cells. */
  private drawStrip(g: Graphics, sy: number, lastRank: number, ink: number, faint: number, open: number): void {
    if (open < 0.01) return;
    const hs = this.rank - this.x[S_STRIP];
    const from = Math.max(0, Math.floor(hs) - CELLS - 1);
    const to = Math.min(lastRank, Math.ceil(hs) + CELLS + 1);
    for (let j = from; j <= to; j++) {
      const dx = (j - hs) * PITCH;
      const e = open * (1 - smooth((Math.abs(dx) / PITCH - (CELLS - 2.5)) / 2.5));
      if (e <= 0.02) continue;
      const fill = clamp01(1 + 2 * (hs - j));
      g.roundRect(dx - CELL_W / 2, sy - CELL_H / 2, CELL_W, CELL_H, 1.5);
      if (fill > 0.001) g.fill({ color: ink, alpha: 0.62 * fill * e });
      if (fill < 0.999) g.stroke({ width: 1, color: faint, alpha: 0.9 * e * (1 - fill) });
    }
    g.roundRect(-CELL_W / 2 - 3, sy - CELL_H / 2 - 3, CELL_W + 6, CELL_H + 6, 3);
    g.stroke({ width: 1.5, color: SOLARIZED.cyan, alpha: 0.95 * open });
  }

  /** Places landmark labels outside the bezel, entries before between-entry marks, by priority; a label over the cable moves past it on a leader, and hides off stage, under α, or over another label. */
  private placeMarks(r: number, left: number, right: number, top: number, open: number): void {
    const b = this.boxes;
    const ld = this.leads;
    let placed = 0;
    this.markShow.fill(0);
    this.leadOn.fill(0);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < LANDMARKS.length; i++) {
        const p = this.tape.places[i];
        if (p < 0 || open < 0.5 || (pass === 0) !== (p === Math.floor(p))) continue;
        const t = this.marks[i];
        const a = this.map.angle(p);
        const c = Math.cos(a);
        const s = Math.sin(a);
        const w = t.width;
        const hh = t.height;
        const nx = c * (r + LABEL_R + w / 2);
        const ly = s * (r + LABEL_R + hh / 2);
        const move = smooth((nx + w / 2 + 7 - r) / 10) * smooth((ly + hh / 2 + 10) / 8);
        const lead = move > 0.95;
        const lx = nx + move * (r + CABLE_CLEAR + w / 2 - nx);
        t.sprite.position.set(lx, ly);
        const x0 = lx - w / 2 - 3;
        const x1 = lx + w / 2 + 3;
        const y0 = ly - hh / 2 - 2;
        const y1 = ly + hh / 2 + 2;
        if (move > 0.05 && !lead) continue;
        if (x0 < left || x1 > right - BUTTON_PAD || y0 < top) continue;
        if (x1 > -this.boxHalf && x0 < this.boxHalf && y0 < -r + 2 && y1 > this.boxTop) continue;
        let hit = false;
        for (let k = 0; k < placed && !hit; k++) {
          const o = k * 4;
          hit = x1 > b[o] && x0 < b[o + 1] && y1 > b[o + 2] && y0 < b[o + 3];
        }
        if (hit) continue;
        const o = placed * 4;
        b[o] = x0;
        b[o + 1] = x1;
        b[o + 2] = y0;
        b[o + 3] = y1;
        placed++;
        this.markShow[i] = 1;
        if (!lead) continue;
        this.leadOn[i] = 1;
        ld[i * 4] = c * (r + MARK_OUT + 2);
        ld[i * 4 + 1] = s * (r + MARK_OUT + 2);
        ld[i * 4 + 2] = x0 + 1;
        ld[i * 4 + 3] = ly;
      }
    }
  }

  /** Draws leaders from ticks to labels moved past the cable, faded with their labels. */
  private drawLeads(open: number): void {
    const g = this.leadGfx;
    let any = false;
    for (let i = 0; i < LANDMARKS.length; i++) if (this.leadOn[i] && this.markAlpha[i] > 0.01) any = true;
    if (!any && !this.leadShown) return;
    g.clear();
    this.leadShown = any;
    for (let i = 0; i < LANDMARKS.length; i++) {
      if (!this.leadOn[i] || this.markAlpha[i] <= 0.01) continue;
      const o = i * 4;
      g.moveTo(this.leads[o], this.leads[o + 1]);
      g.lineTo(this.leads[o + 2], this.leads[o + 3]);
      g.stroke({ width: 0.8, color: SOLARIZED.violet, alpha: 0.6 * this.markAlpha[i] * open });
    }
  }
}
