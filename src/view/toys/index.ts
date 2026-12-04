import type { Container, Sprite } from "pixi.js";
import { sound } from "../../audio/sound";
import { SOLARIZED, TOYS } from "../../config";
import { clamp } from "../num";
import type { Fx } from "../fx";
import { type Textures, centered } from "../textures";
import { Ball } from "./ball";
import { Bubbles } from "./bubbles";
import { Fetch } from "./fetch";
import { BALL, BALL_R, BUBBLES, type Field, HOOP, HOOP_R, Hand, KITE, THROW_MAX, TOP, TOP_R, nearest, spanHi, spanLo } from "./field";
import { FLYING, Hoop } from "./hoop";
import { Kite } from "./kite";
import { Top } from "./top";

export { BRISK, type Field, HUDDLE, IDLE, TOY, nearest, rand } from "./field";

const GRAB_PAD = 14;
const SERVE_AFTER = 1.5;
const APPEAL_CELLS = 2.2;
const NOTICE_FOR = 4;
const TOY_Z = 1;
const SHADE_Z = -1;

/** The garden's toys: physics, sprites, where playing heads aim, and the toy the player holds. */
export class Toys {
  /** Unlock flag of each toy, in the order of TOYS. */
  readonly on = new Uint8Array(TOYS.length);
  private readonly hand = new Hand();
  private readonly fetch = new Fetch(this.hand);
  private readonly sprites: Sprite[];
  private readonly kite: Kite;
  private readonly bubbles: Bubbles;
  private readonly ball: Ball;
  private readonly hoop: Hoop;
  private readonly top: Top;

  /** Toy sprites join the depth-sorted container of the hydras. */
  constructor(tex: Textures, fx: Fx, layer: Container) {
    this.kite = new Kite(tex, layer);
    const ballShade = centered(tex.glow, layer);
    const hoopShade = centered(tex.glow, layer);
    this.bubbles = new Bubbles(tex, fx, layer);
    this.sprites = TOYS.map((_, k) => (k === KITE ? this.kite.sail : centered(k === BUBBLES ? tex.ring : tex.toys[k], layer)));
    layer.addChild(this.kite.body);
    this.ball = new Ball(this.hand, this.fetch, this.sprites[BALL], ballShade);
    this.hoop = new Hoop(this.hand, this.fetch, this.sprites[HOOP], hoopShade);
    this.top = new Top(this.hand, this.fetch, this.sprites[TOP]);
    const lines = this.kite.lines();
    for (const s of [...this.bubbles.rings, ...lines, this.kite.body, ...this.sprites]) s.zIndex = TOY_Z;
    ballShade.zIndex = hoopShade.zIndex = SHADE_Z;
    for (const s of [...this.bubbles.rings, ...lines, this.kite.body, ballShade, hoopShade, ...this.sprites]) s.visible = false;
    this.sprites[KITE].visible = true;
    this.sprites[KITE].zIndex = 0;
  }

  /** Toy held by the player, or −1. */
  get held(): number {
    return this.hand.held;
  }

  /** Colours the toys in ink and their ground shadows in shade. */
  setTint(ink: number, shade: number): void {
    this.bubbles.tint = ink;
    for (const s of [...this.sprites, ...this.bubbles.rings, ...this.kite.lines()]) s.tint = ink;
    this.ball.shadow.tint = this.hoop.shadow.tint = shade;
    this.kite.face.tint = SOLARIZED.base03;
    for (const s of this.kite.strings) s.alpha = 0.55;
  }

  /** Places every toy afresh, for a new field. */
  reset(f: Field): void {
    const mid = (spanLo(f, 0) + spanHi(f, 0)) / 2;
    this.ball.reset(f, mid);
    this.hoop.reset(f, mid);
    this.kite.reset(f, mid);
    this.top.reset(f, mid);
    this.bubbles.blive.fill(0);
    this.fetch.stuckFor.fill(0);
    this.fetch.stuck.fill(0);
    if (f.count === 0) return;
    this.ball.serve = SERVE_AFTER;
    if (this.on[HOOP]) this.hoop.hold(Math.floor(Math.random() * f.count), f);
  }

  /** Carries every toy along when the stage is laid out anew; left, width, and ground are the old stage's. */
  refit(f: Field, left: number, width: number, ground: number): void {
    const k = (f.right - f.left) / width;
    const map = (x: number): number => f.left + (x - left) * k;
    const dy = f.ground - ground;
    const { ball, hoop, top, kite, bubbles, hand } = this;
    ball.ballX = map(ball.ballX);
    ball.ballHX = map(ball.ballHX);
    ball.ballAX = map(ball.ballAX);
    ball.ballY += dy;
    ball.ballHY += dy;
    ball.ballAY += dy;
    hoop.hoopX = map(hoop.hoopX);
    hoop.hoopX0 = map(hoop.hoopX0);
    hoop.hoopY += dy;
    hoop.hoopY0 += dy;
    top.topX = map(top.topX);
    kite.kiteX = map(kite.kiteX);
    kite.kiteY += dy;
    for (let i = 0; i < kite.tailX.length; i++) {
      kite.tailX[i] = map(kite.tailX[i]);
      kite.tailY[i] += dy;
    }
    for (let i = 0; i < bubbles.bx.length; i++) {
      bubbles.bx[i] = map(bubbles.bx[i]);
      bubbles.by[i] += dy;
    }
    if (hand.held < 0) return;
    this.drag(map(hand.grabX), hand.grabY + dy, f);
    hand.prevX = hand.grabX;
    hand.prevY = hand.grabY;
  }

  /** Forgets heads that a rebuilt field no longer holds, and drops the held toy. */
  forget(): void {
    this.hoop.loose();
    this.kite.forget();
    this.ball.forget();
    this.hand.held = -1;
  }

  /** Returns the toy that the player can pick up at a screen point, or −1. */
  under(x: number, y: number, f: Field): number {
    const s = f.scale;
    const ball = this.on[BALL] ? Math.hypot(x - this.ball.ballX, y - this.ball.ballY) - BALL_R * s : Infinity;
    const hoop = this.on[HOOP] ? Math.hypot(x - this.hoop.hoopX, y - this.hoop.hoopY) - HOOP_R * s : Infinity;
    const top = this.on[TOP] ? Math.hypot(x - this.top.topX, y - this.top.centreY(f)) - TOP_R * s : Infinity;
    const best = Math.min(ball, hoop, top);
    if (best > GRAB_PAD) return -1;
    return best === ball ? BALL : best === hoop ? HOOP : TOP;
  }

  /** Picks up the toy at a screen point; returns whether one was taken. */
  grab(x: number, y: number, f: Field): boolean {
    const k = this.under(x, y, f);
    if (k < 0) return false;
    const hand = this.hand;
    hand.held = k;
    if (k === BALL) this.ball.ballHolder = this.ball.ballNext = -1;
    hand.grabX = hand.prevX = x;
    hand.grabY = hand.prevY = y;
    hand.throwVX = hand.throwVY = 0;
    sound.play("catch", x);
    if (k === HOOP) this.hoop.loose();
    return true;
  }

  /** Moves the held toy to the pointer, kept inside the stage above the ground. */
  drag(x: number, y: number, f: Field): void {
    const k = this.hand.held;
    if (k < 0) return;
    const r = (k === BALL ? BALL_R : k === HOOP ? HOOP_R : TOP_R) * f.scale;
    this.hand.grabX = clamp(x, f.left + r, f.right - r);
    this.hand.grabY = clamp(y, f.top + r, f.floor(this.hand.grabX) - r);
  }

  /** Lets go of the held toy, which each toy handles in its own way. */
  release(f: Field): void {
    const hand = this.hand;
    const k = hand.held;
    if (k < 0) return;
    hand.held = -1;
    this.fetch.stuckFor[k] = 0;
    const s = f.scale;
    const vx = clamp(hand.throwVX, -THROW_MAX * s, THROW_MAX * s);
    const vy = clamp(hand.throwVY, -THROW_MAX * s, THROW_MAX * s);
    const h = nearest(f, hand.grabX, hand.grabY);
    sound.play("toss", hand.grabX, 0, 0.4 + (0.6 * Math.hypot(vx, vy)) / (THROW_MAX * s));
    if (k === BALL) this.ball.release(vx, vy, h, f);
    else if (k === HOOP) this.hoop.release(vx, vy, h, f);
    else this.top.release(h, f);
  }

  step(dt: number, time: number, f: Field): void {
    this.hand.track(dt);
    this.ball.sprite.visible = this.ball.shadow.visible = this.on[BALL] === 1;
    if (this.on[BALL]) this.ball.step(dt, f);
    if (this.on[BUBBLES]) this.bubbles.step(dt, time, f);
    else this.bubbles.hide();
    this.hoop.sprite.visible = this.hoop.shadow.visible = this.on[HOOP] === 1;
    if (this.on[HOOP]) this.hoop.step(dt, f);
    const kite = this.on[KITE] === 1 && f.count > 0;
    if (kite !== this.kite.body.visible) {
      this.kite.body.visible = kite;
      for (const line of this.kite.lines()) line.visible = kite;
    }
    if (kite) this.kite.step(dt, time, f);
    this.top.sprite.visible = this.on[TOP] === 1;
    if (this.on[TOP]) this.top.step(dt, f);
  }

  /** Returns how strongly toy k draws head h: 1 beside it, less with distance. */
  appeal(k: number, h: number, f: Field): number {
    let x = f.px[h];
    let y = f.py[h];
    if (k === BALL) {
      x = this.ball.ballX;
      y = this.ball.ballY;
    } else if (k === HOOP) {
      x = this.hoop.hoopX;
      y = this.hoop.hoopY;
    } else if (k === TOP) {
      x = this.top.topX;
      y = f.floor(this.top.topX);
    } else if (k === BUBBLES) {
      const i = this.bubbles.nearest(f.px[h], f.py[h]);
      if (i < 0) return 0.2;
      x = this.bubbles.bx[i];
      y = this.bubbles.by[i];
    } else return 0.5;
    const d = Math.hypot(x - f.px[h], y - f.py[h]) / (APPEAL_CELLS * f.cell);
    return 1 / (1 + d * d);
  }

  /** Writes the eye-catching toy into out; returns how strongly it catches the eye. */
  focus(out: Float32Array): number {
    const fetch = this.fetch;
    if (this.on[BALL] && this.hand.held !== BALL && (this.ball.ballHolder >= 0 || fetch.lie[BALL] === 0)) {
      out[0] = this.ball.ballX;
      out[1] = this.ball.ballY;
      return 1;
    }
    if (this.on[HOOP] && this.hoop.hoopMode === FLYING) {
      out[0] = this.hoop.hoopX;
      out[1] = this.hoop.hoopY;
      return 1;
    }
    let best = 0;
    for (let k = 0; k < TOYS.length; k++) {
      if (!this.on[k] || fetch.lie[k] === 0) continue;
      const fresh = fetch.stuck[k] ? 0.6 : Math.max(0, 1 - fetch.lie[k] / NOTICE_FOR);
      if (fresh <= best) continue;
      best = fresh;
      out[0] = fetch.lieX[k];
      out[1] = fetch.lieY[k];
    }
    return best;
  }

  /** Writes where head h playing toy k aims its neck and gaze; returns the pull. */
  aim(k: number, h: number, f: Field, out: Float32Array): number {
    switch (k) {
      case BALL:
        return this.ball.aim(h, f, out);
      case BUBBLES:
        return this.bubbles.aim(h, f, out);
      case HOOP:
        return this.hoop.aim(h, f, out);
      case KITE:
        return this.kite.aim(h, f, out);
      default:
        return this.top.aim(h, f, out);
    }
  }
}
