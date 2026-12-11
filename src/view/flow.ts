import { Container, Sprite } from "pixi.js";
import { RESET } from "../game/tree";
import { reducedMotion } from "./anim";
import { TAU, approach } from "./num";
import { CHEVRON_HEIGHT, type Textures } from "./textures";

/** Rate at which a loop motif fades in and out, per second. */
const FADE_RATE = 1.4;
/** Largest alpha of a loop motif. */
const ALPHA = 0.55;
/** Revolutions per second of the Collapse spiral. */
const SWIRL_TURN = 0.22;
/** Spiral radius as a share of the body radius. */
const SWIRL_RADIUS = 0.86;
/** Crossings per second of each Factor Boost chevron. */
const RISE_RATE = 0.34;
/** Chevrons in the body at once, one chevron height apart as in the Boosters glyph. */
const MARKS = 3;
/** Chevron texture width as a share of the body radius. */
const CHEVRON_WIDTH = 0.92;

/** Bump over [0, 1] that is zero at both ends. */
const bump = (p: number): number => {
  const s = Math.sin(Math.PI * p);
  return s * s;
};

/** Shows a fast reset loop in the body: a spiral that drains inward while Collapses loop, and the Boosters glyph rising while Factor Boosts loop. */
export class LoopFlow {
  /** Body layer that holds the motifs, drawn under the heart. */
  readonly layer = new Container();
  private readonly spiral: Sprite;
  private readonly marks: Sprite[] = [];
  private collapseShown = 0;
  private boostShown = 0;
  private goal = 0;
  private still = false;
  private turn = 0;
  private rise = 0;

  constructor(tex: Textures) {
    this.spiral = this.add(new Sprite(tex.spiral));
    for (let i = 0; i < MARKS; i++) this.marks.push(this.add(new Sprite(tex.chevron)));
  }

  private add(s: Sprite): Sprite {
    s.anchor.set(0.5);
    s.visible = false;
    this.layer.addChild(s);
    return s;
  }

  /** Strength of the rising Boosters glyph, from 0 to 1; the heart fades by it. */
  get boost(): number {
    return this.boostShown;
  }

  setTint(tint: number): void {
    this.spiral.tint = tint;
    for (let i = 0; i < MARKS; i++) this.marks[i].tint = tint;
  }

  /** Takes the deepest reset that loops fast, from RESET, or 0. */
  set(depth: number): void {
    const goal = depth >= RESET.collapse ? RESET.collapse : depth >= RESET.boost ? RESET.boost : 0;
    if (goal !== this.goal) this.still = reducedMotion();
    this.goal = goal;
  }

  /** Fades the motif of the looping reset in, after the other has faded out; reduced motion holds it still. */
  step(dt: number): void {
    const other = this.goal === RESET.collapse ? this.boostShown : this.collapseShown;
    this.collapseShown = approach(this.collapseShown, this.goal === RESET.collapse && other < 0.05 ? 1 : 0, FADE_RATE, dt);
    this.boostShown = approach(this.boostShown, this.goal === RESET.boost && other < 0.05 ? 1 : 0, FADE_RATE, dt);
    if (this.still) return;
    if (this.collapseShown > 0.001) this.turn = (this.turn + dt * SWIRL_TURN) % 1;
    if (this.boostShown > 0.001) this.rise = (this.rise + dt * RISE_RATE) % 1;
  }

  /** Places the motifs over a body of radius r, fading them into a hollow body. */
  draw(r: number, hollow: number): void {
    const k = ALPHA * (1 - hollow);
    const sp = this.spiral;
    sp.visible = this.collapseShown * k > 0.005;
    if (sp.visible) {
      sp.alpha = k * this.collapseShown;
      sp.scale.set((2 * r * SWIRL_RADIUS) / sp.texture.width);
      sp.rotation = this.turn * TAU;
    }
    const on = this.boostShown * k > 0.005;
    const width = r * CHEVRON_WIDTH;
    const span = MARKS * width * CHEVRON_HEIGHT;
    for (let i = 0; i < MARKS; i++) {
      const m = this.marks[i];
      m.visible = on;
      if (!on) continue;
      const p = (this.rise + i / MARKS) % 1;
      m.alpha = k * this.boostShown * bump(p);
      m.scale.set(width / m.texture.width);
      m.position.set(0, span * (0.5 - p));
    }
  }
}
