import { CanvasSource, Sprite, Texture } from "pixi.js";

const SCRIPT = 0.72;
const SUB_DROP = 0.3;
const SUP_RISE = 0.42;
const RES = 2;
const TAG = /(<\/?su[bp]>)/;

interface Run {
  text: string;
  size: number;
  shift: number;
}

/** Splits notation html into runs with their font size and baseline shift. */
function runs(html: string, size: number): Run[] {
  const out: Run[] = [];
  const stack = [{ size, shift: 0 }];
  for (const part of html.split(TAG)) {
    if (part === "") continue;
    const top = stack[stack.length - 1];
    if (part === "<sub>") stack.push({ size: top.size * SCRIPT, shift: top.shift + top.size * SUB_DROP });
    else if (part === "<sup>") stack.push({ size: top.size * SCRIPT, shift: top.shift - top.size * SUP_RISE });
    else if (part.startsWith("</")) {
      if (stack.length > 1) stack.pop();
    } else out.push({ text: part, size: top.size, shift: top.shift });
  }
  return out;
}

/** A white sprite of notation html with sub- and superscripts, redrawn only when its text changes; tint colours it. */
export class RichText {
  readonly sprite: Sprite;
  private readonly source: CanvasSource;
  private readonly boxW: number;
  private readonly boxH: number;
  private html: string | null = null;
  /** Width of the drawn text in pixels. */
  width = 0;
  readonly height: number;

  constructor(private readonly size: number, private readonly weight: string, boxW: number) {
    this.boxW = boxW;
    this.boxH = Math.ceil(size * 2.4);
    this.height = size;
    this.source = new CanvasSource({ width: this.boxW, height: this.boxH, resolution: RES });
    this.sprite = new Sprite(new Texture({ source: this.source }));
    this.sprite.anchor.set(0.5);
  }

  get text(): string {
    return this.html ?? "";
  }

  set(html: string): void {
    if (html === this.html) return;
    this.html = html;
    const ctx = this.source.context2D as CanvasRenderingContext2D;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.boxW * RES, this.boxH * RES);
    const parts = runs(html, this.size);
    let w = 0;
    for (const r of parts) {
      ctx.font = `${this.weight} ${r.size}px sans-serif`;
      w += ctx.measureText(r.text).width;
    }
    const pad = 4;
    const fit = Math.min(1, (this.boxW - pad * 2) / Math.max(1, w));
    this.width = w * fit;
    ctx.setTransform(RES * fit, 0, 0, RES * fit, (this.boxW * RES) / 2 - (w * fit * RES) / 2, (this.boxH * RES) / 2);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "alphabetic";
    let x = 0;
    const base = this.size * 0.36;
    for (const r of parts) {
      ctx.font = `${this.weight} ${r.size}px sans-serif`;
      ctx.fillText(r.text, x, base + r.shift);
      x += ctx.measureText(r.text).width;
    }
    this.source.update();
  }
}
