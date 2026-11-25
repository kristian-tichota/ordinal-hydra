import { ROLE, type RuleId, VIEW } from "../config";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import type { Textures } from "./textures";

const NOTE = 1;
const FLAME = 2;
const DROP = 3;
const ARROW = 4;
const SCALES = 5;
const CENTER = 0.55;
const STRONG_SIZE = 40;
const BRIEF_SIZE = 28;
const STRONG_SECONDS = 0.9;
const BRIEF_SECONDS = 0.35;
const APPROACH = 0.5;

/** Draws each opponent rule activation as one glyph effect. */
export class Feats {
  tint: number = ROLE.foe;

  constructor(
    private readonly fx: Fx,
    private readonly tex: Textures,
    private readonly view: HydraView,
  ) {}

  cast(rule: RuleId, x: number, y: number, cx: number, cy: number, strong: boolean, angle = 0): void {
    const { fx, tex, view } = this;
    const tint = this.tint;
    const size = strong ? STRONG_SIZE : BRIEF_SIZE;
    const arrive = (strong ? STRONG_SECONDS : BRIEF_SECONDS) * APPROACH;
    if (rule === "lull") {
      fx.glyph(tex.emblems[NOTE], x, y, this.centerX(), this.centerY(), size, arrive, tint, 0.15);
    } else if (rule === "blood") {
      fx.glyph(tex.emblems[DROP], this.centerX(), this.centerY(), x, y, size, arrive, tint, -0.15);
    } else if (rule === "hubris") {
      fx.glyph(tex.emblems[SCALES], x, y, this.centerX(), this.centerY(), size, arrive, tint, 0.1);
    } else if (rule === "torch") {
      const r = VIEW.bodyRadius * 0.82;
      fx.glyph(tex.emblems[FLAME], cx, cy, view.polarX(angle, r), view.polarY(angle, r), size * 0.85, arrive, tint, 0.12);
    } else {
      fx.glyph(tex.emblems[ARROW], x, y, cx, cy, size, arrive, tint, 0.2, 0, Math.PI / 4, true);
    }
  }

  private centerX(): number {
    return this.view.goalPolarX(0, this.view.rim * CENTER);
  }

  private centerY(): number {
    return this.view.goalPolarY(0, this.view.rim * CENTER);
  }
}
