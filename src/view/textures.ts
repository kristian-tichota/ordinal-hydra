import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { CHARMS, EMBLEM_GLYPHS, type Glyph, OPPONENTS } from "../config";
import { ANGRY, BLINK, EXCITED, FEELS, HAPPY, SAD, SCARED, SLEEPY, WINCE } from "./mood";

type Draw = (g: CanvasRenderingContext2D) => void;

export const DISC_RADIUS = 124;
export const RING_RADIUS = 114;
export const SPARKLE_RADIUS = 46;
export const GLOW_SIZE = 256;
export const SLEEPY_SIZE = 256;
export const SPROUT_SIZE = 128;
export const EMBLEM_SIZE = 128;
export const PILL_RADIUS = 16;
export const BAR_LENGTH = 128;

const WHITE = "#ffffff";

/** Arrowhead frame in texture pixels; node at (w / 2, midY), tip at tipY. */
export const HEAD = {
  w: 256,
  h: 240,
  unit: 88,
  midY: 136,
  tipY: 22,
} as const;

export const HEAD_TONES = 7;
const PAD = 16;
const CELL_W = HEAD.w + PAD;
const CELL_H = HEAD.h + PAD;
const PER_ROW = 5;

export interface Textures {
  disc: Texture;
  sleepy: Texture;
  /** Mini-hydras of the node labels, indexed by label. */
  sprouts: Texture[];
  sparkle: Texture;
  ring: Texture;
  pill: Texture;
  bar: Texture;
  glow: Texture;
  emblems: Texture[];
  /** Glyphs of the charms, in the order of CHARMS. */
  charms: Texture[];
  harpe: Texture;
  venom: Texture;
}

function channel(a: number, b: number, t: number, shift: number): number {
  const x = (a >> shift) & 255;
  const y = (b >> shift) & 255;
  return Math.round(x + (y - x) * t) << shift;
}

/** Blends two 0xRRGGBB colors; t = 0 gives a, t = 1 gives b. */
export function mix(a: number, b: number, t: number): number {
  return channel(a, b, t, 16) | channel(a, b, t, 8) | channel(a, b, t, 0);
}

/** Formats a 0xRRGGBB color as a CSS hex string. */
export function css(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** Creates a sprite anchored at its center, optionally inside parent. */
export function centered(texture: Texture, parent?: Container): Sprite {
  const s = new Sprite(texture);
  s.anchor.set(0.5);
  parent?.addChild(s);
  return s;
}

function make(w: number, h: number, draw: Draw): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = Texture.from(canvas);
  texture.source.autoGenerateMipmaps = true;
  texture.source.scaleMode = "linear";
  texture.source.update();
  return texture;
}

function polygon(g: CanvasRenderingContext2D, points: readonly number[]): void {
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number, points: number): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI * i) / points - Math.PI / 2;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}

function head(g: CanvasRenderingContext2D, color: number): void {
  const u = HEAD.unit;
  const x = HEAD.w / 2;
  const y = HEAD.midY;
  g.beginPath();
  g.moveTo(x, y - 1.3 * u);
  g.lineTo(x + 1.05 * u, y + 0.75 * u);
  g.quadraticCurveTo(x, y + 0.25 * u, x - 1.05 * u, y + 0.75 * u);
  g.closePath();
  g.fillStyle = g.strokeStyle = css(color);
  g.lineWidth = 0.35 * u;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
}

/** Fills the part of the eye ellipse below a lid line that falls by slope per outward unit. */
function lidded(g: CanvasRenderingContext2D, cx: number, cy: number, side: number, rx: number, ry: number, tilt: number, lid: number, slope: number): void {
  const w = HEAD.unit * 0.4;
  g.save();
  polygon(g, [cx - side * w, lid + slope * w, cx + side * w, lid - slope * w, cx + side * w, cy + w, cx - side * w, cy + w]);
  g.clip();
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, tilt, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Draws one eye of expression feel; side is −1 for the left eye. */
function eye(g: CanvasRenderingContext2D, feel: number, side: number): void {
  const u = HEAD.unit;
  const cx = HEAD.w / 2 + side * 0.42 * u;
  const cy = HEAD.midY + 0.05 * u;
  g.beginPath();
  switch (feel) {
    case HAPPY:
      g.arc(cx, cy + 0.17 * u, 0.14 * u, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      return;
    case EXCITED:
      g.ellipse(cx, cy - 0.02 * u, 0.12 * u, 0.29 * u, side * 0.12, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.arc(cx - side * 0.03 * u, cy - 0.13 * u, 0.05 * u, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = "source-over";
      return;
    case ANGRY:
      return lidded(g, cx, cy + 0.02 * u, side, 0.11 * u, 0.24 * u, side * 0.12, cy - 0.08 * u, 1.1);
    case SAD:
      return lidded(g, cx, cy + 0.08 * u, side, 0.1 * u, 0.21 * u, -side * 0.1, cy - 0.02 * u, -1);
    case SCARED:
      g.lineWidth = 0.055 * u;
      g.arc(cx, cy, 0.15 * u, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 0.055 * u, 0, Math.PI * 2);
      g.fill();
      return;
    case SLEEPY:
      return lidded(g, cx, cy + 0.07 * u, side, 0.12 * u, 0.13 * u, 0, cy + 0.07 * u, 0);
    case WINCE:
      g.moveTo(cx + side * 0.1 * u, cy - 0.12 * u);
      g.lineTo(cx - side * 0.08 * u, cy);
      g.lineTo(cx + side * 0.1 * u, cy + 0.12 * u);
      g.stroke();
      return;
    case BLINK:
      g.ellipse(cx, cy + 0.07 * u, 0.12 * u, 0.04 * u, 0, 0, Math.PI * 2);
      break;
    default:
      g.ellipse(cx, cy, 0.08 * u, 0.24 * u, side * 0.12, 0, Math.PI * 2);
  }
  g.fill();
}

/** White arrowhead silhouette and white eyes per expression, on one canvas for runtime tinting. */
export class HydraAtlas {
  readonly body: Texture;
  readonly eyes: Texture[] = [];
  private readonly canvas = Object.assign(document.createElement("canvas"), { width: PER_ROW * CELL_W, height: 2 * CELL_H });
  private readonly base = Texture.from(this.canvas);

  constructor() {
    this.base.source.autoGenerateMipmaps = true;
    this.base.source.scaleMode = "linear";
    this.body = this.cell(0);
    for (let f = 0; f < FEELS; f++) this.eyes.push(this.cell(1 + f));
    const g = this.canvas.getContext("2d")!;
    const at = (cell: Texture, draw: () => void): void => {
      g.save();
      g.translate(cell.frame.x, cell.frame.y);
      draw();
      g.restore();
    };
    at(this.body, () => head(g, 0xffffff));
    for (let f = 0; f < FEELS; f++) {
      at(this.eyes[f], () => {
        g.fillStyle = g.strokeStyle = WHITE;
        g.lineWidth = 0.1 * HEAD.unit;
        g.lineCap = g.lineJoin = "round";
        eye(g, f, -1);
        eye(g, f, 1);
      });
    }
    this.base.source.update();
  }

  private cell(n: number): Texture {
    const frame = new Rectangle((n % PER_ROW) * CELL_W + PAD / 2, Math.floor(n / PER_ROW) * CELL_H + PAD / 2, HEAD.w, HEAD.h);
    return new Texture({ source: this.base.source, frame });
  }
}

export function createTextures(): Textures {
  return {
    disc: make(256, 256, (g) => {
      g.fillStyle = WHITE;
      g.beginPath();
      g.arc(128, 128, DISC_RADIUS, 0, Math.PI * 2);
      g.fill();
    }),
    sleepy: make(SLEEPY_SIZE, SLEEPY_SIZE, (g) => {
      g.strokeStyle = "rgba(0,43,54,0.7)";
      g.lineWidth = 10;
      g.lineCap = "round";
      for (const x of [84, 172]) {
        g.beginPath();
        g.arc(x, 112, 22, Math.PI * 0.15, Math.PI * 0.85);
        g.stroke();
      }
      g.beginPath();
      g.arc(128, 150, 16, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
    }),
    sprouts: [Texture.EMPTY, sprout(1), sprout(2)],
    sparkle: make(96, 96, (g) => {
      g.fillStyle = WHITE;
      star(g, 48, 48, SPARKLE_RADIUS, 14, 4);
      g.fill();
    }),
    ring: make(256, 256, (g) => {
      g.strokeStyle = WHITE;
      g.lineWidth = 16;
      g.beginPath();
      g.arc(128, 128, RING_RADIUS, 0, Math.PI * 2);
      g.stroke();
    }),
    pill: make(PILL_RADIUS * 3, PILL_RADIUS * 2, (g) => {
      g.fillStyle = WHITE;
      g.beginPath();
      g.roundRect(0, 0, PILL_RADIUS * 3, PILL_RADIUS * 2, PILL_RADIUS);
      g.fill();
    }),
    bar: make(BAR_LENGTH, 16, (g) => {
      g.fillStyle = WHITE;
      g.beginPath();
      g.roundRect(0, 2, BAR_LENGTH, 12, 6);
      g.fill();
    }),
    glow: make(GLOW_SIZE, GLOW_SIZE, (g) => {
      const c = GLOW_SIZE / 2;
      const grad = g.createRadialGradient(c, c, 0, c, c, c);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    }),
    emblems: OPPONENTS.map((o) => emblem(EMBLEM_GLYPHS[o.glyph])),
    charms: CHARMS.map((c) => emblem(EMBLEM_GLYPHS[c.glyph])),
    harpe: emblem(EMBLEM_GLYPHS.harpe),
    venom: emblem(EMBLEM_GLYPHS.venom),
  };
}

/** Draws a mini-hydra of the ordinal label: a knot with one neck and arrowhead per unit, rising from the bottom center. */
function sprout(label: number): Texture {
  return make(SPROUT_SIZE, SPROUT_SIZE, (g) => {
    const c = SPROUT_SIZE / 2;
    const base = SPROUT_SIZE - 12;
    const reach = (label === 1 ? 0.34 : 0.44) * SPROUT_SIZE;
    const u = 0.2 * SPROUT_SIZE;
    g.fillStyle = g.strokeStyle = WHITE;
    g.lineCap = g.lineJoin = "round";
    for (let i = 0; i < label; i++) {
      const a = label === 1 ? 0 : (i / (label - 1) - 0.5) * 1.5;
      const ex = c + Math.sin(a) * reach;
      const ey = base - Math.cos(a) * reach;
      g.lineWidth = 0.075 * SPROUT_SIZE;
      g.beginPath();
      g.moveTo(c, base);
      g.quadraticCurveTo(c + Math.sin(a) * reach * 0.2 + 0.08 * SPROUT_SIZE, base - reach * 0.55, ex, ey);
      g.stroke();
      g.save();
      g.translate(ex, ey);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, -1.3 * u);
      g.lineTo(1.05 * u, 0.75 * u);
      g.quadraticCurveTo(0, 0.25 * u, -1.05 * u, 0.75 * u);
      g.closePath();
      g.lineWidth = 0.3 * u;
      g.stroke();
      g.fill();
      g.globalCompositeOperation = "destination-out";
      for (const side of [-1, 1]) {
        g.beginPath();
        g.ellipse(side * 0.42 * u, 0.05 * u, 0.1 * u, 0.26 * u, side * 0.12, 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = "source-over";
      g.restore();
    }
    g.beginPath();
    g.arc(c, base, 0.09 * SPROUT_SIZE, 0, Math.PI * 2);
    g.fill();
  });
}

/** Paints a glyph in white, filling or stroking each part. */
function emblem(glyph: Glyph): Texture {
  return make(EMBLEM_SIZE, EMBLEM_SIZE, (g) => {
    const k = EMBLEM_SIZE / glyph.size;
    g.scale(k, k);
    g.fillStyle = g.strokeStyle = WHITE;
    g.lineCap = g.lineJoin = "round";
    for (const [width, d] of glyph.parts) {
      const path = new Path2D(d);
      if (width === 0) g.fill(path);
      else {
        g.lineWidth = width;
        g.stroke(path);
      }
    }
  });
}
