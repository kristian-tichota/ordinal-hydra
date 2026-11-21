import { Rectangle, Texture } from "pixi.js";
import { SOLARIZED } from "../config";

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

/** Head frame geometry in texture pixels; the crown points toward -y. */
export const HEAD = {
  w: 256,
  h: 240,
  unit: 84,
  socketY: 180,
  eyeY: 116,
  eyeDX: 58,
  topY: 28,
  midY: 120,
} as const;

/** Body frame geometry in texture pixels; the root node sits at the anchor. */
export const BODY = {
  w: 736,
  h: 336,
  anchorX: 288,
  anchorY: 132,
  bottomY: 312,
} as const;

const PAD = 16;
const CELL_W = HEAD.w + PAD;
const CELL_H = HEAD.h + PAD;
const PER_ROW = 7;
const HEAD_TONES = 7;

function disc(g: CanvasRenderingContext2D, color: number, x: number, y: number, r: number): void {
  g.fillStyle = css(color);
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function head(g: CanvasRenderingContext2D, color: number, eyes: "open" | "closed" | "none"): void {
  g.fillStyle = css(color);
  g.beginPath();
  g.moveTo(128, 24);
  g.bezierCurveTo(168, 24, 220, 90, 220, 120);
  g.bezierCurveTo(220, 150, 168, 216, 128, 216);
  g.bezierCurveTo(88, 216, 36, 150, 36, 120);
  g.bezierCurveTo(36, 90, 88, 24, 128, 24);
  g.fill();
  for (const side of [-1, 1]) {
    const x = HEAD.w / 2 + side * HEAD.eyeDX;
    if (eyes === "open") disc(g, mix(SOLARIZED.yellow, SOLARIZED.base3, 0.4), x, HEAD.eyeY, 18);
    if (eyes !== "closed") continue;
    g.strokeStyle = css(SOLARIZED.base03);
    g.lineWidth = 7;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x - 13, HEAD.eyeY);
    g.lineTo(x + 13, HEAD.eyeY);
    g.stroke();
  }
}

function body(g: CanvasRenderingContext2D, color: number): void {
  g.fillStyle = css(color);
  for (let i = 0; i <= 80; i++) {
    const u = i / 80;
    const v = 1 - u;
    const x = v * v * v * 500 + 3 * v * v * u * 598 + 3 * v * u * u * 688 + u * u * u * 654;
    const y = v * v * v * 262 + 3 * v * v * u * 278 + 3 * v * u * u * 242 + u * u * u * 142;
    g.beginPath();
    g.arc(x, y, 26 * v + 2, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.moveTo(288, 40);
  g.bezierCurveTo(430, 40, 556, 132, 556, 236);
  g.bezierCurveTo(556, 292, 520, 312, 460, 312);
  g.lineTo(116, 312);
  g.bezierCurveTo(56, 312, 20, 292, 20, 236);
  g.bezierCurveTo(20, 132, 146, 40, 288, 40);
  g.closePath();
  g.fill();
}

/** Pre-colored hydra parts: open-eyed, blinking and eyeless heads per tone, plus the body. */
export class HydraAtlas {
  readonly open: Texture[] = [];
  readonly closed: Texture[] = [];
  readonly ghost: Texture[] = [];
  readonly pupils: Texture;
  readonly body: Texture;
  private readonly heads = Texture.from(Object.assign(document.createElement("canvas"), { width: 2048, height: 1024 }));
  private readonly trunk = Texture.from(Object.assign(document.createElement("canvas"), { width: 1024, height: 512 }));
  private readonly at = new Map<Texture, [HTMLCanvasElement, number, number]>();

  constructor() {
    for (const base of [this.heads, this.trunk]) {
      base.source.autoGenerateMipmaps = true;
      base.source.scaleMode = "linear";
    }
    for (let i = 0; i < HEAD_TONES; i++) {
      this.open.push(this.cell(i * 3));
      this.closed.push(this.cell(i * 3 + 1));
      this.ghost.push(this.cell(i * 3 + 2));
    }
    this.pupils = this.frame(this.heads, PAD / 2, Math.ceil((HEAD_TONES * 3) / PER_ROW) * CELL_H + PAD / 2, 192, 48);
    this.body = this.frame(this.trunk, PAD / 2, PAD / 2, BODY.w, BODY.h);
  }

  private cell(n: number): Texture {
    return this.frame(this.heads, (n % PER_ROW) * CELL_W + PAD / 2, Math.floor(n / PER_ROW) * CELL_H + PAD / 2, HEAD.w, HEAD.h);
  }

  private frame(base: Texture, x: number, y: number, w: number, h: number): Texture {
    const t = new Texture({ source: base.source, frame: new Rectangle(x, y, w, h) });
    this.at.set(t, [base.source.resource as HTMLCanvasElement, x, y]);
    return t;
  }

  private draw(t: Texture, paint: (g: CanvasRenderingContext2D) => void): void {
    const [canvas, x, y] = this.at.get(t)!;
    const g = canvas.getContext("2d")!;
    g.save();
    g.translate(x, y);
    paint(g);
    g.restore();
  }

  /** Repaints every part; heads take colors[0..HEAD_TONES), the body takes bodyColor. */
  paint(colors: ArrayLike<number>, bodyColor: number): void {
    for (const base of [this.heads, this.trunk]) {
      const canvas = base.source.resource as HTMLCanvasElement;
      canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    }
    for (let i = 0; i < HEAD_TONES; i++) {
      this.draw(this.open[i], (g) => head(g, colors[i], "open"));
      this.draw(this.closed[i], (g) => head(g, colors[i], "closed"));
      this.draw(this.ghost[i], (g) => head(g, mix(colors[i], SOLARIZED.base03, 0.22), "none"));
    }
    this.draw(this.pupils, (g) => {
      g.fillStyle = css(SOLARIZED.base03);
      for (const x of [96 - HEAD.eyeDX, 96 + HEAD.eyeDX]) {
        g.beginPath();
        g.ellipse(x, 24, 4.5, 13.5, 0, 0, Math.PI * 2);
        g.fill();
      }
    });
    this.draw(this.body, (g) => body(g, bodyColor));
    this.heads.source.update();
    this.trunk.source.update();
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
