import { Texture } from "pixi.js";
import type { SpritePen } from "../duel/pen";
import { DISC_RADIUS, HEAD, head, headPath } from "../textures";

/** Seam grey: the sprite tint multiplies it into a darker shade of the dummy colour. */
const SEAM = "#9a9a9a";
const BODY_SIZE = 2 * DISC_RADIUS + 8;
const STITCH = 4.6;
const STITCH_GAP = 3.8;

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

/** The stitched cloth of the dummy: a head silhouette with a seam inset and a body with a seam ring and a cross stitch. */
export class DummySkin {
  readonly head = bake(HEAD.w, HEAD.h, (g) => {
    const u = HEAD.unit;
    head(g, 0xffffff);
    g.globalCompositeOperation = "source-atop";
    headPath(g, HEAD.w / 2, HEAD.midY + 0.04 * u, 0.74 * u);
    g.setLineDash([0.13 * u, 0.1 * u]);
    g.strokeStyle = SEAM;
    g.lineWidth = 0.065 * u;
    g.lineCap = "round";
    g.stroke();
  });

  readonly body = bake(BODY_SIZE, BODY_SIZE, (g) => {
    const R = DISC_RADIUS;
    const c = BODY_SIZE / 2;
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = "source-atop";
    g.strokeStyle = SEAM;
    g.lineWidth = 0.075 * R;
    g.lineCap = "round";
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
  });
}

/** Draws a cloth rod of width w with a running stitch along its middle. */
export function rod(pen: SpritePen, x0: number, y0: number, x1: number, y1: number, w: number, S: number, tint: number, seam: number, alpha: number): void {
  pen.bar(x0, y0, x1, y1, w, tint, alpha);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < w * 2) return;
  const ux = dx / len;
  const uy = dy / len;
  const dash = STITCH * S;
  const thin = Math.max(0.8, 1.15 * S);
  for (let d = w * 0.6; d + dash < len - w * 0.6; d += dash + STITCH_GAP * S) pen.bar(x0 + ux * d, y0 + uy * d, x0 + ux * (d + dash), y0 + uy * (d + dash), thin, seam, alpha);
}
