import { CHARMS, RULE_OWNER, type RuleId, SOLARIZED } from "../config";
import { AEGIS, LYRE } from "./charms";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { STYLE_TINT } from "./palette";
import type { Textures } from "./textures";

const NOTE = 1;
const FLAME = 2;
const DROP = 3;
const ARROW = 4;
const CENTER = 0.55;
const STRONG_SIZE = 40;
const BRIEF_SIZE = 28;
const STRONG_SECONDS = 0.9;
const BRIEF_SECONDS = 0.3;
const REBOUND = 0.5;

/** Returns the charm that cancels a rule, as an index into CHARMS. */
export function charmOf(rule: RuleId): number {
  return CHARMS.findIndex((c) => c.cancels === rule);
}

/** Draws each opponent ability as one glyph, and its failure against a worn charm as one rebound. */
export class Feats {
  constructor(
    private readonly fx: Fx,
    private readonly tex: Textures,
    private readonly view: HydraView,
  ) {}

  /** Sends the glyph of a rule from the opponent at (x, y) to the hydra or to the cut (cx, cy); a held glyph ends at its charm. */
  cast(rule: RuleId, held: boolean, x: number, y: number, cx: number, cy: number, strong: boolean): void {
    const { fx, tex } = this;
    const tint = STYLE_TINT[RULE_OWNER[rule]];
    const size = strong ? STRONG_SIZE : BRIEF_SIZE;
    const seconds = strong ? STRONG_SECONDS : BRIEF_SECONDS;
    if (rule === "lull") {
      fx.glyph(tex.emblems[NOTE], x, y, this.centerX(), this.centerY(), size, seconds, tint, 0.15);
    } else if (rule === "drain") {
      fx.glyph(tex.emblems[DROP], this.centerX(), this.centerY(), held ? this.halfX(x) : x, held ? this.halfY(y) : y, size, seconds, tint, -0.15);
    } else if (rule === "torch") {
      fx.glyph(tex.emblems[FLAME], cx, cy, cx, cy - 30, size, seconds, tint);
    } else {
      fx.glyph(tex.emblems[ARROW], x, y, cx, cy, size, seconds, tint, 0, 0, Math.atan2(cy - y, cx - x) + Math.PI / 4);
    }
  }

  /** Lands a held ability: its charm swells and sends the glyph back. */
  land(rule: RuleId, x: number, y: number, cx: number, cy: number, strong: boolean): void {
    const { fx, tex, view } = this;
    const tint = STYLE_TINT[RULE_OWNER[rule]];
    const size = strong ? BRIEF_SIZE : BRIEF_SIZE * 0.8;
    const seconds = strong ? STRONG_SECONDS * REBOUND : BRIEF_SECONDS;
    view.flashCharm(charmOf(rule));
    if (rule === "lull") {
      fx.glyph(tex.emblems[NOTE], view.charmX(LYRE), view.charmY(LYRE), this.centerX(), this.centerY(), size, seconds, SOLARIZED.cyan, -0.2);
    } else if (rule === "drain") {
      fx.glyph(tex.emblems[DROP], this.halfX(x), this.halfY(y), this.centerX(), this.centerY(), size, seconds, tint, 0.15);
    } else if (rule === "torch") {
      fx.glyph(tex.disc, cx, cy - 8, cx, cy - 48, 9, seconds, SOLARIZED.base01);
    } else {
      const ax = view.charmX(AEGIS);
      const ay = view.charmY(AEGIS);
      fx.glyph(tex.emblems[ARROW], ax, ay, ax - 40, ay - 70, size, seconds, tint, 0.3, 0, Math.atan2(-70, -40) + Math.PI / 4);
    }
  }

  private centerX(): number {
    return this.view.polarX(0, this.view.rim * CENTER);
  }

  private centerY(): number {
    return this.view.polarY(0, this.view.rim * CENTER);
  }

  /** Returns the screen x halfway from the body to the opponent at x, where a held Drain stops. */
  private halfX(x: number): number {
    return (x + this.view.polarX(0, 0)) / 2;
  }

  private halfY(y: number): number {
    return (y + this.view.polarY(0, 0)) / 2 - 20;
  }
}
