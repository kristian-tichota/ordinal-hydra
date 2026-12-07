import { Graphics } from "pixi.js";
import { SOLARIZED } from "../config";
import { mix, TAU } from "./num";
import { EyeBrain, EyeDraw, type EyeInput } from "./eye";
import { Spring } from "./spring";

type Feel = "idle" | "blink" | "happy" | "excited" | "sleepy";

export interface FaceInput {
  cx: number;
  cy: number;
  coreR: number;
  maxR: number;
  dark: boolean;
  asleep: boolean;
  excited: boolean;
  wrote: boolean;
  carrying: boolean;
  watch: number;
}

const HAPPY_FOR = 1.3;

/** Slit-eyed face on the Oracle machine; variant 0 draws nothing. */
export class MachineFace {
  readonly gfx = new Graphics();
  variant = 0;
  excite = false;
  readonly brain = new EyeBrain();
  private readonly eyeDraw = new EyeDraw();
  private t = 0;
  private nextBlink = 2.2;
  private blinkAt = -9;
  private happyAt = -9;
  private readonly gx = new Spring();
  private readonly gy = new Spring();
  private readonly turn = new Spring();
  private readonly pop = new Spring();

  /** Core radius the machine should use for this variant. */
  coreScale(): number {
    return this.variant === 2 ? 1.25 : this.variant === 4 ? 1.1 : 1;
  }

  /** Draws the behaving lens eye inside the core. */
  lens(f: EyeInput, dark: boolean, dt: number): void {
    this.gfx.clear();
    const pose = this.brain.update(f, dt);
    this.eyeDraw.draw(this.gfx, pose, f.cx, f.cy, f.L, dark);
  }

  update(f: FaceInput, dt: number): void {
    const g = this.gfx;
    g.clear();
    if (this.variant === 0) return;
    this.t += dt;
    const t = this.t;
    if (f.wrote) this.happyAt = t;
    if (t > this.nextBlink) {
      this.blinkAt = t;
      this.nextBlink = t + 2.4 + ((t * 7.13) % 3.4);
    }
    const happy = t - this.happyAt < HAPPY_FOR;
    const feel: Feel = f.asleep ? "sleepy" : happy ? "happy" : t - this.blinkAt < 0.14 ? "blink" : (f.excited || this.excite) ? "excited" : "idle";
    const east = happy;
    const lookX = f.asleep ? 0 : east ? 1 : Math.cos(f.watch) * 0.8;
    const lookY = f.asleep ? 0.6 : east ? 0 : Math.sin(f.watch) * 0.8;
    const gx = this.gx.step(lookX, 7, dt);
    const gy = this.gy.step(lookY, 7, dt);
    const bump = this.pop.step(happy && t - this.happyAt < 0.25 ? 1 : 0, 14, dt);
    const breathe = f.asleep ? 1 + 0.012 * Math.sin(t * 1.1) : 1 + 0.02 * Math.sin(t * 1.7);
    const violet = SOLARIZED.violet;
    const eyeCol = f.dark ? SOLARIZED.base3 : SOLARIZED.base03;
    const bg = f.dark ? SOLARIZED.base03 : SOLARIZED.base3;

    if (this.variant === 1 || this.variant === 2) {
      g.circle(f.cx, f.cy, f.coreR - 0.9);
      g.fill({ color: violet });
      const u = (this.variant === 1 ? f.coreR * 0.8 : f.coreR * 0.62) * breathe * (1 + 0.12 * bump);
      const ey = this.variant === 1 ? f.cy - f.coreR * 0.04 : f.cy - f.coreR * 0.26;
      this.eyes(g, f.cx, ey, u, 0, feel, eyeCol, violet, gx, gy);
      return;
    }
    if (this.variant >= 5) {
      this.digital(g, f, feel, gx, gy, bump);
      return;
    }
    if (this.variant === 3) {
      const u = f.maxR * 0.36;
      const ex = f.maxR * 0.36;
      const ey = f.cy - f.maxR * 0.16;
      const ink = f.dark ? mix(violet, SOLARIZED.base3, 0.35) : mix(violet, SOLARIZED.base03, 0.35);
      for (const side of [-1, 1]) {
        this.eye(g, f.cx + side * ex, ey, u, side, 0, feel, bg, bg, gx, gy, 0.07 * u);
        this.eye(g, f.cx + side * ex, ey, u, side, 0, feel, ink, bg, gx, gy, 0);
      }
      return;
    }
    const aim = f.asleep ? Math.PI * 0.35 : east ? 0 : f.watch;
    const cur = this.turn.value;
    const goal = cur + Math.atan2(Math.sin(aim - cur), Math.cos(aim - cur));
    const a = this.turn.step(goal, 5, dt);
    const u = f.coreR * 0.66 * breathe * (1 + 0.1 * bump);
    const ca = Math.cos(a + Math.PI / 2);
    const sa = Math.sin(a + Math.PI / 2);
    const at = (x: number, y: number): [number, number] => [f.cx + x * ca - y * sa, f.cy + 0.12 * u + x * sa + y * ca];
    const tip = at(0, -1.3 * u);
    const wr = at(1.05 * u, 0.75 * u);
    const nc = at(0, 0.25 * u);
    const wl = at(-1.05 * u, 0.75 * u);
    g.moveTo(tip[0], tip[1]);
    g.lineTo(wr[0], wr[1]);
    g.quadraticCurveTo(nc[0], nc[1], wl[0], wl[1]);
    g.closePath();
    g.fill({ color: violet });
    g.stroke({ width: 0.35 * u, color: violet, join: "round" });
    const [hx, hy] = at(0, 0);
    this.eyes(g, hx, hy, u, a + Math.PI / 2, feel, eyeCol, violet, 0, 0);
  }

  /** Digital faces on a dark screen inside the core: 5 lens, 6 pixel eyes, 7 visor. */
  private digital(g: Graphics, f: FaceInput, feel: Feel, gx: number, gy: number, bump: number): void {
    const t = this.t;
    const L = f.coreR * 0.6;
    const { cx, cy } = f;
    const screen = f.dark ? 0x001c24 : SOLARIZED.base02;
    const violet = SOLARIZED.violet;
    const hot = mix(violet, SOLARIZED.base3, 0.45);
    const core = mix(violet, SOLARIZED.base3, 0.85);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
    g.circle(cx, cy, L);
    g.fill({ color: screen });
    g.stroke({ width: 1.2, color: violet, alpha: 0.55 });
    if (this.variant === 5) {
      if (feel === "sleepy") {
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3));
        g.ellipse(cx, cy + L * 0.22, L * 0.3, L * 0.07);
        g.fill({ color: violet, alpha: a });
        return;
      }
      const ox = cx + gx * L * 0.26;
      const oy = cy + gy * L * 0.26;
      const ir = L * 0.42 * (feel === "excited" ? 1.22 : 1) * (1 + 0.15 * bump) * (1 + 0.03 * pulse);
      if (feel === "happy") {
        g.arc(ox, oy + ir * 0.55, ir * 0.85, Math.PI * 1.18, Math.PI * 1.82);
        g.stroke({ width: ir * 0.7, color: violet, alpha: 0.35, cap: "round" });
        g.arc(ox, oy + ir * 0.55, ir * 0.85, Math.PI * 1.18, Math.PI * 1.82);
        g.stroke({ width: ir * 0.36, color: hot, cap: "round" });
        return;
      }
      const sy = feel === "blink" ? 0.12 : 1;
      g.ellipse(ox, oy, ir * 1.45, ir * 1.45 * sy);
      g.fill({ color: violet, alpha: 0.16 + 0.06 * pulse });
      g.ellipse(ox, oy, ir * 1.15, ir * 1.15 * sy);
      g.fill({ color: violet, alpha: 0.32 });
      g.ellipse(ox, oy, ir, ir * sy);
      g.fill({ color: violet });
      g.ellipse(ox, oy, ir * 0.55, ir * 0.55 * sy);
      g.fill({ color: hot });
      g.ellipse(ox, oy, ir * 0.22, ir * 0.22 * sy);
      g.fill({ color: core });
      return;
    }
    if (this.variant === 6) {
      const px = L * 0.2;
      const cell = (i: number, j: number, ex: number, ey: number, a = 1): void => {
        g.rect(ex + i * px - px * 0.42, ey + j * px - px * 0.42, px * 0.84, px * 0.84);
        g.fill({ color: hot, alpha: a });
      };
      const qx = Math.round(gx * 1.2) * px * 0.5;
      const qy = Math.round(gy * 1.2) * px * 0.5;
      for (const side of [-1, 1]) {
        const ex = cx + side * L * 0.36 + qx;
        const ey = cy + qy;
        if (feel === "sleepy") {
          const a = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.3));
          cell(-0.5, 1, ex, ey, a);
          cell(0.5, 1, ex, ey, a);
        } else if (feel === "blink") {
          cell(-0.5, 0.5, ex, ey);
          cell(0.5, 0.5, ex, ey);
        } else if (feel === "happy") {
          cell(-1, 0, ex, ey);
          cell(0, -1, ex, ey);
          cell(1, 0, ex, ey);
        } else {
          const rows = feel === "excited" ? [-1.5, -0.5, 0.5, 1.5] : [-1, 0, 1];
          for (const j of rows) {
            cell(-0.5, j, ex, ey);
            cell(0.5, j, ex, ey);
          }
        }
      }
      return;
    }
    const slotW = L * 0.8;
    const slotH = L * 0.22;
    g.roundRect(cx - slotW, cy - slotH, slotW * 2, slotH * 2, slotH);
    g.fill({ color: 0x000000, alpha: 0.35 });
    if (feel === "sleepy") {
      g.ellipse(cx, cy, L * 0.14, L * 0.07);
      g.fill({ color: violet, alpha: 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3)) });
      return;
    }
    if (feel === "happy") {
      g.arc(cx, cy + L * 0.5, L * 0.62, Math.PI * 1.25, Math.PI * 1.75);
      g.stroke({ width: L * 0.2, color: violet, alpha: 0.4, cap: "round" });
      g.arc(cx, cy + L * 0.5, L * 0.62, Math.PI * 1.25, Math.PI * 1.75);
      g.stroke({ width: L * 0.1, color: hot, cap: "round" });
      return;
    }
    const dx = cx + clampUnit(gx) * (slotW - L * 0.28);
    const w = L * (feel === "excited" ? 0.36 : 0.26) * (1 + 0.15 * bump);
    const h = slotH * (feel === "blink" ? 0.25 : 0.82);
    g.ellipse(dx, cy, w * 1.5, h * 1.35);
    g.fill({ color: violet, alpha: 0.18 + 0.08 * pulse });
    g.ellipse(dx, cy, w, h);
    g.fill({ color: violet });
    g.ellipse(dx, cy, w * 0.5, h * 0.55);
    g.fill({ color: core });
  }

  private eyes(g: Graphics, x: number, y: number, u: number, rot: number, feel: Feel, col: number, under: number, gx: number, gy: number): void {
    this.eye(g, x, y, u, -1, rot, feel, col, under, gx, gy, 0);
    this.eye(g, x, y, u, 1, rot, feel, col, under, gx, gy, 0);
  }

  /** One eye of the hydra set at head origin (x, y), scale u, turned by rot; grow widens it into a halo. */
  private eye(g: Graphics, x: number, y: number, u: number, side: number, rot: number, feel: Feel, col: number, under: number, gx: number, gy: number, grow: number): void {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const ox = side * 0.42 * u + gx * 0.09 * u;
    const oy = 0.05 * u + gy * 0.07 * u;
    const P = (lx: number, ly: number): [number, number] => [x + (ox + lx) * c - (oy + ly) * s, y + (ox + lx) * s + (oy + ly) * c];
    const ellipse = (dx: number, dy: number, rx: number, ry: number, tilt: number, from = 0, to = TAU): number[] => {
      const pts: number[] = [];
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const n = 22;
      for (let i = 0; i <= n; i++) {
        const q = from + ((to - from) * i) / n;
        const ex = Math.cos(q) * (rx + grow);
        const ey = Math.sin(q) * (ry + grow);
        const [px, py] = P(dx + ex * ct - ey * st, dy + ex * st + ey * ct);
        pts.push(px, py);
      }
      return pts;
    };
    switch (feel) {
      case "happy": {
        const pts = ellipse(0, 0.17 * u, 0.14 * u, 0.14 * u, 0, Math.PI * 1.15, Math.PI * 1.85);
        g.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.stroke({ width: 0.1 * u + grow * 2, color: col, cap: "round" });
        return;
      }
      case "excited":
        g.poly(ellipse(0, -0.02 * u, 0.12 * u, 0.29 * u, side * 0.12)).fill({ color: col });
        if (grow === 0) g.poly(ellipse(-side * 0.03 * u, -0.13 * u, 0.05 * u, 0.05 * u, 0)).fill({ color: under });
        return;
      case "sleepy":
        g.poly(ellipse(0, 0.07 * u, 0.12 * u, 0.13 * u, 0, 0, Math.PI)).fill({ color: col });
        return;
      case "blink":
        g.poly(ellipse(0, 0.07 * u, 0.12 * u, 0.04 * u, 0)).fill({ color: col });
        return;
      default:
        g.poly(ellipse(0, 0, 0.08 * u, 0.24 * u, side * 0.12)).fill({ color: col });
    }
  }
}

function clampUnit(x: number): number {
  return Math.max(-1, Math.min(1, x));
}
