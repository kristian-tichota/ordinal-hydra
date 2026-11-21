import { Container, Rectangle, Sprite, Texture } from "pixi.js";

type Draw = (g: CanvasRenderingContext2D) => void;

export const DISC_RADIUS = 124;
export const RING_RADIUS = 114;
export const SPARKLE_RADIUS = 46;
export const GLOW_SIZE = 256;
export const SLEEPY_SIZE = 256;
export const CROWN_WIDTH = 128;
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
const PER_ROW = 7;

export interface Textures {
  disc: Texture;
  sleepy: Texture;
  crown: Texture;
  gem: Texture;
  sparkle: Texture;
  ring: Texture;
  pill: Texture;
  bar: Texture;
  glow: Texture;
  emblems: Texture[];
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

function club(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.moveTo(34, 104);
  g.lineTo(70, 60);
  g.stroke();
  g.beginPath();
  g.ellipse(84, 42, 30, 22, -0.8, 0, Math.PI * 2);
  g.fill();
}

function note(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.ellipse(46, 96, 20, 15, -0.4, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(63, 92);
  g.lineTo(63, 26);
  g.lineTo(100, 40);
  g.stroke();
}

function flame(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.moveTo(64, 10);
  g.bezierCurveTo(112, 56, 104, 118, 64, 118);
  g.bezierCurveTo(24, 118, 20, 74, 46, 54);
  g.bezierCurveTo(50, 72, 62, 66, 64, 10);
  g.fill();
}

function drop(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.moveTo(64, 12);
  g.bezierCurveTo(100, 62, 104, 114, 64, 114);
  g.bezierCurveTo(24, 114, 28, 62, 64, 12);
  g.fill();
}

function arrow(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.moveTo(22, 106);
  g.lineTo(98, 30);
  g.stroke();
  polygon(g, [108, 20, 104, 62, 66, 24]);
  g.fill();
}

function trio(g: CanvasRenderingContext2D): void {
  for (const [x, y] of [[64, 30], [32, 88], [96, 88]]) {
    g.beginPath();
    g.arc(x, y, 20, 0, Math.PI * 2);
    g.fill();
  }
}

function apple(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.arc(64, 74, 38, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(64, 40);
  g.lineTo(70, 14);
  g.stroke();
  g.beginPath();
  g.ellipse(86, 22, 14, 7, -0.5, 0, Math.PI * 2);
  g.fill();
}

type Eyes = "open" | "closed" | "none";

function head(g: CanvasRenderingContext2D, color: number, eye: number, eyes: Eyes): void {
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
  if (eyes === "none") return;
  g.fillStyle = css(eye);
  for (const side of [-1, 1]) {
    g.beginPath();
    if (eyes === "open") g.ellipse(x + side * 0.42 * u, y + 0.05 * u, 0.08 * u, 0.24 * u, side * 0.12, 0, Math.PI * 2);
    else g.ellipse(x + side * 0.42 * u, y + 0.12 * u, 0.12 * u, 0.04 * u, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** Pre-colored arrowheads per tone: open-eyed, blinking and eyeless. */
export class HydraAtlas {
  readonly open: Texture[] = [];
  readonly closed: Texture[] = [];
  readonly ghost: Texture[] = [];
  private readonly canvas = Object.assign(document.createElement("canvas"), { width: 2048, height: 1024 });
  private readonly base = Texture.from(this.canvas);

  constructor() {
    this.base.source.autoGenerateMipmaps = true;
    this.base.source.scaleMode = "linear";
    for (let i = 0; i < HEAD_TONES; i++) {
      this.open.push(this.cell(i * 3));
      this.closed.push(this.cell(i * 3 + 1));
      this.ghost.push(this.cell(i * 3 + 2));
    }
  }

  private cell(n: number): Texture {
    const frame = new Rectangle((n % PER_ROW) * CELL_W + PAD / 2, Math.floor(n / PER_ROW) * CELL_H + PAD / 2, HEAD.w, HEAD.h);
    return new Texture({ source: this.base.source, frame });
  }

  private draw(g: CanvasRenderingContext2D, cell: Texture, color: number, eye: number, eyes: Eyes): void {
    g.save();
    g.translate(cell.frame.x, cell.frame.y);
    head(g, color, eye, eyes);
    g.restore();
  }

  /** Repaints every head; tone i takes colors[i], its ghost takes ghosts[i]. */
  paint(colors: ArrayLike<number>, ghosts: ArrayLike<number>, eye: number): void {
    const g = this.canvas.getContext("2d")!;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = 0; i < HEAD_TONES; i++) {
      this.draw(g, this.open[i], colors[i], eye, "open");
      this.draw(g, this.closed[i], colors[i], eye, "closed");
      this.draw(g, this.ghost[i], ghosts[i], eye, "none");
    }
    this.base.source.update();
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
    crown: make(CROWN_WIDTH, 96, (g) => {
      g.fillStyle = WHITE;
      polygon(g, [10, 88, 4, 26, 38, 54, 64, 8, 90, 54, 124, 26, 118, 88]);
      g.fill();
    }),
    gem: make(96, 96, (g) => {
      g.fillStyle = WHITE;
      polygon(g, [48, 4, 92, 48, 48, 92, 4, 48]);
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
    emblems: [club, note, flame, drop, arrow, trio, apple].map((draw) =>
      make(EMBLEM_SIZE, EMBLEM_SIZE, (g) => {
        g.fillStyle = WHITE;
        g.strokeStyle = WHITE;
        g.lineWidth = 12;
        g.lineCap = "round";
        g.lineJoin = "round";
        draw(g);
      }),
    ),
  };
}
