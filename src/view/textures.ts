import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { CURRENCY_GLYPHS, DROPLET, EMBLEM_GLYPHS, type EmblemId, type Glyph, KITE, TOYS, TOY_GLYPHS } from "../config";
import { ANGRY, BLINK, EXCITED, FEELS, HAPPY, SAD, SCARED, SLEEPY, WINCE } from "./mood";
import { TAU } from "./num";

type Draw = (g: CanvasRenderingContext2D) => void;

export const DISC_RADIUS = 124;
export const RING_RADIUS = 114;
export const SPARKLE_RADIUS = 46;
export const GLOW_SIZE = 256;
export const EMBLEM_SIZE = 128;
export const PILL_RADIUS = 16;
const BAR_LENGTH = 128;
const BAR_THICK = 12;

/** Head outline in head units: tip, wing corners, and the notch control between them. */
export const HEAD_SHAPE = { tipY: -1.3, wingX: 1.05, wingY: 0.75, notchY: 0.25 } as const;

const WHITE = "#ffffff";
const SPIRAL_SIZE = 256;
const SPIRAL_ARMS = 3;
const SPIRAL_TURNS = 1.25;
const SPIRAL_STEPS = 240;
const SPIRAL_FADE_STOPS = 12;
const CHEVRON_W = 256;
const CHEVRON_PAD = 28;
/** Stroke as a share of the chevron width, as in the Boosters glyph. */
const CHEVRON_STROKE = 0.236;
/** Height of the drawn chevron as a share of its texture width. */
export const CHEVRON_HEIGHT = (CHEVRON_W / 2 - CHEVRON_PAD) / CHEVRON_W;

/** Arrowhead frame in texture pixels; node at (w / 2, midY), tip at tipY. */
export const HEAD = {
  w: 256,
  h: 240,
  unit: 88,
  midY: 136,
  tipY: 22,
} as const;

/** Notched arrowhead frame in texture pixels; origin at (x, h / 2), unit long. */
export const ARROW = {
  w: 224,
  h: 192,
  unit: 200,
  x: 100,
} as const;

export const HEAD_TONES = 7;
const PAD = 16;
const CELL_W = HEAD.w + PAD;
const CELL_H = HEAD.h + PAD;
const PER_ROW = 6;

export interface Textures {
  disc: Texture;
  sparkle: Texture;
  ring: Texture;
  arrow: Texture;
  pill: Texture;
  bar: Texture;
  glow: Texture;
  /** Rule signs, by sign id. */
  emblems: Readonly<Record<EmblemId, Texture>>;
  plus: Texture;
  minus: Texture;
  /** A falling droplet (Challenge 6). */
  drop: Texture;
  /** Glyphs of the toys, in the order of TOYS; the kite is its sail. */
  toys: Texture[];
  kiteFace: Texture;
  /** Three spiral arms that fade at the centre and the rim (Collapse loop). */
  spiral: Texture;
  /** One chevron of the Boosters glyph, centred (Factor Boost loop). */
  chevron: Texture;
}

/** Formats a 0xRRGGBB color as a CSS hex string. */
export function css(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** Lays a bar sprite from (x, y) at angle, length long and width thick. */
export function placeBar(bar: Sprite, x: number, y: number, angle: number, length: number, width: number): void {
  bar.position.set(x, y);
  bar.rotation = angle;
  bar.scale.set(length / BAR_LENGTH, width / BAR_THICK);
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

/** Head outline points in head units: tip, wing, the notch curve, other wing. */
const HEAD_OUTLINE = ((): Float64Array => {
  const { tipY, wingX, wingY, notchY } = HEAD_SHAPE;
  const steps = 24;
  const out = new Float64Array(2 * (steps + 2));
  out[1] = tipY;
  for (let k = 0; k <= steps; k++) {
    const s = k / steps;
    out[2 + 2 * k] = (1 - s) * (1 - s) * wingX - s * s * wingX;
    out[3 + 2 * k] = (1 - s) * (1 - s) * wingY + 2 * s * (1 - s) * notchY + s * s * wingY;
  }
  return out;
})();
/** Half the head outline stroke, in head units. */
const HEAD_STROKE = 0.175;

/** Whether a point in head units lies on the drawn head, its outline stroke included. */
export function inHead(x: number, y: number): boolean {
  const p = HEAD_OUTLINE;
  const n = p.length / 2;
  let inside = false;
  let near = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = p[2 * j]!;
    const ay = p[2 * j + 1]!;
    const bx = p[2 * i]!;
    const by = p[2 * i + 1]!;
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
    const ex = ax - bx;
    const ey = ay - by;
    const f = Math.max(0, Math.min(1, ((x - bx) * ex + (y - by) * ey) / (ex * ex + ey * ey || 1)));
    near = Math.min(near, Math.hypot(x - bx - ex * f, y - by - ey * f));
  }
  return inside || near <= HEAD_STROKE;
}

/** Traces the head outline centred at (x, y) in head units u. */
export function headPath(g: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  g.beginPath();
  const { tipY, wingX, wingY, notchY } = HEAD_SHAPE;
  g.moveTo(x, y + tipY * u);
  g.lineTo(x + wingX * u, y + wingY * u);
  g.quadraticCurveTo(x, y + notchY * u, x - wingX * u, y + wingY * u);
  g.closePath();
}

/** Paints the head silhouette into a cell of the HEAD frame. */
export function head(g: CanvasRenderingContext2D, color: number): void {
  const u = HEAD.unit;
  headPath(g, HEAD.w / 2, HEAD.midY, u);
  g.fillStyle = g.strokeStyle = css(color);
  g.lineWidth = 0.35 * u;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
}

function headCutout(g: CanvasRenderingContext2D): void {
  const u = HEAD.unit;
  headPath(g, HEAD.w / 2, HEAD.midY + 0.04 * u, u * 0.78);
  g.fillStyle = g.strokeStyle = WHITE;
  g.lineWidth = 0.14 * u;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
}

/** Fills the eye ellipse below a lid line that slopes outward. */
function lidded(g: CanvasRenderingContext2D, cx: number, cy: number, side: number, rx: number, ry: number, tilt: number, lid: number, slope: number): void {
  const w = HEAD.unit * 0.4;
  g.save();
  polygon(g, [cx - side * w, lid + slope * w, cx + side * w, lid - slope * w, cx + side * w, cy + w, cx - side * w, cy + w]);
  g.clip();
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, tilt, 0, TAU);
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
      g.ellipse(cx, cy - 0.02 * u, 0.12 * u, 0.29 * u, side * 0.12, 0, TAU);
      g.fill();
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.arc(cx - side * 0.03 * u, cy - 0.13 * u, 0.05 * u, 0, TAU);
      g.fill();
      g.globalCompositeOperation = "source-over";
      return;
    case ANGRY:
      return lidded(g, cx, cy + 0.02 * u, side, 0.11 * u, 0.24 * u, side * 0.12, cy - 0.08 * u, 1.1);
    case SAD:
      return lidded(g, cx, cy + 0.08 * u, side, 0.1 * u, 0.21 * u, -side * 0.1, cy - 0.02 * u, -1);
    case SCARED:
      g.lineWidth = 0.055 * u;
      g.arc(cx, cy, 0.15 * u, 0, TAU);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 0.055 * u, 0, TAU);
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
      g.ellipse(cx, cy + 0.07 * u, 0.12 * u, 0.04 * u, 0, 0, TAU);
      break;
    default:
      g.ellipse(cx, cy, 0.08 * u, 0.24 * u, side * 0.12, 0, TAU);
  }
  g.fill();
}

/** White arrowhead silhouettes and white eyes per expression, on one canvas for runtime tinting. */
export class HydraAtlas {
  readonly body: Texture;
  readonly cutout: Texture;
  readonly hollow: Texture;
  readonly eyes: Texture[] = [];
  private readonly canvas = Object.assign(document.createElement("canvas"), { width: PER_ROW * CELL_W, height: 2 * CELL_H });
  private readonly base = Texture.from(this.canvas);

  constructor() {
    this.base.source.autoGenerateMipmaps = true;
    this.base.source.scaleMode = "linear";
    this.body = this.cell(0);
    for (let f = 0; f < FEELS; f++) this.eyes.push(this.cell(1 + f));
    this.cutout = this.cell(1 + FEELS);
    this.hollow = this.cell(2 + FEELS);
    const g = this.canvas.getContext("2d")!;
    const at = (cell: Texture, draw: () => void): void => {
      g.save();
      g.translate(cell.frame.x, cell.frame.y);
      draw();
      g.restore();
    };
    at(this.body, () => head(g, 0xffffff));
    at(this.cutout, () => headCutout(g));
    at(this.hollow, () => {
      head(g, 0xffffff);
      g.globalCompositeOperation = "destination-out";
      headCutout(g);
      g.globalCompositeOperation = "source-over";
    });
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
      g.arc(128, 128, DISC_RADIUS, 0, TAU);
      g.fill();
    }),
    sparkle: make(96, 96, (g) => {
      g.fillStyle = WHITE;
      star(g, 48, 48, SPARKLE_RADIUS, 14, 4);
      g.fill();
    }),
    ring: make(256, 256, (g) => {
      g.strokeStyle = WHITE;
      g.lineWidth = 16;
      g.beginPath();
      g.arc(128, 128, RING_RADIUS, 0, TAU);
      g.stroke();
    }),
    arrow: make(ARROW.w, ARROW.h, (g) => {
      const u = ARROW.unit;
      const y = ARROW.h / 2;
      g.fillStyle = g.strokeStyle = WHITE;
      polygon(g, [ARROW.x + 0.56 * u, y, ARROW.x - 0.44 * u, y + 0.43 * u, ARROW.x - 0.24 * u, y, ARROW.x - 0.44 * u, y - 0.43 * u]);
      g.fill();
      g.globalCompositeOperation = "destination-out";
      g.lineWidth = 0.075 * u;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(ARROW.x + 0.1 * u, y - 0.12 * u);
      g.lineTo(ARROW.x + 0.1 * u, y + 0.12 * u);
      g.stroke();
    }),
    pill: make(PILL_RADIUS * 3, PILL_RADIUS * 2, (g) => {
      g.fillStyle = WHITE;
      g.beginPath();
      g.roundRect(0, 0, PILL_RADIUS * 3, PILL_RADIUS * 2, PILL_RADIUS);
      g.fill();
    }),
    bar: make(BAR_LENGTH, BAR_THICK + 4, (g) => {
      g.fillStyle = WHITE;
      g.beginPath();
      g.roundRect(0, 2, BAR_LENGTH, BAR_THICK, BAR_THICK / 2);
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
    emblems: Object.fromEntries(Object.entries(EMBLEM_GLYPHS).map(([id, glyph]) => [id, emblem(glyph)])) as Record<EmblemId, Texture>,
    plus: emblem(CURRENCY_GLYPHS.incrementy),
    minus: emblem(CURRENCY_GLYPHS.decrementy),
    drop: emblem(DROPLET),
    toys: TOYS.map((t) => emblem(t.id === "kite" ? KITE.sail : TOY_GLYPHS[t.id])),
    kiteFace: emblem(KITE.face),
    spiral: make(SPIRAL_SIZE, SPIRAL_SIZE, spiral),
    chevron: make(CHEVRON_W, CHEVRON_W / 2 + CHEVRON_PAD, chevron),
  };
}

/** Strokes opaque spiral arms, then fades them toward the centre and the rim. */
function spiral(g: CanvasRenderingContext2D): void {
  const c = SPIRAL_SIZE / 2;
  const reach = c * 0.96;
  g.strokeStyle = WHITE;
  g.lineCap = "round";
  for (let arm = 0; arm < SPIRAL_ARMS; arm++) {
    for (let i = 0; i < SPIRAL_STEPS; i++) {
      const t0 = i / SPIRAL_STEPS;
      const t1 = (i + 1) / SPIRAL_STEPS;
      const a0 = (arm / SPIRAL_ARMS + t0 * SPIRAL_TURNS) * TAU;
      const a1 = (arm / SPIRAL_ARMS + t1 * SPIRAL_TURNS) * TAU;
      g.lineWidth = 4 + 16 * t0;
      g.beginPath();
      g.moveTo(c + Math.cos(a0) * reach * t0, c + Math.sin(a0) * reach * t0);
      g.lineTo(c + Math.cos(a1) * reach * t1, c + Math.sin(a1) * reach * t1);
      g.stroke();
    }
  }
  const fade = g.createRadialGradient(c, c, 0, c, c, reach);
  for (let k = 0; k <= SPIRAL_FADE_STOPS; k++) {
    const s = Math.sin((Math.PI * k) / SPIRAL_FADE_STOPS);
    fade.addColorStop(k / SPIRAL_FADE_STOPS, `rgba(255,255,255,${(s * s).toFixed(3)})`);
  }
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = fade;
  g.fillRect(0, 0, SPIRAL_SIZE, SPIRAL_SIZE);
  g.globalCompositeOperation = "source-over";
}

/** Strokes a right-angled chevron with the stroke share of the Boosters glyph. */
function chevron(g: CanvasRenderingContext2D): void {
  const w = CHEVRON_W - 2 * CHEVRON_PAD;
  const top = CHEVRON_PAD;
  g.strokeStyle = WHITE;
  g.lineCap = g.lineJoin = "round";
  g.lineWidth = w * CHEVRON_STROKE;
  g.beginPath();
  g.moveTo(CHEVRON_PAD, top + w / 2);
  g.lineTo(CHEVRON_W / 2, top);
  g.lineTo(CHEVRON_W - CHEVRON_PAD, top + w / 2);
  g.stroke();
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
