import { Container, Sprite, type Texture } from "pixi.js";
import { RESET } from "../game/tree";
import { TAU, approach } from "./num";
import { make } from "./textures";

/** Rate at which a loop motif fades in and out, per second. */
const FADE_RATE = 1.4;
/** Largest alpha of a loop motif. */
const ALPHA = 0.72;
/** Revolutions per second of the Collapse spiral. */
const SWIRL_TURN = 0.22;
const SWIRL_ARMS = 3;
const SWIRL_TURNS = 1.25;
const SWIRL_RADIUS = 0.86;
/** Crossings per second of each Factor Boost chevron. */
const RISE_RATE = 0.34;
/** Chevrons in the body at once. */
const MARKS = 3;
/** Vertical travel of a chevron as a share of the body radius; MARKS chevrons keep the Boosters glyph spacing. */
const CHEVRON_SPAN = 1.38;
const CHEVRON_WIDTH = 0.92;
const TEX = 256;
const CHEVRON_H = 154;

/** Three soft spiral arms that fade at the centre and the rim. */
function spiral(g: CanvasRenderingContext2D): void {
  const c = TEX / 2;
  const reach = c * 0.96;
  const steps = 240;
  g.lineCap = "round";
  for (let arm = 0; arm < SWIRL_ARMS; arm++) {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const a0 = (arm / SWIRL_ARMS + t0 * SWIRL_TURNS) * TAU;
      const a1 = (arm / SWIRL_ARMS + t1 * SWIRL_TURNS) * TAU;
      const fade = Math.sin(Math.PI * t0);
      g.strokeStyle = `rgba(255,255,255,${(fade * fade).toFixed(3)})`;
      g.lineWidth = 4 + 16 * t0;
      g.beginPath();
      g.moveTo(c + Math.cos(a0) * reach * t0, c + Math.sin(a0) * reach * t0);
      g.lineTo(c + Math.cos(a1) * reach * t1, c + Math.sin(a1) * reach * t1);
      g.stroke();
    }
  }
}

/** One right-angled chevron of the Boosters glyph, pointing up. */
function chevron(g: CanvasRenderingContext2D): void {
  g.strokeStyle = "#fff";
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = 36;
  g.beginPath();
  g.moveTo(24, 124);
  g.lineTo(TEX / 2, 20);
  g.lineTo(TEX - 24, 124);
  g.stroke();
}

let textures: { spiral: Texture; chevron: Texture } | null = null;

function made(): { spiral: Texture; chevron: Texture } {
  textures ??= { spiral: make(TEX, TEX, spiral), chevron: make(TEX, CHEVRON_H, chevron) };
  return textures;
}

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
  /** Strength of the Collapse spiral, from 0 to 1. */
  collapse = 0;
  /** Strength of the rising Boosters glyph, from 0 to 1; the heart fades by it. */
  boost = 0;
  private goal = 0;
  private turn = 0;
  private rise = 0;

  constructor() {
    const t = made();
    this.spiral = this.add(t.spiral);
    for (let i = 0; i < MARKS; i++) this.marks.push(this.add(t.chevron));
  }

  private add(texture: Texture): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.visible = false;
    this.layer.addChild(s);
    return s;
  }

  setTint(tint: number): void {
    for (const s of this.layer.children) (s as Sprite).tint = tint;
  }

  /** Takes the deepest reset that loops fast, from RESET, or 0. */
  set(depth: number): void {
    this.goal = depth >= RESET.collapse ? RESET.collapse : depth >= RESET.boost ? RESET.boost : 0;
  }

  /** Fades the motif of the looping reset in, after the other has faded out. */
  step(dt: number): void {
    const other = this.goal === RESET.collapse ? this.boost : this.collapse;
    this.collapse = approach(this.collapse, this.goal === RESET.collapse && other < 0.05 ? 1 : 0, FADE_RATE, dt);
    this.boost = approach(this.boost, this.goal === RESET.boost && other < 0.05 ? 1 : 0, FADE_RATE, dt);
    if (this.collapse > 0.001) this.turn = (this.turn + dt * SWIRL_TURN) % 1;
    if (this.boost > 0.001) this.rise = (this.rise + dt * RISE_RATE) % 1;
  }

  /** Places the motifs over a body of radius r. */
  draw(r: number): void {
    const sp = this.spiral;
    sp.visible = this.collapse > 0.01;
    if (sp.visible) {
      sp.alpha = ALPHA * this.collapse;
      sp.scale.set((2 * r * SWIRL_RADIUS) / TEX);
      sp.rotation = this.turn * TAU;
    }
    const on = this.boost > 0.01;
    for (let i = 0; i < MARKS; i++) {
      const p = (this.rise + i / MARKS) % 1;
      const m = this.marks[i];
      m.visible = on;
      if (!on) continue;
      m.alpha = ALPHA * this.boost * bump(p);
      m.scale.set((r * CHEVRON_WIDTH) / TEX);
      m.position.set(0, r * CHEVRON_SPAN * (0.5 - p) + r * 0.12);
    }
  }
}
