import { Rectangle, Texture } from "pixi.js";

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

function make(w: number, h: number, draw: Draw): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  draw(g, w, h);
  const texture = Texture.from(canvas);
  texture.source.autoGenerateMipmaps = true;
  texture.source.scaleMode = "linear";
  texture.source.update();
  return texture;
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
  g.beginPath();
  g.moveTo(108, 20);
  g.lineTo(104, 62);
  g.lineTo(66, 24);
  g.closePath();
  g.fill();
}

export interface Textures {
  disc: Texture;
  sleepy: Texture;
  crown: Texture;
  gem: Texture;
  sparkle: Texture;
  ring: Texture;
  pill: Texture;
  wand: Texture;
  glow: Texture;
  face: Texture;
  emblems: Texture[];
}

export function mix(a: number, b: number, t: number): number {
  const ch = (shift: number): number => {
    const x = (a >> shift) & 255;
    const y = (b >> shift) & 255;
    return Math.round(x + (y - x) * t) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

const css = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;

/** Arrowhead frame in texture pixels; the node sits at (w / 2, midY), the tip at tipY. */
export const HEAD = {
  w: 256,
  h: 240,
  unit: 88,
  midY: 136,
  tipY: 22,
} as const;

const PAD = 16;
const CELL_W = HEAD.w + PAD;
const CELL_H = HEAD.h + PAD;
const PER_ROW = 7;
export const HEAD_TONES = 7;

function head(g: CanvasRenderingContext2D, color: number, eye: number, eyes: "open" | "closed" | "none"): void {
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
  private readonly base = Texture.from(Object.assign(document.createElement("canvas"), { width: 2048, height: 1024 }));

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
    return this.frame((n % PER_ROW) * CELL_W + PAD / 2, Math.floor(n / PER_ROW) * CELL_H + PAD / 2, HEAD.w, HEAD.h);
  }

  private frame(x: number, y: number, w: number, h: number): Texture {
    return new Texture({ source: this.base.source, frame: new Rectangle(x, y, w, h) });
  }

  private draw(t: Texture, paint: (g: CanvasRenderingContext2D) => void): void {
    const g = (this.base.source.resource as HTMLCanvasElement).getContext("2d")!;
    g.save();
    g.translate(t.frame.x, t.frame.y);
    paint(g);
    g.restore();
  }

  /** Repaints every head; tone i takes colors[i], its ghost takes ghosts[i]. */
  paint(colors: ArrayLike<number>, ghosts: ArrayLike<number>, eye: number): void {
    const canvas = this.base.source.resource as HTMLCanvasElement;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < HEAD_TONES; i++) {
      this.draw(this.open[i], (g) => head(g, colors[i], eye, "open"));
      this.draw(this.closed[i], (g) => head(g, colors[i], eye, "closed"));
      this.draw(this.ghost[i], (g) => head(g, ghosts[i], eye, "none"));
    }
    this.base.source.update();
  }
}

export function createTextures(): Textures {
  const white = "#ffffff";
  return {
    disc: make(256, 256, (g) => {
      g.fillStyle = white;
      g.beginPath();
      g.arc(128, 128, 124, 0, Math.PI * 2);
      g.fill();
    }),
    face: make(256, 256, (g) => {
      g.fillStyle = white;
      for (const x of [86, 170]) {
        g.beginPath();
        g.ellipse(x, 112, 27, 31, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#002b36";
      for (const x of [90, 166]) {
        g.beginPath();
        g.arc(x, 116, 14, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = "rgba(0,43,54,0.75)";
      g.lineWidth = 9;
      g.lineCap = "round";
      g.beginPath();
      g.arc(128, 150, 24, Math.PI * 0.2, Math.PI * 0.8);
      g.stroke();
    }),
    sleepy: make(256, 256, (g) => {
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
    crown: make(128, 96, (g) => {
      g.fillStyle = white;
      g.beginPath();
      g.moveTo(10, 88);
      g.lineTo(4, 26);
      g.lineTo(38, 54);
      g.lineTo(64, 8);
      g.lineTo(90, 54);
      g.lineTo(124, 26);
      g.lineTo(118, 88);
      g.closePath();
      g.fill();
    }),
    gem: make(96, 96, (g) => {
      g.fillStyle = white;
      g.beginPath();
      g.moveTo(48, 4);
      g.lineTo(92, 48);
      g.lineTo(48, 92);
      g.lineTo(4, 48);
      g.closePath();
      g.fill();
    }),
    sparkle: make(96, 96, (g) => {
      g.fillStyle = white;
      star(g, 48, 48, 46, 14, 4);
      g.fill();
    }),
    ring: make(256, 256, (g) => {
      g.strokeStyle = white;
      g.lineWidth = 16;
      g.beginPath();
      g.arc(128, 128, 114, 0, Math.PI * 2);
      g.stroke();
    }),
    pill: make(48, 32, (g) => {
      g.fillStyle = white;
      g.beginPath();
      g.roundRect(0, 0, 48, 32, 16);
      g.fill();
    }),
    wand: make(128, 128, (g) => {
      g.fillStyle = white;
      star(g, 64, 64, 60, 26, 5);
      g.fill();
    }),
    glow: make(256, 256, (g) => {
      const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
    }),
    emblems: [club, note, flame, drop, arrow].map((draw) =>
      make(128, 128, (g) => {
        g.fillStyle = white;
        g.strokeStyle = white;
        g.lineWidth = 12;
        g.lineCap = "round";
        g.lineJoin = "round";
        draw(g);
      }),
    ),
  };
}
