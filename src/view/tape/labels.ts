import { Container, Graphics } from "pixi.js";
import { SOLARIZED } from "../../config";
import { approach, clamp01, mix, smooth } from "../num";
import { DialMap, TapeMarks } from "./layout";
import { landmarkHtml } from "../../game/oracle";
import { MARKS } from "./model";
import { RichText } from "./rich";

const ALPHA_SIZE = 15;
const MARK_SIZE = 10.5;
const LABEL_R = 17;
const LABEL_A = 0.78;
const MARK_OUT = 13;
const MARK_RATE = 7;
const CABLE_CLEAR = 40;
const BUTTON_PAD = 72;

/** Text of the label dial: α at the top with a cross-slide, and landmark labels placed around the bezel. */
export class DialLabels {
  readonly layer = new Container();
  protected readonly gfx = new Graphics();
  protected readonly map = new DialMap();
  protected readonly tape = new TapeMarks();
  protected dark = false;
  protected textY = 0;
  protected textShift = 0;
  protected boxTop = 0;
  protected boxHalf = 0;
  private readonly texts: RichText[];
  private readonly marks: RichText[];
  private readonly markAlpha = new Float64Array(MARKS.length);
  private readonly markShow = new Uint8Array(MARKS.length);
  private readonly boxes = new Float64Array(MARKS.length * 4);
  private readonly leads = new Float64Array(MARKS.length * 4);
  private readonly leadOn = new Uint8Array(MARKS.length);
  private readonly leadGfx = new Graphics();
  private leadShown = false;
  private front = 0;
  private tint = -1;

  constructor() {
    this.texts = [0, 1].map(() => new RichText(ALPHA_SIZE, "600", 340));
    this.marks = MARKS.map((l) => {
      const t = new RichText(MARK_SIZE, "600", 150);
      t.set(landmarkHtml(l));
      t.sprite.visible = false;
      return t;
    });
    this.layer.addChild(this.gfx, this.leadGfx, ...this.texts.map((t) => t.sprite), ...this.marks.map((t) => t.sprite));
    this.layer.visible = false;
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.tint = -1;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    for (const t of this.marks) t.sprite.tint = ink;
  }

  /** Width of α's text in pixels. */
  protected get textWidth(): number {
    return this.texts[this.front].width;
  }

  /** Writes α's next text into the back label and brings it forward; returns the slide to start from: 0, or 1 for the first text, or −1 when unchanged. */
  protected swapText(html: string): number {
    const was = this.texts[this.front].text;
    if (html === was) return -1;
    this.front = 1 - this.front;
    this.texts[this.front].set(html);
    return was === "" ? 1 : 0;
  }

  /** Cross-slides α's text at progress e: the old entry leaves left as the new one arrives from the right; close tints it gold. */
  protected placeText(e: number, close: number): void {
    const now = this.texts[this.front].sprite;
    const old = this.texts[1 - this.front].sprite;
    now.position.set(this.textShift * (1 - e), this.textY);
    now.alpha = smooth((e - 0.3) / 0.7);
    now.visible = true;
    old.position.set(-this.textShift * e, this.textY);
    old.alpha = clamp01(1 - e * 2.2);
    old.visible = old.alpha > 0.01;
    const tint = mix(this.dark ? SOLARIZED.base1 : SOLARIZED.base01, SOLARIZED.yellow, close);
    if (tint === this.tint) return;
    this.tint = tint;
    now.tint = tint;
    old.tint = tint;
  }

  /** Places landmark labels outside the bezel, entries before between-entry marks, by priority; a label over the cable moves past it onto a leader (gliding while the dial turns), and hides off stage, under α, or over another label. */
  protected placeMarks(r: number, left: number, right: number, top: number, open: number, glide: boolean): void {
    const b = this.boxes;
    const ld = this.leads;
    let placed = 0;
    this.markShow.fill(0);
    this.leadOn.fill(0);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < MARKS.length; i++) {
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
        const slide = smooth((nx + w / 2 + 11 - r) / 6) * smooth((ly + hh / 2 + 12) / 6);
        const move = glide ? slide : slide > 0.5 ? 1 : 0;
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

  /** Fades landmark labels toward their placement and redraws the leaders of labels past the cable. */
  protected fadeMarks(dt: number, open: number): void {
    let leads = false;
    for (let i = 0; i < this.marks.length; i++) {
      this.markAlpha[i] = approach(this.markAlpha[i], this.markShow[i], MARK_RATE, dt);
      const s = this.marks[i].sprite;
      s.alpha = this.markAlpha[i] * LABEL_A * open;
      s.visible = s.alpha > 0.01;
      if (this.leadOn[i] && s.visible) leads = true;
    }
    if (!leads && !this.leadShown) return;
    const g = this.leadGfx;
    g.clear();
    this.leadShown = leads;
    for (let i = 0; i < MARKS.length; i++) {
      if (!this.leadOn[i] || !this.marks[i].sprite.visible) continue;
      const o = i * 4;
      g.moveTo(this.leads[o], this.leads[o + 1]);
      g.lineTo(this.leads[o + 2], this.leads[o + 3]);
      g.stroke({ width: 0.8, color: SOLARIZED.violet, alpha: 0.6 * this.markAlpha[i] * open });
    }
  }
}
