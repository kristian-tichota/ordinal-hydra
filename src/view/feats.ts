import { CHARMS, RULE_OWNER, type RuleId, SOLARIZED } from "../config";
import { LYRE, MOLY } from "./charms";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { STYLE_TINT } from "./palette";
import type { Textures } from "./textures";

const NOTE = 1;
const FLAME = 2;
const DROP = 3;
const ARROW = 4;
const FAN = 0.95;
const NOTES = 9;
const DROPS = 9;
const PETALS = 6;

/** Returns the charm that cancels a rule, as an index into CHARMS. */
export function charmOf(rule: RuleId): number {
  return CHARMS.findIndex((c) => c.cancels === rule);
}

/** Draws each opponent ability, and its failure against a worn charm, as glyphs and rings. */
export class Feats {
  constructor(
    private readonly fx: Fx,
    private readonly tex: Textures,
    private readonly view: HydraView,
  ) {}

  /** Starts the ability of a rule from the opponent at (x, y) toward the hydra, or at the cut (cx, cy); a held Drain stops halfway. */
  cast(rule: RuleId, held: boolean, x: number, y: number, cx: number, cy: number, strong: boolean): void {
    const { fx, tex } = this;
    const tint = STYLE_TINT[RULE_OWNER[rule]];
    if (rule === "lull") {
      for (let k = 0, n = strong ? NOTES : 5; k < n; k++) fx.glyph(tex.emblems[NOTE], x, y, this.fanX(k, n), this.fanY(k, n), strong ? 36 : 28, strong ? 0.85 : 0.5, tint, k % 2 ? 0.18 : -0.18, k * 0.06);
    } else if (rule === "drain") {
      const tx = held ? this.barrierX(x) : x;
      const ty = held ? this.barrierY(y) : y;
      for (let k = 0; k < DROPS; k++) fx.glyph(tex.emblems[DROP], this.fanX(k, DROPS), this.fanY(k, DROPS), tx, ty, 30, held ? 0.6 : 0.95, tint, k % 2 ? 0.14 : -0.14, k * (held ? 0.05 : 0.07));
    } else if (rule === "torch") {
      fx.ring(cx, cy, strong ? 46 : 28, tint);
      for (let k = 0, n = strong ? 5 : 3; k < n; k++) fx.glyph(tex.emblems[FLAME], cx + (k - (n - 1) / 2) * 11, cy, cx + (k - (n - 1) / 2) * 18, cy - 36 - 9 * (k % 3), strong ? 40 : 28, strong ? 0.9 : 0.55, tint, 0, k * 0.07);
    } else {
      const turn = Math.atan2(cy - y, cx - x) + Math.PI / 4;
      for (let k = 0, n = strong ? 7 : 3; k < n; k++) {
        const off = (k - (n - 1) / 2) * 13;
        fx.glyph(tex.emblems[ARROW], x, y, cx + Math.sin(turn) * off, cy - Math.cos(turn) * off, strong ? 36 : 28, strong ? 0.42 : 0.24, tint, 0, k * 0.06, turn);
      }
    }
  }

  /** Lands the ability, or breaks it on the charm of a hydra that holds against it. */
  land(rule: RuleId, held: boolean, x: number, y: number, cx: number, cy: number, strong: boolean): void {
    const { fx, tex, view } = this;
    const tint = STYLE_TINT[RULE_OWNER[rule]];
    const reach = view.rim * view.scale;
    const charm = charmOf(rule);
    if (held) {
      view.flashCharm(charm);
      fx.ring(view.charmX(charm), view.charmY(charm), strong ? 44 : 28, tint);
    }
    if (rule === "lull") {
      if (!held) return fx.ring(view.polarX(0, 0), view.polarY(0, 0) - reach * 0.45, reach * 0.55, tint);
      for (let k = 0, n = strong ? NOTES : 5; k < n; k++) fx.glyph(tex.emblems[NOTE], view.charmX(LYRE), view.charmY(LYRE), this.fanX(k, n), this.fanY(k, n) - 26, strong ? 30 : 22, 0.6, SOLARIZED.cyan, k % 2 ? 0.25 : -0.25, k * 0.04);
    } else if (rule === "drain") {
      if (!held) return fx.ring(x, y, 60, tint);
      for (let k = 0; k < DROPS; k++) fx.glyph(tex.emblems[DROP], this.barrierX(x), this.barrierY(y), this.fanX(k, DROPS), this.fanY(k, DROPS), 26, 0.6, tint, k % 2 ? 0.2 : -0.2, k * 0.04);
      for (let k = 0; k < PETALS; k++) fx.glyph(tex.charms[MOLY], view.charmX(MOLY), view.charmY(MOLY), this.fanX(k, PETALS), this.fanY(k, PETALS) - 30, 22, 0.9, tint, 0.2, 0.15 + k * 0.06, k);
    } else if (rule === "torch") {
      if (!held) return fx.ring(cx, cy, 20, SOLARIZED.base02, 0.15);
      for (let k = 0; k < 4; k++) fx.glyph(tex.disc, cx + (k - 1.5) * 8, cy - 6, cx + (k - 1.5) * 20, cy - 52 - 8 * (k % 2), 7, 0.9, SOLARIZED.base01, 0, k * 0.07);
      fx.ring(cx, cy, 26, SOLARIZED.base01, 0.1);
    } else if (held) {
      for (let k = 0, n = strong ? 7 : 3; k < n; k++) fx.glyph(tex.emblems[ARROW], cx, cy, cx + (k - (n - 1) / 2) * 40 - 30, cy - 90, strong ? 32 : 24, 0.6, tint, 0.3, k * 0.04, k * 1.3);
    }
  }

  /** Returns the screen x where a held Drain stops: halfway from the body to the opponent at x. */
  private barrierX(x: number): number {
    return (x + this.view.polarX(0, 0)) / 2;
  }

  private barrierY(y: number): number {
    return (y + this.view.polarY(0, 0)) / 2 - 20;
  }

  /** Returns the screen x of the k-th of n points spread over the hydra's fan. */
  private fanX(k: number, n: number): number {
    return this.view.polarX(((2 * k) / (n - 1) - 1) * FAN, this.view.rim * (0.5 + 0.18 * (k % 3)));
  }

  private fanY(k: number, n: number): number {
    return this.view.polarY(((2 * k) / (n - 1) - 1) * FAN, this.view.rim * (0.5 + 0.18 * (k % 3)));
  }
}
