import { Container, Sprite } from "pixi.js";
import { SOLARIZED, VIEW } from "../config";
import type { Heartbeat } from "./body";
import type { Palette } from "./palette";
import { FREE, SLOTS, Slots } from "./slots";
import { CROWN_WIDTH, DISC_RADIUS, HEAD, HydraAtlas, type Textures, centered } from "./textures";
import { BHO, PLAIN } from "./tree";

const TAU = Math.PI * 2;
const HEAD_ANCHOR = HEAD.midY / HEAD.h;
const TIP = HEAD.midY - HEAD.tipY;
const SHOWN = 0.3;
const BLINK_SECONDS = 0.13;
const LAG = 0.35;
const TURN = 0.7;
const GHOST_BACK = 0.75;
const GHOST_SCALE = 0.88;

function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

/** Per-node sprites: knot discs, arrowheads with a ghost copy, and crowns. */
export class Heads {
  readonly layer = new Container();
  private readonly atlas = new HydraAtlas();
  private readonly ghost: Sprite[] = [];
  private readonly core: Sprite[] = [];
  private readonly crown: Sprite[] = [];

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < SLOTS; i++) {
      const ghost = centered(this.atlas.ghost[0], this.layer);
      ghost.anchor.set(0.5, HEAD_ANCHOR);
      const core = centered(tex.disc, this.layer);
      const crown = centered(tex.crown, this.layer);
      crown.anchor.set(0.5, 1);
      ghost.visible = core.visible = crown.visible = false;
      this.ghost.push(ghost);
      this.core.push(core);
      this.crown.push(crown);
    }
  }

  setTheme(palette: Palette): void {
    this.atlas.paint(palette.head, palette.ghost, palette.eye);
  }

  /** Dresses slot s as an arrowhead or a knot of the given tone. */
  paint(s: number, tone: number, leaf: boolean, kind: number, knotTint: number): void {
    const core = this.core[s];
    core.texture = leaf ? this.atlas.open[tone] : this.tex.disc;
    core.anchor.set(0.5, leaf ? HEAD_ANCHOR : 0.5);
    core.tint = leaf ? 0xffffff : knotTint;
    this.ghost[s].texture = this.atlas.ghost[tone];
    this.crown[s].tint = kind === BHO ? SOLARIZED.violet : SOLARIZED.orange;
    this.crown[s].texture = kind === BHO ? this.tex.gem : this.tex.crown;
  }

  hide(s: number): void {
    this.core[s].visible = false;
    this.ghost[s].visible = false;
    this.crown[s].visible = false;
  }

  /** Places every node sprite; heads blink, trail their neck and turn toward the pointer. */
  draw(slots: Slots, beat: Heartbeat, px: number, py: number, step: number): void {
    const { state, parent, x, y, radius, tangentX, tangentY, blink } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE || parent[s] < 0) continue;
      const hx = x[s];
      const hy = y[s];
      const ex = tangentX[s];
      const ey = tangentY[s];
      const r = Math.max(0, radius[s]);
      const swell = beat.swell[slots.depth[s]];
      const core = this.core[s];
      const crown = this.crown[s];
      const ghost = this.ghost[s];
      core.visible = r > SHOWN;
      core.position.set(hx, hy);
      crown.visible = slots.kind[s] !== PLAIN && core.visible;
      if (!slots.leaf[s]) {
        core.rotation = 0;
        core.scale.set((r * swell) / DISC_RADIUS);
        ghost.visible = false;
        if (crown.visible) {
          crown.position.set(hx + ex * r * 1.1, hy + ey * r * 1.1);
          crown.rotation = Math.atan2(ex, -ey);
          crown.scale.set((r * 2) / CROWN_WIDTH);
        }
        continue;
      }
      let aim = Math.atan2(ex, -ey);
      aim += wrap(slots.angle[s] - aim) * LAG;
      const dx = px - hx;
      const dy = py - hy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < VIEW.curiosity) aim += wrap(Math.atan2(dx, -dy) - aim) * TURN * (1 - dist / VIEW.curiosity) * Math.min(1, dist / (r * 2 + 1e-3));
      const sc = (r * swell) / HEAD.unit;
      blink[s] -= step;
      if (blink[s] < -BLINK_SECONDS) blink[s] = VIEW.blinkEvery * (0.5 + Math.random());
      const tone = slots.look[s] & 15;
      core.texture = blink[s] < 0 ? this.atlas.closed[tone] : this.atlas.open[tone];
      core.rotation = aim;
      core.scale.set(sc);
      const fx = Math.sin(aim);
      const fy = -Math.cos(aim);
      ghost.visible = slots.copies[s] > 1 && core.visible;
      if (ghost.visible) {
        ghost.position.set(hx - fx * r * GHOST_BACK, hy - fy * r * GHOST_BACK);
        ghost.rotation = aim;
        ghost.scale.set(sc * GHOST_SCALE);
      }
      if (crown.visible) {
        const ly = TIP * sc;
        crown.position.set(hx + fx * ly, hy + fy * ly);
        crown.rotation = aim;
        crown.scale.set((r * 1.2) / CROWN_WIDTH);
      }
    }
  }
}
