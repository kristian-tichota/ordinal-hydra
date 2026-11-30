import { DUMMY_LOOK as LOOK, DUMMY_MOTION as M, VIEW } from "../../config";
import { type Hit, dummyTerm } from "../../game/dummy";
import type { Hy } from "../../math/cut";
import { approach } from "../num";
import { TreeBuf } from "../tree";
import { DummyDraw } from "./draw";
import { lay, sway } from "./layout";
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
  private readonly ghost = new TreeBuf();
  private readonly ghostIds = new Int32Array(MAX);
  private readonly ghostIndex = new Map<number, number>();
  private readonly ghostNew = new Uint8Array(MAX);
  private readonly ghostCam = new Float64Array(3);
  private readonly ghostX = new Float32Array(MAX);
  private readonly ghostY = new Float32Array(MAX);
  private readonly ghostTurn = new Float32Array(MAX);
  private ghostCopies = false;
  private shownResult: Hy | null = null;
  private want: Hy | null = null;
  private wantHit: Hit | null = null;
  private dwell = 0;

  /** Asks to preview the hydra an action leaves, with the blow that makes it for a cut, or nothing. */
  protected preview(result: Hy | null, hit: Hit | null): void {
    if (result === this.want) return;
    this.want = result;
    this.wantHit = hit;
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
    lay(this.ghost, this.ghostIds, this.ghostIndex, want);
    for (let i = 0; i < this.ghost.count; i++) this.ghostNew[i] = cut!.fresh.has(this.ghostIds[i]) ? 1 : 0;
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
      if (!this.ghostNew[i]) continue;
      const p = g.parent[i];
      rod(this.pen, X + gx[p] * S, Y + gy[p] * S, X + gx[i] * S, Y + gy[i] * S, LOOK.rod * S, S, this.copy, this.copy, alpha);
    }
    for (let i = 1; i < g.count; i++) {
      if (!this.ghostNew[i]) continue;
      const p = g.parent[i];
      const x = X + gx[i] * S;
      const y = Y + gy[i] * S;
      const dir = this.bearing(X + gx[p] * S, Y + gy[p] * S, x, y, g.angle[i]);
      if (g.kids[i] === 0) this.head(x, y, dir, g.radius[i] * S * LOOK.head, this.copy, alpha, -1);
      else this.peg(x, y, S, this.copy, alpha);
      if (g.kind[i] > 0) this.sprout(x, y, dir, g.radius[i] * S, g.kids[i] === 0, g.kind[i], this.copy, alpha, -1);
    }
  }
}
