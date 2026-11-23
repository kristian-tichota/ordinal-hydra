import { BitmapText, Container, Graphics, NineSliceSprite, type Sprite } from "pixi.js";
import { sound } from "../audio/sound";
import { GOAL_SIGN, LOOSE_SHOWN, PUZZLES, type PuzzleSpec, ROLE, SOLARIZED, type Seat, VIEW } from "../config";
import { type Blow, type Run, type Side, type Weapon, aim, enter, freeze, reply, sing, sit, slain, strike, total, undo } from "../game/puzzles";
import { type Hy, MARK, PORTAL_IN, PORTAL_OUT, node } from "../math/cut";
import type { PuzzleOverlay } from "../ui/contract";
import { replay, setClass, setHtml, setShown, setText } from "../ui/dom";
import { silhouetteHtml } from "../ui/puzzle";
import type { Fx } from "./fx";
import { HydraView } from "./hydra";
import { SLEEPY } from "./mood";
import { Spring } from "./spring";
import { DISC_RADIUS, EMBLEM_SIZE, GLOW_SIZE, PILL_RADIUS, RING_RADIUS, type Textures, centered } from "./textures";
import { TreeBuf } from "./tree";

const TAG_SCALE = 0.62;
const TAG_PAD = 7;
const FOLD = -2;
const FOLD2 = -3;
const NONE = -1;
const NOTE_EMBLEM = 1;
const FLAME_EMBLEM = 2;
const DROP_EMBLEM = 3;
const ARROW_EMBLEM = 4;
const MAX_DRAWN = 220;
const STAGE_SECONDS = 0.16;
const CUT_SECONDS = 1.1;
const CRAB_WAIT = 0.55;
const CRAB_REACH = 0.4;
const SWEEP_SECONDS = 0.9;
const SWEEP_STEP = 0.07;
const TOKEN = 30;
const TOKEN_W = 9;
const HOME_INSET = 64;
const HOME_HEIGHT = 0.36;
const HOVER_PAD = 6;
const REACH = 1.6;
const MIN_REACH = 18;
const EMPTY_ROOT = node(0);
const SOLVED = "Solved";
const MISSED = "Missed";
const SPENT = "Out of cuts";
const OVERGROWN = "Overgrown";
const TICK: Keyframe[] = [{ transform: "scale(1.16)" }, { transform: "scale(1)" }];
const BUMP: Keyframe[] = [{ transform: "scale(1.32)" }, { transform: "scale(1)" }];
const FALL: Keyframe[] = [{ transform: "translateY(-0.4em) scale(1.2)", opacity: 0.35 }, { transform: "none", opacity: 1 }];
const ROMAN: readonly [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

function roman(n: number): string {
  let out = "";
  for (const [value, mark] of ROMAN) for (; n >= value; n -= value) out += mark;
  return out;
}

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const keyOf = (id: number): number => (Math.imul(id + 7, 0x9e3779b1) ^ 0x5bd1e995) | 0;

interface PortalAnchor {
  id: number;
  side: Side;
}

/** Plays a puzzle on one or two foe hydras: portals, staged cuts, tools, Crab replies, and sweep. */
export class PuzzleShow {
  active = false;
  readonly world = new Container();
  readonly view: HydraView;
  readonly view2: HydraView;
  readonly layer = new Container();
  run: Run | null = null;
  private readonly buf = new TreeBuf();
  private readonly buf2 = new TreeBuf();
  private readonly idAt: number[] = [];
  private readonly idAt2: number[] = [];
  private readonly indexOf = new Map<number, number>();
  private readonly indexOf2 = new Map<number, number>();
  private readonly portalArc = new Graphics();
  private readonly portalInGlow: Sprite;
  private readonly portalOutGlow: Sprite;
  private readonly portalInRing: Sprite;
  private readonly portalOutRing: Sprite;
  private readonly plusMark: Sprite;
  private readonly minusMark: Sprite;
  private readonly ring: Sprite;
  private readonly tag = new Container();
  private readonly tagPill: NineSliceSprite;
  private readonly tagText: BitmapText;
  private tagKey = "";
  private readonly crab = new Container();
  private readonly crabDisc: Sprite;
  private readonly crabGlyph: Sprite;
  private readonly badge = document.createElement("div");
  private readonly cx = new Spring();
  private readonly cy = new Spring();
  private vx = 0;
  private vy = 0;
  private vw = 0;
  private vh = 0;
  private homeX = 0;
  private homeY = 0;
  private dark = false;
  private portalIn: PortalAnchor | null = null;
  private portalOut: PortalAnchor | null = null;
  private stages: readonly Hy[] = [];
  private otherStages: readonly Hy[] | null = null;
  private stageSide: Side = 0;
  private stageAt = 0;
  private gap = STAGE_SECONDS;
  private clock = 0;
  private beside: number[] = [];
  private beside2: number[] = [];
  private crabIn = 0;
  private reach = 0;
  private crabPunch = 0;
  private pending: Blow | null = null;
  private target = NONE;
  private sweep: number[] = [];
  private sweep2: number[] = [];
  private sweeping = false;
  private judged = false;
  private sweepStep = 1;
  private shown = 0;
  private prevDisplay = -1;
  private prevBank = -1;
  private written = "";
  private pipsKey = "";
  private aimed = NONE;
  private aimedSide: Side = 0;
  private aimable = false;
  private cursor = "";
  private countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;
  private onWon: (spec: PuzzleSpec) => void = () => undefined;

  constructor(
    private readonly tex: Textures,
    private readonly fx: Fx,
    private readonly overlay: PuzzleOverlay,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.view = new HydraView(tex, true);
    this.view2 = new HydraView(tex, true, SOLARIZED.base00);
    this.world.addChild(this.view.world, this.view2.world);
    this.layer.addChild(this.portalArc);
    this.portalInGlow = centered(tex.glow, this.layer);
    this.portalInGlow.tint = SOLARIZED.blue;
    this.portalOutGlow = centered(tex.glow, this.layer);
    this.portalOutGlow.tint = ROLE.currency;
    this.portalInRing = centered(tex.ring, this.layer);
    this.portalInRing.tint = SOLARIZED.blue;
    this.portalOutRing = centered(tex.ring, this.layer);
    this.portalOutRing.tint = ROLE.currency;
    this.plusMark = centered(tex.plus, this.layer);
    this.minusMark = centered(tex.minus, this.layer);
    this.ring = centered(tex.ring, this.layer);
    this.ring.tint = SOLARIZED.blue;
    this.tagPill = new NineSliceSprite({ texture: tex.pill, leftWidth: PILL_RADIUS, rightWidth: PILL_RADIUS, topHeight: PILL_RADIUS, bottomHeight: PILL_RADIUS });
    this.tagPill.pivot.set(0, PILL_RADIUS);
    this.tagPill.scale.set(TAG_SCALE);
    this.tagText = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 13, fontWeight: "800", fill: 0xffffff } });
    this.tagText.anchor.set(0, 0.5);
    this.tag.addChild(this.tagPill, this.tagText);
    this.tag.visible = false;
    this.layer.addChild(this.tag);
    this.crabDisc = centered(tex.disc, this.crab);
    this.crabDisc.tint = ROLE.foe;
    this.crabDisc.scale.set(TOKEN / DISC_RADIUS);
    this.crabGlyph = centered(tex.pincer, this.crab);
    this.crabGlyph.scale.set((TOKEN * 1.4) / EMBLEM_SIZE);
    this.layer.addChild(this.crab);
    this.hideDecor();
    this.world.visible = this.layer.visible = false;
    this.badge.className = "badge foe-badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
  }

  private hideDecor(): void {
    this.portalArc.clear();
    this.portalInGlow.visible = this.portalOutGlow.visible = false;
    this.portalInRing.visible = this.portalOutRing.visible = false;
    this.plusMark.visible = this.minusMark.visible = false;
    this.ring.visible = false;
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.tagPill.tint = dark ? SOLARIZED.base2 : SOLARIZED.base02;
    this.tagText.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.view.setTheme(dark);
    this.view2.setTheme(dark);
    const inv = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.crabGlyph.tint = inv;
    this.plusMark.tint = inv;
    this.minusMark.tint = inv;
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.vx = x;
    this.vy = y;
    this.vw = w;
    this.vh = h;
    this.homeX = x + w - HOME_INSET;
    this.homeY = y + h * HOME_HEIGHT;
    this.fitViews();
  }

  private fitViews(): void {
    const dual = this.run?.pos.hydra2 !== null && this.run?.pos.hydra2 !== undefined;
    this.view2.world.visible = dual;
    if (this.vw <= 0 || this.vh <= 0) return;
    if (dual) {
      const half = this.vw * 0.5;
      this.view.setViewport(this.vx, this.vy, half, this.vh);
      this.view2.setViewport(this.vx + half, this.vy, half, this.vh);
    } else {
      this.view.setViewport(this.vx, this.vy, this.vw, this.vh);
    }
  }

  /** True while a cut, reply, or final sweep animates. */
  get busy(): boolean {
    return this.stageAt < this.stages.length || this.crabIn > 0 || this.pending !== null || this.sweeping;
  }

  /** Opens a puzzle and displays its foe hydra or hydras. */
  open(spec: PuzzleSpec, onWon: (spec: PuzzleSpec) => void): void {
    this.onWon = onWon;
    this.active = true;
    this.world.visible = this.layer.visible = true;
    this.overlay.root.hidden = false;
    this.begin(spec);
  }

  close(): void {
    this.active = false;
    this.run = null;
    this.world.visible = this.layer.visible = false;
    this.overlay.root.hidden = true;
    this.overlay.target.hidden = true;
    this.badge.hidden = true;
    this.hideDecor();
    this.view.heal();
    this.view2.heal();
    this.view.setPale(false);
    this.view2.setPale(false);
    this.canvas.style.cursor = this.cursor = "";
  }

  restart(): void {
    if (!this.run) return;
    this.begin(this.run.spec);
    sound.play("restore");
  }

  private begin(spec: PuzzleSpec): void {
    this.run = enter(spec);
    this.halt();
    this.fitViews();
    this.view.heal();
    this.view2.heal();
    this.view.setPale(false);
    this.view2.setPale(false);
    this.cx.set(this.homeX);
    this.cy.set(this.homeY);
    this.prevDisplay = spec.n0;
    this.prevBank = 0;
    this.written = "";
    this.pipsKey = "";
    const o = this.overlay;
    o.who.textContent = `Puzzle ${roman(PUZZLES.indexOf(spec) + 1)}`;
    setShown(o.target, spec.goal === "shape");
    setShown(o.goal, spec.goal !== "shape");
    if (spec.goal === "shape") setHtml(o.target, silhouetteHtml(spec));
    o.goal.textContent = spec.byCuts ? "Slay" : spec.goal === "shape" ? "" : `${GOAL_SIGN[spec.goal]} ${spec.count}`;
    o.goalSub.textContent = spec.byCuts ? `in ≤ ${spec.cuts} cuts` : spec.goal === "shape" ? "match the shape" : "final n";
    this.rest();
  }

  private halt(): void {
    this.stages = [];
    this.otherStages = null;
    this.stageAt = 0;
    this.crabIn = 0;
    this.crabPunch = 0;
    this.pending = null;
    this.target = NONE;
    this.sweeping = false;
    this.judged = false;
    this.aimed = NONE;
    this.badge.hidden = true;
  }

  sit(seat: Seat): void {
    const run = this.run;
    if (!run || run.phase !== "seat") return;
    sit(run, seat);
    if (run.crab) this.crabIn = CRAB_WAIT;
    this.write();
  }

  arm(weapon: Weapon): void {
    if (!this.run || this.busy) return;
    this.run.weapon = this.run.weapon === weapon ? "club" : weapon;
    this.aimed = NONE;
  }

  /** Plays the note and drops the live counter to 1. */
  sing(): void {
    const run = this.run;
    if (!run || this.busy) return;
    const blow = sing(run);
    if (!blow) return;
    this.fx.ring(this.counterX(), this.counterY(), 92, ROLE.foe);
    this.fx.glyph(this.tex.emblems[NOTE_EMBLEM]!, this.counterX(), this.counterY(), this.view.screenX(0), this.view.screenY(0) - 36, 36, 0.45, ROLE.foe, 0.15);
    this.view.feel(SLEEPY, 1.5, NaN, NaN, 1.8);
    if (run.pos.hydra2) this.view2.feel(SLEEPY, 1.5, NaN, NaN, 1.8);
    sound.play("note", this.counterX());
    this.settle();
  }

  /** Freezes the live counter for the remainder of the attempt. */
  freeze(): void {
    const run = this.run;
    if (!run || this.busy) return;
    const blow = freeze(run);
    if (!blow) return;
    const cx = this.counterX();
    const cy = this.counterY();
    this.fx.ring(cx, cy, 96, SOLARIZED.blue);
    this.fx.glyph(this.tex.emblems[ARROW_EMBLEM]!, cx - 72, cy + 48, cx, cy, 34, 0.4, SOLARIZED.blue, 0.12, 0, Math.PI / 4, true);
    sound.play("arrow", cx);
    this.settle();
  }

  undo(): void {
    if (!this.run || !undo(this.run)) return;
    this.halt();
    this.view.heal();
    this.view2.heal();
    this.view.setPale(false);
    this.view2.setPale(false);
    this.prevDisplay = this.run.pos.n;
    this.prevBank = this.run.pos.bank;
    this.rest();
    sound.play("restore");
  }

  /** Cuts or drains the node under a screen point. */
  click(x: number, y: number): void {
    const run = this.run;
    if (!run || this.busy || run.phase !== "play" || run.crab) return;
    const picked = this.pick(x, y);
    if (picked.id === NONE) return;
    const beside = run.loose.slice();
    const beside2 = run.loose2.slice();
    const strikeId = picked.id === FOLD ? -1 : picked.id === FOLD2 ? -2 : picked.id;
    const blow = strike(run, strikeId);
    if (blow) this.land(blow, beside, beside2, picked.id, picked.side);
  }

  private viewOf(side: Side): HydraView {
    return side === 0 ? this.view : this.view2;
  }

  private bufOf(side: Side): TreeBuf {
    return side === 0 ? this.buf : this.buf2;
  }

  private mapOf(side: Side): Map<number, number> {
    return side === 0 ? this.indexOf : this.indexOf2;
  }

  private portalScreen(anchor: PortalAnchor | null): { x: number; y: number; r: number } | null {
    if (!anchor) return null;
    const idx = this.mapOf(anchor.side).get(anchor.id);
    if (idx === undefined) return null;
    const v = this.viewOf(anchor.side);
    const b = this.bufOf(anchor.side);
    return { x: v.screenX(idx), y: v.screenY(idx), r: Math.max(8, b.radius[idx]! * v.scale) };
  }

  /** Marks a blow at its node and queues the stages of its cut. */
  private land(blow: Blow, beside: number[], beside2: number[], id: number, side: Side): void {
    const run = this.run!;
    const view = this.viewOf(side);
    const at = this.mapOf(side).get(id);
    const pIn = blow.cut?.warped ? this.portalScreen(this.portalIn) : null;
    const pOut = blow.cut?.warped ? this.portalScreen(this.portalOut) : null;
    if (at !== undefined) {
      const x = view.screenX(at);
      const y = view.screenY(at);
      view.hit(at);
      this.voice(blow, x, this.bufOf(side).depth[at]!, pIn !== null && pOut !== null);
      const tint = side === 0 ? ROLE.foe : SOLARIZED.base00;
      if (blow.move.weapon === "drain") {
        this.fx.ring(x, y, 28, ROLE.superFoe);
        this.fx.glyph(this.tex.emblems[DROP_EMBLEM]!, x, y - 52, x, y, 32, 0.36, ROLE.superFoe, -0.1);
      } else if (blow.move.weapon === "brand") {
        const angle = view.rootAngle(at);
        const r = VIEW.bodyRadius * 0.82;
        view.sear(angle);
        this.fx.glyph(this.tex.emblems[FLAME_EMBLEM]!, x, y, view.polarX(angle, r), view.polarY(angle, r), 34, 0.36, tint, 0.12);
        this.fx.pop(x, y, 24, tint, this.counterX(), this.counterY(), 3);
      } else if (blow.cut) {
        if (blow.cut.rule === MARK) {
          this.fx.ring(x, y, 28, ROLE.superFoe);
          this.fx.ring(x, y, 16, tint, 0.06);
        } else if (run.pos.n === 0) {
          this.fx.ring(x, y, 18, SOLARIZED.base01);
          this.popBadge(x, y, "×0");
        } else {
          this.fx.ring(x, y, 24, tint);
          if (run.pos.n > 1 && !blow.cut.warped) this.popBadge(x, y, `×${run.pos.n}`);
        }
      } else {
        this.fx.pop(x, y, 24, tint, this.counterX(), this.counterY(), 3);
      }
    }
    if (pIn && pOut) {
      this.fx.ring(pIn.x, pIn.y, 32, SOLARIZED.blue);
      this.fx.ring(pOut.x, pOut.y, 36, ROLE.currency, 0.08);
      this.fx.sparks(pIn.x, pIn.y, 26, ROLE.currency, pOut.x, pOut.y, 10, 0.5);
      if (blow.cut && blow.cut.rule !== MARK && run.pos.n > 1) this.popBadge(pOut.x, pOut.y, `×${run.pos.n}`);
    }
    if (blow.crab) this.crabPunch = 1;
    if (blow.fell >= 0) {
      const list = side === 0 ? beside : beside2;
      const idx = list.indexOf(blow.fell);
      if (idx >= 0) list.splice(idx, 1);
    }
    this.beside = beside;
    this.beside2 = beside2;
    this.stageSide = side;
    const fits = blow.cut !== null && blow.cut.stages[blow.cut.stages.length - 1]!.size <= MAX_DRAWN;
    const otherFits = !blow.cut?.otherStages || blow.cut.otherStages[blow.cut.otherStages.length - 1]!.size <= MAX_DRAWN;
    this.stages = fits && otherFits ? blow.cut!.stages : [];
    this.otherStages = fits && otherFits ? (blow.cut!.otherStages ?? null) : null;
    this.stageAt = 0;
    this.gap = Math.min(STAGE_SECONDS, CUT_SECONDS / Math.max(1, this.stages.length));
    this.clock = this.gap;
    this.aimed = NONE;
    if (this.stages.length === 0) this.settle();
    else this.write();
  }

  /** Sounds a blow: a pop pitched by the cut head's depth, a lower one for a falling head. */
  private voice(blow: Blow, x: number, depth: number, warped: boolean): void {
    if (blow.move.weapon === "drain" || blow.cut?.rule === MARK) return sound.play("drip", x);
    if (blow.move.weapon === "brand") return sound.play("sear", x);
    if (warped) return sound.play("warp", x);
    sound.play(blow.cut ? "cut" : "fall", x, blow.cut ? Math.min(6, Math.max(0, depth - 1)) : 0);
  }

  private popBadge(x: number, y: number, text: string): void {
    this.badge.hidden = false;
    this.badge.textContent = text;
    this.badge.style.left = `${x}px`;
    this.badge.style.top = `${y}px`;
    replay(this.badge, "pop");
  }

  private playAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
    prev?.cancel();
    return reducedMotion() ? null : el.animate(frames, ms);
  }

  /** Shows the position at rest, then starts the final sweep, celebrates a shape win, or starts the Crab's turn. */
  private settle(): void {
    const run = this.run!;
    this.stages = [];
    this.otherStages = null;
    this.stageAt = 0;
    if (run.goal.kind === "shape") {
      this.judged = run.phase !== "play";
      this.rest();
      if (run.phase === "won") this.celebrate(false);
      else if (this.judged) sound.play("miss");
      return;
    }
    if (slain(run.pos)) {
      const barePortalA = run.pos.hydra.kids.filter((k) => k.kids.length === 0).map((k) => k.id);
      const barePortalB = run.pos.hydra2 ? run.pos.hydra2.kids.filter((k) => k.kids.length === 0).map((k) => k.id) : [];
      this.sweep = run.loose.concat(barePortalA);
      this.sweep2 = run.loose2.concat(barePortalB);
      this.sweeping = true;
      const totalSweep = Math.max(this.sweep.length, this.sweep2.length);
      this.sweepStep = Math.max(1, Math.ceil((totalSweep * SWEEP_STEP) / SWEEP_SECONDS));
      this.clock = 0;
      this.drawAll(EMPTY_ROOT, this.sweep, run.pos.hydra2 ? EMPTY_ROOT : null, this.sweep2);
      this.write();
      return;
    }
    this.judged = run.phase === "lost";
    if (this.judged) sound.play("miss");
    this.rest();
    if (run.phase === "play" && run.crab) this.crabIn = CRAB_WAIT;
  }

  private celebrate(pale: boolean): void {
    const run = this.run!;
    this.countAnim = this.playAnim(this.overlay.count, this.countAnim, BUMP, 280);
    this.fx.ring(this.counterX(), this.counterY(), 120, ROLE.currency);
    this.fx.ring(this.counterX(), this.counterY(), 84, ROLE.hydra, 0.08);
    this.fx.sparks(this.view.screenX(0), this.view.screenY(0), 26, ROLE.currency, this.counterX(), this.counterY(), 10, 0.72);
    sound.play("win", this.counterX());
    if (pale) {
      this.view.setPale(true);
      if (run.pos.hydra2) this.view2.setPale(true);
    }
    this.onWon(run.spec);
  }

  private rest(): void {
    const run = this.run!;
    this.shown = run.pos.n;
    const h1 = run.pos.hydra.size <= MAX_DRAWN ? run.pos.hydra : null;
    const h2 = run.pos.hydra2 && run.pos.hydra2.size <= MAX_DRAWN ? run.pos.hydra2 : null;
    if (h1) this.drawAll(h1, run.loose, h2, run.loose2);
    this.write();
  }

  private drawAll(tree1: Hy, loose1: readonly number[], tree2: Hy | null, loose2: readonly number[]): void {
    this.portalIn = null;
    this.portalOut = null;
    this.drawSide(0, tree1, loose1);
    if (tree2) this.drawSide(1, tree2, loose2);
    else {
      this.buf2.reset();
      this.idAt2.length = 0;
      this.indexOf2.clear();
    }
  }

  /** Builds one drawn tree: necks, portal root heads, then loose heads or one folded head. */
  private drawSide(side: Side, tree: Hy, loose: readonly number[]): void {
    const buf = this.bufOf(side);
    const idAt = side === 0 ? this.idAt : this.idAt2;
    const indexOf = this.mapOf(side);
    const foldId = side === 0 ? FOLD : FOLD2;
    buf.reset();
    idAt.length = 0;
    indexOf.clear();
    idAt[0] = tree.id;
    indexOf.set(tree.id, 0);
    if (tree.portal === PORTAL_IN) this.portalIn = { id: tree.id, side };
    else if (tree.portal === PORTAL_OUT) this.portalOut = { id: tree.id, side };
    const add = (parent: number, label: number, id: number, copies = 1): number => {
      const i = buf.child(parent, label, copies);
      if (i < 0) return i;
      buf.times[i] = copies;
      idAt[i] = id;
      indexOf.set(id, i);
      return i;
    };
    const walk = (n: Hy, parent: number): void => {
      for (const k of n.kids) {
        if (parent === 0 && k.kids.length === 0 && k.portal === 0) continue;
        const i = add(parent, k.label, k.id);
        if (k.portal === PORTAL_IN) this.portalIn = { id: k.id, side };
        else if (k.portal === PORTAL_OUT) this.portalOut = { id: k.id, side };
        if (i >= 0) walk(k, i);
      }
    };
    walk(tree, 0);
    let bare = loose.length;
    for (const k of tree.kids) if (k.kids.length === 0 && k.portal === 0) bare++;
    if (bare > LOOSE_SHOWN) add(0, 0, foldId, bare);
    else {
      for (const id of loose) add(0, 0, id);
      for (const k of tree.kids) if (k.kids.length === 0 && k.portal === 0) add(0, 0, k.id);
    }
    buf.rekey(true);
    for (let i = 1; i < buf.count; i++) buf.key[i] = keyOf(idAt[i]!);
    buf.layout();
    this.viewOf(side).apply(buf, false);
  }

  /** Returns the target node nearest a screen point across active hydras. */
  private pick(x: number, y: number): { id: number; side: Side } {
    const run = this.run;
    const draining = run?.weapon === "drain";
    let best = NONE;
    let bestSide: Side = 0;
    let near = Infinity;
    const scan = (side: Side): void => {
      const buf = this.bufOf(side);
      const view = this.viewOf(side);
      const idAt = side === 0 ? this.idAt : this.idAt2;
      for (let i = 1; i < buf.count; i++) {
        if (draining ? buf.kind[i] === 0 : buf.kids[i] !== 0) continue;
        const d = Math.hypot(view.screenX(i) - x, view.screenY(i) - y);
        const reach = Math.max(MIN_REACH, buf.radius[i]! * view.scale * (draining ? REACH * 1.35 : REACH));
        if (d < reach && d < near) {
          near = d;
          best = idAt[i]!;
          bestSide = side;
        }
      }
    };
    scan(0);
    if (run?.pos.hydra2) scan(1);
    return { id: best, side: bestSide };
  }

  private counterX(): number {
    const r = this.overlay.count.getBoundingClientRect();
    return r.left + r.width / 2;
  }

  private counterY(): number {
    const r = this.overlay.count.getBoundingClientRect();
    return r.top + r.height / 2;
  }

  private writePips(spec: PuzzleSpec, left: number): void {
    const key = `${spec.id}|${left}`;
    if (key === this.pipsKey) return;
    this.pipsKey = key;
    const low = left > 0 && left <= 2 && spec.cuts > 3;
    const parts: string[] = [];
    for (let i = 0; i < spec.cuts; i++) {
      const cls = i < left ? (low ? "on low" : "on") : "off";
      parts.push(`<i class="${cls}"></i>`);
    }
    this.overlay.pips.innerHTML = parts.join("");
  }

  private write(): void {
    const run = this.run;
    if (!run) return;
    const { spec, pos } = run;
    const state = `${run.phase}|${run.left}|${this.shown}|${pos.bank}|${pos.frozen ? 1 : 0}|${run.crab ? 1 : 0}|${this.sweeping ? 1 : 0}|${this.judged ? 1 : 0}`;
    if (state === this.written) return;
    this.written = state;
    const o = this.overlay;
    setText(o.cutsSub, `${run.left} of ${spec.cuts}`);
    this.writePips(spec, run.left);

    const addBank = spec.goal !== "shape" && (this.sweeping || slain(pos));
    const display = this.shown + (addBank ? pos.bank : 0);
    o.count.textContent = String(display);
    setClass(o.count, "frozen", pos.frozen && !this.judged);
    if (this.prevDisplay >= 0 && display !== this.prevDisplay) {
      this.countAnim = this.playAnim(o.count, this.countAnim, display > this.prevDisplay ? TICK : FALL, display > this.prevDisplay ? 170 : 340);
    }
    this.prevDisplay = display;

    const showTotal = pos.bank > 0 && !addBank;
    o.total.textContent = addBank ? "final n" : pos.frozen && !this.judged ? "frozen" : showTotal ? `+${pos.bank} banked` : "regrowth";
    setClass(o.total, "strong", showTotal || (pos.frozen && !this.judged));
    if (showTotal && pos.bank !== this.prevBank) this.totalAnim = this.playAnim(o.total, this.totalAnim, TICK, 180);
    this.prevBank = pos.bank;

    const showTurn = !this.judged && run.phase === "play" && run.seat !== null;
    setShown(o.turn, showTurn);
    if (showTurn) {
      setText(o.turn, run.crab ? "Crab" : "Your cut");
      setClass(o.turn, "foe", run.crab);
    }

    const won = this.judged && run.phase === "won";
    const lost = this.judged && run.phase === "lost";
    const reason = spec.goal !== "shape" && slain(pos) ? MISSED : run.left === 0 ? SPENT : OVERGROWN;
    setShown(o.verdict, this.judged);
    o.verdict.textContent = !this.judged ? "" : won ? SOLVED : reason;
    setClass(o.verdict, "won", won);
    setClass(o.verdict, "lost", lost);
    setClass(o.count, "won", won);
  }

  update(dt: number, time: number, px: number, py: number): void {
    const run = this.run;
    if (!this.active || !run) return;
    if (this.stageAt < this.stages.length) {
      this.clock += dt;
      if (this.clock >= this.gap) {
        this.clock = 0;
        const idx = this.stageAt++;
        const cur = this.stages[idx]!;
        sound.play("grow", NaN, Math.min(idx, 6));
        const oth = this.otherStages ? this.otherStages[idx]! : this.stageSide === 0 ? run.pos.hydra2 : run.pos.hydra;
        if (this.stageSide === 0) this.drawAll(cur, this.beside, oth, this.beside2);
        else this.drawAll(oth!, this.beside, cur, this.beside2);
        if (this.stageAt >= this.stages.length) this.settle();
      }
    } else if (this.sweeping) this.fall(dt);
    else if (this.pending) this.snip(dt);
    else if (this.crabIn > 0 && (this.crabIn -= dt) <= 0) this.turn();
    this.hover(px, py, time);
    this.view.update(dt, time, px, py);
    if (run.pos.hydra2) this.view2.update(dt, time, px, py);
    this.placePortals(time);
    this.placePolarity();
    this.place(dt, time);
  }

  /** Draws paired portal rings, glows, and an animated directional conduit between live endpoints. */
  private placePortals(time: number): void {
    this.portalArc.clear();
    const pIn = this.portalScreen(this.portalIn);
    const pOut = this.portalScreen(this.portalOut);
    const live = pIn !== null && pOut !== null;
    this.portalInRing.visible = this.portalInGlow.visible = live;
    this.portalOutRing.visible = this.portalOutGlow.visible = live;
    if (!live) return;

    const pulse = 1 + 0.06 * Math.sin(time * 4.2);
    const inR = (pIn.r + 7) * pulse;
    const outR = (pOut.r + 7) * (1 + 0.06 * Math.sin(time * 4.2 + Math.PI));
    this.portalInRing.position.set(pIn.x, pIn.y);
    this.portalInRing.scale.set(inR / RING_RADIUS);
    this.portalInGlow.position.set(pIn.x, pIn.y);
    this.portalInGlow.scale.set((inR * 2.8) / GLOW_SIZE);
    this.portalInGlow.alpha = this.dark ? 0.34 : 0.24;

    this.portalOutRing.position.set(pOut.x, pOut.y);
    this.portalOutRing.scale.set(outR / RING_RADIUS);
    this.portalOutGlow.position.set(pOut.x, pOut.y);
    this.portalOutGlow.scale.set((outR * 2.8) / GLOW_SIZE);
    this.portalOutGlow.alpha = this.dark ? 0.34 : 0.24;

    const dx = pOut.x - pIn.x;
    const dy = pOut.y - pIn.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const lift = Math.min(92, Math.max(30, dist * 0.28));
    const cx = (pIn.x + pOut.x) * 0.5;
    const cy = Math.min(pIn.y, pOut.y) - lift;

    const g = this.portalArc;
    g.moveTo(pIn.x, pIn.y);
    g.quadraticCurveTo(cx, cy, pOut.x, pOut.y);
    g.stroke({ color: SOLARIZED.blue, alpha: this.dark ? 0.45 : 0.32, width: 2.2 });

    const bez = (t: number): [number, number] => {
      const u = 1 - t;
      return [u * u * pIn.x + 2 * u * t * cx + t * t * pOut.x, u * u * pIn.y + 2 * u * t * cy + t * t * pOut.y];
    };
    const [ax, ay] = bez(0.54);
    const tx = 2 * (1 - 0.54) * (cx - pIn.x) + 2 * 0.54 * (pOut.x - cx);
    const ty = 2 * (1 - 0.54) * (cy - pIn.y) + 2 * 0.54 * (pOut.y - cy);
    const ang = Math.atan2(ty, tx);
    const hs = 7;
    g.moveTo(ax - Math.cos(ang - 0.55) * hs, ay - Math.sin(ang - 0.55) * hs);
    g.lineTo(ax, ay);
    g.lineTo(ax - Math.cos(ang + 0.55) * hs, ay - Math.sin(ang + 0.55) * hs);
    g.stroke({ color: ROLE.currency, alpha: 0.85, width: 2.2 });

    if (!reducedMotion()) {
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.48 + i / 3) % 1;
        const [bx, by] = bez(t);
        const alpha = Math.sin(t * Math.PI) * 0.85;
        g.circle(bx, by, 3.1).fill({ color: t < 0.5 ? SOLARIZED.blue : ROLE.currency, alpha });
      }
    }
  }

  /** Centers `+` and `−` polarity marks on dual hydra bodies. */
  private placePolarity(): void {
    const dual = this.run?.pos.hydra2 !== null && this.run?.pos.hydra2 !== undefined;
    this.plusMark.visible = this.minusMark.visible = dual;
    if (!dual) return;
    this.plusMark.position.set(this.view.screenX(0), this.view.screenY(0));
    this.plusMark.scale.set((VIEW.bodyRadius * this.view.scale * 0.92) / EMBLEM_SIZE);
    this.minusMark.position.set(this.view2.screenX(0), this.view2.screenY(0));
    this.minusMark.scale.set((VIEW.bodyRadius * this.view2.scale * 0.92) / EMBLEM_SIZE);
  }

  /** Lets the remaining loose heads fall and counts the `+` heads. */
  private fall(dt: number): void {
    const run = this.run!;
    this.clock += dt;
    if (this.clock < SWEEP_STEP) return;
    this.clock = 0;
    const k1 = Math.min(this.sweepStep, this.sweep.length);
    const k2 = Math.min(this.sweepStep, this.sweep2.length);
    if (k1 > 0 || k2 > 0) {
      if (k1 > 0) {
        const last = this.indexOf.get(this.sweep[this.sweep.length - 1]!) ?? this.indexOf.get(FOLD);
        if (last !== undefined) this.fx.pop(this.view.screenX(last), this.view.screenY(last), 20, ROLE.foe, this.counterX(), this.counterY(), 1);
        sound.play("count", NaN, Math.min(this.shown, 6));
        this.sweep.length -= k1;
        this.shown += k1;
      }
      if (k2 > 0) {
        const last2 = this.indexOf2.get(this.sweep2[this.sweep2.length - 1]!) ?? this.indexOf2.get(FOLD2);
        if (last2 !== undefined) this.fx.ring(this.view2.screenX(last2), this.view2.screenY(last2), 18, SOLARIZED.base00);
        this.sweep2.length -= k2;
      }
      this.drawAll(EMPTY_ROOT, this.sweep, run.pos.hydra2 ? EMPTY_ROOT : null, this.sweep2);
      this.write();
      return;
    }
    this.sweeping = false;
    this.judged = true;
    this.shown = total(run.pos) - run.pos.bank;
    this.write();
    if (run.phase === "won") this.celebrate(true);
    else sound.play("miss");
  }

  /** Chooses the Crab's reply and sends its token to the head. */
  private turn(): void {
    const run = this.run!;
    const beside = run.loose.slice();
    const beside2 = run.loose2.slice();
    const blow = reply(run);
    if (!blow) return;
    const chain = blow.move.chain;
    this.target = blow.fell >= 0 ? (this.indexOf.has(blow.fell) ? blow.fell : FOLD) : chain && chain.length > 0 ? chain[chain.length - 1]!.id : NONE;
    this.pending = blow;
    this.beside = beside;
    this.beside2 = beside2;
    this.reach = CRAB_REACH;
  }

  private snip(dt: number): void {
    this.reach -= dt;
    if (this.reach > 0) return;
    const blow = this.pending!;
    this.pending = null;
    sound.play("strike");
    this.land(blow, this.beside, this.beside2, this.target, blow.move.side ?? 0);
    this.target = NONE;
  }

  /** Rings the node that a click would cut or drain. */
  private hover(px: number, py: number, time: number): void {
    const run = this.run!;
    const free = !this.busy && run.phase === "play" && !run.crab;
    const picked = free ? this.pick(px, py) : { id: NONE, side: 0 as Side };
    if (picked.id !== this.aimed || picked.side !== this.aimedSide) {
      this.aimed = picked.id;
      this.aimedSide = picked.side;
      if (picked.id === NONE) this.aimable = false;
      else if (picked.id === FOLD) this.aimable = run.weapon === "club" && run.loose.length > 0;
      else if (picked.id === FOLD2) {
        this.aimable = run.weapon === "club" && run.loose2.length > 0 && (run.goal.kind === "shape" || (run.pos.n > 0 && !run.pos.frozen));
      } else this.aimable = aim(run, picked.id) !== null;
    }
    const ok = this.aimable;
    const cursor = ok ? "pointer" : "";
    if (cursor !== this.cursor) this.canvas.style.cursor = this.cursor = cursor;
    const at = ok ? this.mapOf(picked.side).get(picked.id) : undefined;
    this.ring.visible = this.tag.visible = at !== undefined;
    if (at === undefined) return;
    const view = this.viewOf(picked.side);
    const buf = this.bufOf(picked.side);
    const x = view.screenX(at);
    const y = view.screenY(at);
    const pulse = 1 + 0.045 * Math.sin(time * 7);
    this.ring.tint = run.weapon === "drain" ? ROLE.superFoe : run.weapon === "brand" ? ROLE.foe : SOLARIZED.blue;
    const reach = Math.max(8, buf.radius[at]! * view.scale) + HOVER_PAD;
    this.ring.position.set(x, y);
    this.ring.scale.set((reach * pulse) / RING_RADIUS);
    this.label(picked.id, picked.side);
    this.tag.position.set(x + reach * 0.75, y - reach * 0.95);
    view.threaten(px, py, at);
  }

  /** Writes what cutting the aimed node does: ×n regrown copies, ±1 on n for a falling head, or a lowered label. */
  private label(id: number, side: Side): void {
    const run = this.run!;
    const p = run.pos;
    const key = `${id}|${side}|${run.weapon}|${p.n}|${p.frozen ? 1 : 0}`;
    if (key === this.tagKey) return;
    this.tagKey = key;
    const fold = id === FOLD || id === FOLD2;
    const move = fold ? null : aim(run, id);
    const falls = fold || (move !== null && (move.weapon === "brand" || move.chain!.length === 2));
    const minus = falls && (fold ? id === FOLD2 : side === 1);
    let text = `×${p.n}`;
    if (move?.weapon === "drain") text = "label −1";
    else if (minus) text = p.frozen || p.n === 0 ? "±0" : "−1";
    else if (falls) text = p.frozen ? "+1 banked" : "+1";
    this.tagText.text = text;
    this.tagPill.width = (this.tagText.width + TAG_PAD * 2) / TAG_SCALE;
    this.tagText.position.set(TAG_PAD, 0);
  }

  /** Glides the Crab's token between its home and the head it cuts. */
  private place(dt: number, time: number): void {
    const run = this.run!;
    this.crab.visible = run.spec.kind === "contest";
    if (!this.crab.visible) return;
    this.crabPunch = Math.max(0, this.crabPunch - dt * 5);
    const at = this.pending ? this.indexOf.get(this.target) : undefined;
    const bob = at === undefined ? Math.sin(time * 3) * 3 : 0;
    const gx = at === undefined ? this.homeX : this.view.screenX(at) + TOKEN * 0.9;
    const gy = at === undefined ? this.homeY + bob : this.view.screenY(at) - TOKEN * 0.9;
    this.crab.position.set(this.cx.step(gx, TOKEN_W, dt), this.cy.step(gy, TOKEN_W, dt));
    this.crab.scale.set(1 + 0.16 * this.crabPunch);
    this.crab.alpha = run.crab || this.pending ? 1 : 0.55;
  }
}
