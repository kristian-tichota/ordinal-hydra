import { Texture } from "pixi.js";
import type { SpritePen } from "../duel/pen";
import { DISC_RADIUS, HEAD, head, headPath } from "../textures";

export const STITCH = 0;
export const BURLAP = 1;
export const GRAIN = 2;
export const SKINS = 3;

/** Detail greys: the sprite tint multiplies them into darker shades of the dummy colour. */
const SEAM = "#9a9a9a";
const WEAVE = "#c4c4c4";
const RING = "#b0b0b0";
const BODY_SIZE = 2 * DISC_RADIUS + 8;

type Draw = (g: CanvasRenderingContext2D) => void;

function bake(w: number, h: number, draw: Draw): Texture {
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

/** Fills a basket weave of short dashes over the whole canvas. */
function weave(g: CanvasRenderingContext2D, w: number, h: number, step: number): void {
  g.strokeStyle = WEAVE;
  g.lineWidth = step * 0.34;
  g.lineCap = "round";
  g.beginPath();
  for (let y = step / 2, row = 0; y < h; y += step, row++) {
    for (let x = step / 2, col = 0; x < w; x += step, col++) {
      const across = (row + col) % 2 === 0;
      const d = step * 0.3;
      if (across) {
        g.moveTo(x - d, y);
        g.lineTo(x + d, y);
      } else {
        g.moveTo(x, y - d);
        g.lineTo(x, y + d);
      }
    }
  }
  g.stroke();
}

/** Adds the detail of a skin over a head silhouette. */
function headDetail(g: CanvasRenderingContext2D, skin: number): void {
  const u = HEAD.unit;
  const cx = HEAD.w / 2;
  const cy = HEAD.midY;
  g.lineCap = "round";
  if (skin === STITCH) {
    headPath(g, cx, cy + 0.04 * u, 0.74 * u);
    g.setLineDash([0.13 * u, 0.1 * u]);
    g.strokeStyle = SEAM;
    g.lineWidth = 0.065 * u;
    g.stroke();
    g.setLineDash([]);
    return;
  }
  if (skin === BURLAP) return weave(g, HEAD.w, HEAD.h, 0.17 * u);
  g.strokeStyle = RING;
  g.lineWidth = 0.045 * u;
  for (let k = -2; k <= 2; k++) {
    const x = cx + k * 0.24 * u;
    g.beginPath();
    g.moveTo(cx + k * 0.05 * u, cy - 1.2 * u);
    g.bezierCurveTo(x + 0.05 * u * k, cy - 0.5 * u, x - 0.06 * u, cy + 0.1 * u, cx + k * 0.42 * u, cy + 0.9 * u);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(cx + 0.22 * u, cy + 0.42 * u, 0.1 * u, 0.05 * u, 0.3, 0, Math.PI * 2);
  g.stroke();
}

/** Adds the detail of a skin over a body disc. */
function bodyDetail(g: CanvasRenderingContext2D, skin: number): void {
  const R = DISC_RADIUS;
  const c = BODY_SIZE / 2;
  g.lineCap = "round";
  if (skin === STITCH) {
    g.strokeStyle = SEAM;
    g.lineWidth = 0.075 * R;
    g.setLineDash([0.16 * R, 0.12 * R]);
    g.beginPath();
    g.arc(c, c, 0.72 * R, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    const d = 0.16 * R;
    g.beginPath();
    g.moveTo(c - d, c - d);
    g.lineTo(c + d, c + d);
    g.moveTo(c + d, c - d);
    g.lineTo(c - d, c + d);
    g.stroke();
    return;
  }
  if (skin === BURLAP) {
    weave(g, BODY_SIZE, BODY_SIZE, 0.2 * R);
    g.strokeStyle = SEAM;
    g.lineWidth = 0.07 * R;
    g.beginPath();
    g.arc(c, c, 0.66 * R, 0, Math.PI * 2);
    g.stroke();
    return;
  }
  g.strokeStyle = RING;
  g.lineWidth = 0.05 * R;
  for (const r of [0.22, 0.46, 0.7]) {
    g.beginPath();
    g.ellipse(c + 0.04 * R, c - 0.03 * R, r * R, r * R * 0.92, 0.4, 0, Math.PI * 2);
    g.stroke();
  }
}

/** Head silhouettes and body discs of each dummy skin, white with grey detail for tinting. */
export class DummySkin {
  readonly heads: Texture[] = [];
  readonly bodies: Texture[] = [];

  constructor() {
    for (let k = 0; k < SKINS; k++) {
      this.heads.push(
        bake(HEAD.w, HEAD.h, (g) => {
          head(g, 0xffffff);
          g.globalCompositeOperation = "source-atop";
          headDetail(g, k);
        }),
      );
      this.bodies.push(
        bake(BODY_SIZE, BODY_SIZE, (g) => {
          g.fillStyle = "#ffffff";
          g.beginPath();
          g.arc(BODY_SIZE / 2, BODY_SIZE / 2, DISC_RADIUS, 0, Math.PI * 2);
          g.fill();
          g.globalCompositeOperation = "source-atop";
          bodyDetail(g, k);
        }),
      );
    }
  }
}

/** Draws a rod of width w with the detail of a skin: a running stitch, twine wraps, or grain. */
export function rod(pen: SpritePen, skin: number, x0: number, y0: number, x1: number, y1: number, w: number, S: number, tint: number, detail: number, alpha: number): void {
  pen.bar(x0, y0, x1, y1, w, tint, alpha);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < w * 2) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const thin = Math.max(0.8, 1.15 * S);
  if (skin === STITCH) {
    const dash = 4.6 * S;
    const gap = 3.8 * S;
    for (let d = w * 0.6; d + dash < len - w * 0.6; d += dash + gap) pen.bar(x0 + ux * d, y0 + uy * d, x0 + ux * (d + dash), y0 + uy * (d + dash), thin, detail, alpha);
    return;
  }
  if (skin === BURLAP) {
    const step = 6.5 * S;
    const h = w * 0.42;
    for (let d = w * 0.7; d < len - w * 0.7; d += step) {
      const cx = x0 + ux * d;
      const cy = y0 + uy * d;
      pen.bar(cx - nx * h - ux * h * 0.8, cy - ny * h - uy * h * 0.8, cx + nx * h + ux * h * 0.8, cy + ny * h + uy * h * 0.8, thin, detail, alpha * 0.8);
    }
    return;
  }
  const off = w * 0.2;
  const inset = w * 0.8;
  pen.bar(x0 + nx * off + ux * inset, y0 + ny * off + uy * inset, x1 + nx * off - ux * inset * 1.6, y1 + ny * off - uy * inset * 1.6, thin * 0.8, detail, alpha * 0.8);
  pen.bar(x0 - nx * off + ux * inset * 2, y0 - ny * off + uy * inset * 2, x1 - nx * off - ux * inset, y1 - ny * off - uy * inset, thin * 0.8, detail, alpha * 0.8);
}
