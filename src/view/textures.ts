import { Texture } from "pixi.js";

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
  hood: Texture;
  teeth: Texture;
  eyes: Texture;
  sleepy: Texture;
  pupils: Texture;
  crown: Texture;
  gem: Texture;
  sparkle: Texture;
  ring: Texture;
  wand: Texture;
  glow: Texture;
  face: Texture;
  emblems: Texture[];
}

export const HEAD_W = 256;
export const HEAD_H = 208;
export const CHIN_Y = 152;

function hoodPath(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.moveTo(128, 10);
  g.bezierCurveTo(192, 10, 242, 48, 248, 100);
  g.bezierCurveTo(252, 130, 232, 152, 200, 157);
  g.bezierCurveTo(170, 162, 150, 152, 128, 152);
  g.bezierCurveTo(106, 152, 86, 162, 56, 157);
  g.bezierCurveTo(24, 152, 4, 130, 8, 100);
  g.bezierCurveTo(14, 48, 64, 10, 128, 10);
  g.closePath();
}

function fang(g: CanvasRenderingContext2D, x: number, lean: number, size: number): void {
  g.beginPath();
  g.moveTo(x - 13 * size, 146);
  g.quadraticCurveTo(x - 6 * size + lean, 176, x + lean * 2.4, 150 + 50 * size);
  g.quadraticCurveTo(x + 9 * size + lean, 176, x + 13 * size, 146);
  g.closePath();
  g.fill();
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
    hood: make(HEAD_W, HEAD_H, (g) => {
      g.fillStyle = white;
      hoodPath(g);
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = "rgba(0,0,0,0.2)";
      g.lineWidth = 14;
      hoodPath(g);
      g.stroke();
      g.fillStyle = "rgba(255,255,255,0.0)";
      g.restore();
    }),
    teeth: make(HEAD_W, HEAD_H, (g) => {
      g.fillStyle = white;
      fang(g, 46, -3, 0.8);
      fang(g, 82, -1, 1);
      fang(g, 174, 1, 1);
      fang(g, 210, 3, 0.8);
    }),
    eyes: make(HEAD_W, HEAD_H, (g) => {
      for (const side of [-1, 1]) {
        g.save();
        g.translate(128 + side * 44, 96);
        g.rotate(side * -0.32);
        g.fillStyle = white;
        g.beginPath();
        g.ellipse(0, 0, 27, 21, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
        g.strokeStyle = "rgba(0,43,54,0.78)";
        g.lineWidth = 8;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(128 + side * 74, 64);
        g.quadraticCurveTo(128 + side * 48, 66, 128 + side * 24, 80);
        g.stroke();
        g.fillStyle = "rgba(220,50,47,0.28)";
        g.beginPath();
        g.ellipse(128 + side * 84, 124, 17, 10, 0, 0, Math.PI * 2);
        g.fill();
      }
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
      g.fillStyle = "rgba(220,50,47,0.3)";
      for (const x of [46, 210]) {
        g.beginPath();
        g.ellipse(x, 150, 22, 14, 0, 0, Math.PI * 2);
        g.fill();
      }
    }),
    pupils: make(HEAD_W, HEAD_H, (g) => {
      for (const side of [-1, 1]) {
        const x = 128 + side * 42;
        g.fillStyle = "#002b36";
        g.beginPath();
        g.arc(x, 99, 13, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = white;
        g.beginPath();
        g.arc(x + 4, 94, 4.5, 0, Math.PI * 2);
        g.fill();
      }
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
