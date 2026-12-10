import { Container, type Sprite } from "pixi.js";
import { OPPONENTS, ROLE, SOLARIZED, opponentSigns } from "../../config";
import { SOLO_LOOK } from "../../config/story";
import type { Ui } from "../../ui/contract";
import { clamp01, mix, smooth } from "../num";
import { Fronds } from "../frond";
import type { HydraView } from "../hydra";
import { Figure, Muster, Tracer } from "../muster";
import { Palette } from "../palette";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered } from "../textures";
import { SpritePen } from "./pen";

const STILL = 0;
export const IN = 1;
export const OUT = 2;
export const FADE = 3;
export const ENTER_S = 1;
const LEAVE_S = 0.85;
const EYES_S = 0.09;
const FADE_S = 0.14;
export const COUNT_PAD = 28;
const FIT_W = 620;
const FIT_PAD = 20;
const TOKEN = 22;
const TOKEN_INSET = 46;
/** Pixels between the discs of a combined opponent's signs. */
const TOKEN_GAP = 4;
const GLYPH = 1.45;
const MOST_SIGNS = Math.max(...OPPONENTS.map((o) => opponentSigns(o).length));
export const TONES = 5;
const LESSON_FLOOR = 110;
const LESSON_PAD = 12;
const LIGHT_NECK_INK = [0.58, 0.4, 0.22, 0.06, 0];
const LIGHT_NECK_BG = [0, 0, 0, 0, 0.12];
const LIGHT_HEAD_INK = [0.24, 0.12, 0, 0, 0];
const LIGHT_HEAD_BG = [0, 0, 0, 0.1, 0.18];
const DARK_NECK_INK = [0.28, 0.1, 0, 0, 0];
const DARK_NECK_HI = [0, 0, 0.12, 0.28, 0.42];
const DARK_HEAD_INK = [0.06, 0, 0, 0, 0];
const DARK_HEAD_HI = [0, 0.1, 0.22, 0.34, 0.46];

/** Fills depth-shaded neck and head tones of the hydra hue over a background, washed toward it by wash. */
export function hydraTones(dark: boolean, bg: number, wash: number, neck: Uint32Array, head: Uint32Array): void {
  const hue = ROLE.hydra;
  const washMix = (dark ? 0.36 : 0.44) * wash;
  for (let i = 0; i < TONES; i++) {
    let n = dark ? mix(hue, SOLARIZED.base02, DARK_NECK_INK[i]) : mix(hue, SOLARIZED.base02, LIGHT_NECK_INK[i]);
    n = dark ? mix(n, SOLARIZED.base2, DARK_NECK_HI[i]) : mix(n, bg, LIGHT_NECK_BG[i]);
    let h = dark ? mix(hue, SOLARIZED.base02, DARK_HEAD_INK[i]) : mix(hue, SOLARIZED.base02, LIGHT_HEAD_INK[i]);
    h = dark ? mix(h, SOLARIZED.base2, DARK_HEAD_HI[i]) : mix(h, bg, LIGHT_HEAD_BG[i]);
    neck[i] = mix(n, bg, washMix);
    head[i] = mix(h, bg, washMix);
  }
}

/** Interface parts a duel draws into: its overlay and the stage box beside the panel. */
export type DuelUi = Pick<Ui, "duel" | "viewport">;

/** The duel layer: frond hydra, token, tones, layout, and the change with the main hydra. */
export class DuelStage {
  active = false;
  /** Whether the duel holds the main hydra still. */
  held = false;
  protected readonly layer = new Container();
  protected readonly pen: SpritePen;
  protected readonly fronds = new Fronds();
  private readonly palette = new Palette();
  private readonly neckTones = new Uint32Array(TONES);
  private readonly headTones = new Uint32Array(TONES);
  protected readonly token = new Container();
  /** A disc and a sign per rule of the opponent, side by side. */
  protected readonly discs: Sprite[] = [];
  protected readonly glyphs: Sprite[] = [];
  /** Rule signs the token shows. */
  protected signs = 1;
  protected readonly muster = new Muster();
  private readonly tracer: Tracer;
  /** Figures that a change runs between, and a spare for the change in flight. */
  protected here = new Figure();
  protected there = new Figure();
  private spare = new Figure();
  /** Change in flight between main and duel hydra, its seconds, and its drawn share. */
  protected shift = STILL;
  protected shifted = 0;
  protected mustered = 0;
  /** Whether the change starts from the main hydra, and whether its end is paired. */
  protected fromView = false;
  protected aimed = false;
  /** Whether the change in flight sets the hydra onto its Spire neck. */
  protected lifted = false;
  /** Whether the change continues another. */
  protected flying = false;
  /** Goal that the change in flight was last paired for. */
  private aimX = 0;
  private aimY = 0;
  protected aimS = 0;
  protected boxed = false;
  private dark = false;
  protected wash = 0;
  protected pale = 0;
  protected tokenPulse = 0;
  protected lesson = false;
  /** Whether the duel runs without an opponent: no token, blade, goals, or verdict. */
  protected solo = false;
  /** Screen y below the duel header. */
  protected stageTop = 0;
  /** Frond-unit box around every state of a lesson. */
  protected boxMinX = 0;
  protected boxMaxX = 0;
  protected boxMinY = 0;
  protected boxMaxY = 0;
  protected tint: number = ROLE.foe;
  protected goalX = 0;
  protected goalY = 0;
  protected goalS = 1;
  protected atX = 0;
  protected atY = 0;
  protected room = 0;

  constructor(
    protected readonly view: HydraView,
    protected readonly tex: Textures,
    protected readonly ui: DuelUi,
    parent: Container,
  ) {
    this.pen = new SpritePen(tex, view.headShapes);
    this.tracer = new Tracer((role, fade, depth) => this.pen.ink(role, fade, depth));
    for (let i = 0; i < MOST_SIGNS; i++) {
      this.discs.push(centered(tex.disc, this.token));
      this.glyphs.push(centered(tex.emblems.standard, this.token));
    }
    this.layer.addChild(this.pen.layer, this.token);
    this.layer.visible = false;
    parent.addChild(this.layer);
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    for (const g of this.glyphs) g.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.paint();
  }

  /** Whether a change between the hydra on the stage and the duel hydra is in flight. */
  get shifting(): boolean {
    return this.shift !== STILL;
  }

  /** Places the duel hydra and pairs it with the figure the change starts from. */
  private aim(): void {
    const f = this.fronds;
    this.atX = f.x = this.aimX = this.goalX;
    this.atY = f.y = this.aimY = this.goalY;
    f.scale = this.aimS = this.goalS;
    f.poise();
    this.trace(this.there, 0);
    this.muster.set(this.here, this.there, this.lifted, this.flying);
  }

  /** Records the duel hydra at share t of its beat as a figure. */
  protected trace(fig: Figure, t: number): void {
    const f = this.fronds;
    f.step(0, t);
    this.tracer.begin(fig, f.x, f.y);
    f.draw(this.tracer, t);
    fig.link();
  }

  /** Makes the change as last drawn the figure the next change starts from. */
  protected bake(): void {
    this.flying = true;
    this.muster.bake(this.spare, this.mustered);
    const fig = this.here;
    this.here = this.spare;
    this.spare = fig;
  }

  /** Lays the duel out from the live frond bounds below the duel header. */
  fit(): void {
    if (!this.active) return;
    const v = this.ui.viewport();
    const box = this.ui.duel.root;
    box.style.left = `${v.x}px`;
    box.style.width = `${v.w}px`;
    this.room = v.w - COUNT_PAD;
    const top = Math.min(v.y + v.h * (this.solo ? SOLO_LOOK.cap : 0.52), Math.max(v.y, box.getBoundingClientRect().bottom + (this.solo ? SOLO_LOOK.gap : 0)));
    this.stageTop = top;
    const h = Math.max(120, v.y + v.h - top);
    const f = this.fronds;
    if (!this.lesson && (f.spread || !this.boxed)) {
      this.boxed = true;
      this.boxMinX = f.boxMinX;
      this.boxMaxX = f.boxMaxX;
      this.boxMinY = f.boxMinY;
      this.boxMaxY = f.boxMaxY;
    }
    const minX = this.boxMinX;
    const maxX = this.boxMaxX;
    const minY = this.boxMinY;
    const maxY = this.boxMaxY;
    const pad = this.lesson ? LESSON_PAD : FIT_PAD;
    const reach = Math.max(-minX, maxX);
    const bw = Math.max(200, this.solo ? 2 * reach : maxX - minX);
    const bh = Math.max(this.lesson ? LESSON_FLOOR : 180, maxY - minY);
    const scale = Math.max(0.12, Math.min(v.w / FIT_W, (v.w - pad * 2) / bw, (h - pad * 2) / bh));
    this.goalS = scale;
    this.goalX = v.x + v.w / 2 - (this.solo ? 0 : ((minX + maxX) / 2) * scale);
    this.goalY = top + h - pad - maxY * scale;
    const step = 2 * TOKEN + TOKEN_GAP;
    this.token.position.set(v.x + v.w - TOKEN_INSET - ((this.signs - 1) * step) / 2, top + TOKEN_INSET);
    for (let i = 0; i < MOST_SIGNS; i++) {
      const x = (i - (this.signs - 1) / 2) * step;
      this.discs[i].position.set(x, 0);
      this.discs[i].scale.set(TOKEN / DISC_RADIUS);
      this.glyphs[i].position.set(x, 0);
      this.glyphs[i].scale.set((TOKEN * GLYPH) / EMBLEM_SIZE);
    }
    if (this.shift === IN && (this.goalX !== this.aimX || this.goalY !== this.aimY || this.goalS !== this.aimS)) this.aim();
  }

  /** Draws the hydra on the stage changing into the duel hydra. */
  protected entering(dt: number): void {
    this.shifted += dt;
    const lead = this.fromView ? EYES_S : 0;
    const t = clamp01((this.shifted - lead) / (ENTER_S - lead));
    this.view.world.alpha = this.fromView ? 1 - smooth(this.shifted / EYES_S) : 0;
    this.token.alpha = smooth(t * 2);
    this.muster.draw(this.pen, (this.mustered = t), this.view.world.alpha);
    if (t >= 1) this.shift = STILL;
  }

  /** Draws the duel hydra changing back into the main hydra, or fading over it. */
  protected leaving(dt: number): void {
    if (this.shift === STILL) return;
    const world = this.view.world;
    this.shifted += dt;
    if (!world.visible) return this.settle();
    if (this.shift === FADE) {
      const k = smooth(this.shifted / FADE_S);
      this.layer.alpha = 1 - k;
      world.alpha = k;
      if (k >= 1) this.settle();
      return;
    }
    if (!this.aimed) {
      this.aimed = true;
      this.view.pose(this.there);
      this.muster.set(this.here, this.there, false, this.flying);
    }
    const t = Math.min(1, this.shifted / (LEAVE_S - EYES_S));
    world.alpha = smooth((this.shifted - LEAVE_S + EYES_S) / EYES_S);
    this.token.alpha = 1 - smooth(t * 2);
    this.pen.begin();
    this.muster.draw(this.pen, (this.mustered = t), world.alpha);
    this.pen.end();
    if (this.shifted >= LEAVE_S) this.settle();
  }

  /** Hands the stage back to the main hydra. */
  protected settle(): void {
    this.shift = STILL;
    this.held = false;
    this.layer.visible = false;
    this.layer.alpha = 1;
    this.view.world.alpha = 1;
  }

  protected paint(): void {
    const p = this.palette;
    p.set(this.dark, this.wash);
    const bg = p.bg;
    hydraTones(this.dark, bg, this.wash, this.neckTones, this.headTones);
    const pale = this.dark ? 0.34 : 0.42;
    this.pen.setColors(this.neckTones, this.headTones, mix(this.tint, bg, pale * this.wash), mix(ROLE.hydra, bg, this.dark ? 0.3 : 0.45), bg);
  }
}
