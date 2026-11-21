import { Container, Sprite } from "pixi.js";
import { SOLARIZED } from "../config";
import type { Heartbeat } from "./body";
import type { Moods } from "./mood";
import type { Palette } from "./palette";
import { FREE, SLOTS, Slots } from "./slots";
import { CROWN_WIDTH, DISC_RADIUS, HEAD, HydraAtlas, type Textures, centered } from "./textures";
import { BHO, PLAIN } from "./tree";

const HEAD_ANCHOR = HEAD.midY / HEAD.h;
const TIP = HEAD.midY - HEAD.tipY;
const SHOWN = 0.3;
const GHOST_BACK = 0.75;
const GHOST_SCALE = 0.88;
const GAZE_X = 0.07 * HEAD.unit;
const GAZE_Y = 0.05 * HEAD.unit;

/** Per-node sprites: knot discs, arrowheads with eyes and a ghost copy, and crowns. */
export class Heads {
  readonly layer = new Container();
  private readonly atlas = new HydraAtlas();
  private readonly ghost: Sprite[] = [];
  private readonly core: Sprite[] = [];
  private readonly eyes: Sprite[] = [];
  private readonly crown: Sprite[] = [];

  constructor(private readonly tex: Textures) {
    for (let i = 0; i < SLOTS; i++) {
      const ghost = centered(this.atlas.ghost[0], this.layer);
      ghost.anchor.set(0.5, HEAD_ANCHOR);
      const core = centered(tex.disc, this.layer);
      const eyes = centered(this.atlas.eyes[0], this.layer);
      eyes.anchor.set(0.5, HEAD_ANCHOR);
      const crown = centered(tex.crown, this.layer);
      crown.anchor.set(0.5, 1);
      ghost.visible = core.visible = eyes.visible = crown.visible = false;
      this.ghost.push(ghost);
      this.core.push(core);
      this.eyes.push(eyes);
      this.crown.push(crown);
    }
  }

  setTheme(palette: Palette): void {
    this.atlas.paint(palette.head, palette.ghost);
    for (const e of this.eyes) e.tint = palette.eye;
  }

  /** Dresses slot s as an arrowhead or a knot of the given tone. */
  paint(s: number, tone: number, leaf: boolean, kind: number, knotTint: number): void {
    const core = this.core[s];
    core.texture = leaf ? this.atlas.body[tone] : this.tex.disc;
    core.anchor.set(0.5, leaf ? HEAD_ANCHOR : 0.5);
    core.tint = leaf ? 0xffffff : knotTint;
    this.ghost[s].texture = this.atlas.ghost[tone];
    this.crown[s].tint = kind === BHO ? SOLARIZED.violet : SOLARIZED.orange;
    this.crown[s].texture = kind === BHO ? this.tex.gem : this.tex.crown;
  }

  hide(s: number): void {
    this.core[s].visible = false;
    this.eyes[s].visible = false;
    this.ghost[s].visible = false;
    this.crown[s].visible = false;
  }

  /** Places every node sprite; heads take their facing, posture and eyes from the moods. */
  draw(slots: Slots, beat: Heartbeat, moods: Moods): void {
    const { state, parent, x, y, radius, tangentX, tangentY } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === FREE || parent[s] < 0) continue;
      const r = Math.max(0, radius[s]);
      const swell = beat.swell[slots.depth[s]];
      const core = this.core[s];
      const crown = this.crown[s];
      const ghost = this.ghost[s];
      const eyes = this.eyes[s];
      core.visible = r > SHOWN;
      crown.visible = slots.kind[s] !== PLAIN && core.visible;
      if (!slots.leaf[s]) {
        const ex = tangentX[s];
        const ey = tangentY[s];
        core.position.set(x[s], y[s]);
        core.rotation = 0;
        core.scale.set((r * swell) / DISC_RADIUS);
        ghost.visible = false;
        eyes.visible = false;
        if (crown.visible) {
          crown.position.set(x[s] + ex * r * 1.1, y[s] + ey * r * 1.1);
          crown.rotation = Math.atan2(ex, -ey);
          crown.scale.set((r * 2) / CROWN_WIDTH);
        }
        continue;
      }
      const aim = moods.face[s];
      const fx = Math.sin(aim);
      const fy = -Math.cos(aim);
      const lift = moods.bob[s] * r;
      const hx = x[s] + fx * lift;
      const hy = y[s] + fy * lift;
      const sc = ((r * swell) / HEAD.unit) * moods.size[s];
      const wide = sc * moods.flare[s];
      core.position.set(hx, hy);
      core.rotation = aim;
      core.scale.set(wide, sc);
      eyes.visible = core.visible;
      if (eyes.visible) {
        const across = moods.eyeX[s] * GAZE_X * wide;
        const along = moods.eyeY[s] * GAZE_Y * sc;
        eyes.texture = this.atlas.eyes[moods.eye(s)];
        eyes.position.set(hx - fy * across + fx * along, hy + fx * across + fy * along);
        eyes.rotation = aim;
        eyes.scale.set(wide, sc);
      }
      ghost.visible = slots.copies[s] > 1 && core.visible;
      if (ghost.visible) {
        ghost.position.set(hx - fx * r * GHOST_BACK, hy - fy * r * GHOST_BACK);
        ghost.rotation = aim;
        ghost.scale.set(wide * GHOST_SCALE, sc * GHOST_SCALE);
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
