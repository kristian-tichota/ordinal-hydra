import { DUMMY_FOLD as F, DUMMY_LOOK as LOOK, DUMMY_MOTION as M, VIEW } from "../../config";
import { type Hit, dummyTerm } from "../../game/dummy";
import type { Hy } from "../../math/cut";
import { approach } from "../num";
import { DummyDraw } from "./draw";
import { Laid } from "./fold";
import { copyRoots, knotAt, sway } from "./layout";
import { rod } from "./skin";

const MAX = VIEW.maxNodes;
const GONE = 0.02;

const NO_TERM: readonly [string, string] = ["", ""];

/** The preview of a hovered action: the term it leads to and, for a cut, the copies it adds, faint and eyeless where they will land. */
export class DummyGhost extends DummyDraw {
  /** Share of the preview shown, rising after a short rest on a target. */
  protected ghostLevel = 0;
  /** The term the previewed action leads to, full and abbreviated. */
  protected nextTerm = NO_TERM;
  private readonly ghostLaid = new Laid();
  private readonly ghost = this.ghostLaid.buf;
  /** Per ghost node: 1 for a drawn copy, else the copies that join its stack. */
  private readonly ghostNew = new Uint8Array(MAX);
  private readonly ghostJoin = new Uint16Array(MAX);
  private readonly ghostCam = new Float64Array(3);
  private readonly ghostX = new Float32Array(MAX);
  private readonly ghostY = new Float32Array(MAX);
  private readonly ghostTurn = new Float32Array(MAX);
  private ghostCopies = false;
  private shownResult: Hy | null = null;
  private want: Hy | null = null;
  private wantHit: Hit | null = null;
  private wantFocus = -1;
  private dwell = 0;

  /** Asks to preview the hydra an action leaves, with the blow that makes it for a cut and the node it focuses, or nothing. */
  protected preview(result: Hy | null, hit: Hit | null, focus = -1): void {
    if (result === this.want) return;
    this.want = result;
    this.wantHit = hit;
    this.wantFocus = focus;
    this.dwell = 0;
  }

  /** Fades the shown preview out before another takes its place after a short rest, then fades it in. */
  protected stepGhost(dt: number): void {
    this.dwell += dt;
    const want = this.want;
    if (want !== null && want === this.shownResult) {
      this.ghostLevel = approach(this.ghostLevel, 1, M.ghostIn, dt);
      return;
    }
    this.ghostLevel = approach(this.ghostLevel, 0, M.ghostOut, dt);
    if (this.ghostLevel > GONE) return;
    this.ghostLevel = 0;
    this.shownResult = null;
    if (!want || this.dwell < M.ghostDwell) return;
    this.shownResult = want;
    this.nextTerm = dummyTerm(want);
    const cut = this.wantHit?.cut;
    this.ghostCopies = cut !== null && cut !== undefined && cut.fresh.size > 0;
    if (!this.ghostCopies) return;
    const g = this.ghostLaid;
    this.fold.lay(g, want, this.wantFocus);
    for (let i = 0; i < this.ghost.count; i++) {
      this.ghostNew[i] = cut!.fresh.has(g.ids[i]) ? 1 : 0;
      this.ghostJoin[i] = 0;
    }
    for (const id of copyRoots(want, cut!.fresh, [])) {
      const at = g.repOf.get(id);
      if (at !== undefined && !g.indexOf.has(id) && !this.ghostNew[at] && g.run[at] > 1 && g.ids[at] !== id) this.ghostJoin[at]++;
    }
    this.goalFor(this.ghost, this.ghostCam, false);
  }

  protected override overlay(): void {
    const a = this.ghostLevel;
    if (a <= GONE || !this.shownResult || !this.ghostCopies) return;
    const g = this.ghost;
    const gx = this.ghostX;
    const gy = this.ghostY;
    sway(g.count, g.parent, g.depth, g.x, g.y, gx, gy, this.ghostTurn, this.wave);
    const X = this.ghostCam[0];
    const Y = this.ghostCam[1];
    const S = this.ghostCam[2];
    const alpha = a * LOOK.ghostCopy;
    for (let i = 1; i < g.count; i++) {
      if (this.ghostJoin[i] > 0) this.ghostShadows(i, X, Y, S, alpha);
      if (!this.ghostNew[i]) continue;
      const p = g.parent[i];
      rod(this.pen, X + gx[p] * S, Y + gy[p] * S, X + gx[i] * S, Y + gy[i] * S, LOOK.rod * S * g.scale[i], S, this.copy, this.copy, alpha);
    }
    for (let i = 1; i < g.count; i++) {
      if (!this.ghostNew[i]) continue;
      const p = g.parent[i];
      const x = X + gx[i] * S;
      const y = Y + gy[i] * S;
      const dir = this.bearing(X + gx[p] * S, Y + gy[p] * S, x, y, g.angle[i]);
      if (!knotAt(g, i)) this.head(x, y, dir, g.radius[i] * S * LOOK.head, this.copy, alpha, -1);
      else this.peg(x, y, S * g.scale[i], this.copy, alpha);
      if (g.kind[i] > 0) this.sprout(x, y, dir, g.radius[i] * S, !knotAt(g, i), g.kind[i], this.copy, alpha, -1);
    }
  }

  /** Draws the shadow slots that the copies joining the stack at ghost node i fill. */
  private ghostShadows(i: number, X: number, Y: number, S: number, alpha: number): void {
    const g = this.ghost;
    const p = g.parent[i];
    const run = this.ghostLaid.run[i];
    const top = Math.min(F.shadows, run - 1);
    const px = X + this.ghostX[p] * S;
    const py = Y + this.ghostY[p] * S;
    const x = X + this.ghostX[i] * S;
    const y = Y + this.ghostY[i] * S;
    const s = S * g.scale[i];
    for (let k = Math.max(1, Math.min(top, run - this.ghostJoin[i])); k <= top; k++) {
      this.orbit(px, py, x, y, k * F.step * s);
      this.shadow(px, py, this.ox, this.oy, knotAt(g, i), g.radius[i] * S * LOOK.head, s, this.copy, alpha);
    }
  }
}
