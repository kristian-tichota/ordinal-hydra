import type { Sprite } from "pixi.js";
import { sound } from "../../audio/sound";
import { clamp } from "../num";
import type { Fetch } from "./fetch";
import { BALL, BALL_R, BRISK, type Field, GRAVITY, type Hand, PICK_UP, STRAIN, THROW_MAX, TOY, aimAt, partner, rand, reaches, reachesGround, shade, slope, sweep } from "./field";

const GLYPH_BALL = 46;
const TOSS_BELOW = 120;
const CATCH = 1.4;
const CATCH_LATE = 0.4;
const FUMBLE_ODDS = 0.04;
const POP = 300;
const POP_KEEP = 0.2;
const DISMAY = 0.6;
const BODY_BOUNCE = 1.25;
const BODY_SPEED = 120;
const REST_ODDS = 0.5;
const REST_HYDRAS = 1.5;
const REST_PULL = 0.2;
const LUNGE = 0.35;
const THRUST = 0.26;
const SINK_TIME = 0.5;
const KEEP_ODDS = 0.4;
const SINK = 0.45;
const DRAW_BACK = 0.9;
const RISE = 0.9;
const LEAD = 0.8;
const SETTLE_IN = 22;
const REST_SPEED = 10;
const BOUNCE = 80;
const DRIFT = 4;
const DRIFT_TIME = 0.6;
const BALL_NEAR = 1.5;
const BALL_FAR = 5;

/** The ball: it flies, bounces, and passes from mouth to mouth. */
export class Ball {
  ballX = 0;
  ballY = 0;
  ballVX = 0;
  ballVY = 0;
  ballSpin = 0;
  ballWait = 0;
  /** Head the ball flies to, its flight time left, and where that head waits. */
  ballCatcher = -1;
  ballT = 0;
  ballAX = 0;
  ballAY = 0;
  /** Head holding the ball before a throw, the hold time left, and the receiver. */
  ballHolder = -1;
  ballHold = 0;
  ballNext = -1;
  /** Where the holder's head caught the ball; its wind-up moves relative to this point. */
  ballHX = 0;
  ballHY = 0;
  serve = 0;
  /** Seconds the holder rests with the ball before its wind-up. */
  private rest = 0;
  /** Whether the catcher of the ball in flight fumbles it; the head that fumbled and its seconds of dismay. */
  private fumble = false;
  private fumbler = -1;
  private dismay = 0;
  /** Seconds a fetching head has strained toward the ball lying on the ground. */
  private reachFor = 0;
  /** Where the ball last moved more than a few pixels, and how long it has stayed near there. */
  private anchorX = 0;
  private anchorFor = 0;

  constructor(
    private readonly hand: Hand,
    private readonly fetch: Fetch,
    readonly sprite: Sprite,
    readonly shadow: Sprite,
  ) {}

  /** Places the ball afresh for a new field. */
  reset(f: Field, mid: number): void {
    this.ballX = mid + f.cell * 0.5;
    this.ballY = f.top + (f.ground - f.top) * 0.3;
    this.ballVX = this.ballVY = 0;
    this.ballCatcher = -1;
    this.ballT = 0;
  }

  forget(): void {
    this.ballCatcher = this.ballHolder = this.ballNext = this.fumbler = -1;
  }

  /** Throws the released ball, or passes it to head h when let go slowly. */
  release(vx: number, vy: number, h: number, f: Field): void {
    if (Math.hypot(vx, vy) < TOSS_BELOW * f.scale && h >= 0) this.pass(h, f);
    else {
      this.ballVX = vx;
      this.ballVY = vy;
      this.ballCatcher = -1;
    }
  }

  /** Writes where head h aims while it plays with the ball; returns the pull. */
  aim(h: number, f: Field, out: Float32Array): number {
    if (this.fetch.stuck[BALL]) return aimAt(out, this.ballX, this.ballY, this.ballX, this.ballY, STRAIN, -1);
    if (h === this.ballHolder) return this.windUp(h, f, out);
    if (h === this.fumbler && this.dismay > 0) return aimAt(out, this.ballX, this.ballY, this.ballX, this.ballY, 1, -1);
    if (h === this.ballNext && this.ballHolder >= 0) return aimAt(out, f.x[h], f.y[h] - f.r[h], this.ballX, this.ballY, 0.4);
    if (h === this.ballCatcher && this.ballT > LUNGE) return aimAt(out, this.ballAX, this.ballAY, this.ballX, this.ballY, 1);
    if (h === this.ballCatcher) return aimAt(out, this.ballX + this.ballVX * 0.08, this.ballY + this.ballVY * 0.08, this.ballX, this.ballY, 1);
    const x = this.ballX + this.ballVX * 0.12;
    const y = this.ballY + this.ballVY * 0.12;
    return aimAt(out, x, y, this.ballX, this.ballY, reaches(f, h, this.ballX, this.ballY) ? 1 : 0);
  }

  step(dt: number, f: Field): void {
    if (this.serve > 0) {
      this.serve -= dt;
      this.sprite.visible = this.shadow.visible = false;
      if (this.serve > 0 || f.count === 0) return;
      const h = Math.floor(Math.random() * f.count);
      this.ballX = f.x[h];
      this.ballY = f.top;
      this.ballVY = 0;
      this.pass(h, f);
    }
    this.ballT -= dt;
    if (this.ballT < -CATCH_LATE) this.ballCatcher = -1;
    const s = f.scale;
    const r = BALL_R * s;
    this.ballWait = Math.max(0, this.ballWait - dt);
    this.dismay -= dt;
    if (this.ballHolder >= f.count || this.ballNext >= f.count) this.ballHolder = this.ballNext = -1;
    if (this.ballHolder >= 0 && this.hand.held !== BALL) {
      const h = this.ballHolder;
      if (this.rest > 0 && (this.rest -= dt) <= 0) {
        this.ballHX = f.x[h];
        this.ballHY = f.y[h];
      }
      this.mouth(h, r, f, 1 - Math.exp(-dt * SETTLE_IN));
      this.ballVX = this.ballVY = 0;
      this.ballHold -= dt;
      if (this.ballHold <= 0) {
        this.ballHolder = -1;
        this.pass(this.ballNext, f);
        this.ballNext = -1;
      }
      this.draw(r, f);
      return;
    }
    if (this.hand.held === BALL) {
      this.ballX = this.hand.grabX;
      this.ballY = this.hand.grabY;
      this.ballVX = this.hand.throwVX;
      this.ballVY = this.hand.throwVY;
    } else this.fly(dt, r, f);
    const ground = f.floor(this.ballX);
    if (Math.abs(this.ballX - this.anchorX) > DRIFT * s) {
      this.anchorX = this.ballX;
      this.anchorFor = 0;
    } else this.anchorFor += dt;
    const low = this.ballY > ground - r * 3;
    const resting = low && ((Math.abs(this.ballVX) < REST_SPEED * s && Math.abs(this.ballVY) < BOUNCE * s) || this.anchorFor > DRIFT_TIME);
    this.fetch.settle(BALL, resting, this.ballX, this.ballY, dt, f);
    this.pickUp(resting && this.hand.held !== BALL, dt, f);
    this.ballSpin += (this.ballVX * dt) / r;
    this.draw(r, f);
  }

  /** Moves the free ball under gravity off the walls, the ground, and the bodies, into a playing head's mouth. */
  private fly(dt: number, r: number, f: Field): void {
    const s = f.scale;
    const g = GRAVITY * s;
    const fromX = this.ballX;
    const fromY = this.ballY;
    this.ballVY += g * dt;
    this.ballX += this.ballVX * dt;
    this.ballY += this.ballVY * dt;
    const into = (this.ballX < f.left + r && this.ballVX < 0) || (this.ballX > f.right - r && this.ballVX > 0);
    this.ballX = clamp(this.ballX, f.left + r, f.right - r);
    if (into) {
      sound.play("bounce", this.ballX, 0, Math.min(1, Math.abs(this.ballVX) / (THROW_MAX * s)));
      this.ballVX = -this.ballVX * 0.7;
      this.ballCatcher = -1;
    }
    const floor = f.floor(this.ballX) - r;
    if (this.ballY >= floor) {
      this.ballY = floor;
      if (this.ballVY >= BOUNCE * s) sound.play("bounce", this.ballX, 0, Math.min(1, this.ballVY / (THROW_MAX * s)));
      this.ballVY = Math.abs(this.ballVY) < BOUNCE * s ? 0 : -this.ballVY * 0.55;
      this.ballVX = (this.ballVX + g * slope(f, this.ballX) * dt) * Math.exp(-1.8 * dt);
      if (this.ballVY === 0 && Math.abs(this.ballVX) < REST_SPEED * s && Math.abs(slope(f, this.ballX)) < 0.02) this.ballVX = 0;
      this.ballCatcher = -1;
    }
    this.bounceOffBodies(r, f);
    for (let h = 0; h < f.count && this.ballWait <= 0; h++) {
      const catcher = h === this.ballCatcher;
      if (!catcher && f.task[h] !== TOY + BALL) continue;
      if (catcher && this.ballT > CATCH_LATE) continue;
      if (sweep(fromX, fromY, this.ballX, this.ballY, f.x[h], f.y[h]) > (r + f.r[h]) * (catcher ? CATCH : 1)) continue;
      if (catcher && this.fumble) this.pop(h, f);
      else this.catchBall(h, f);
      break;
    }
  }

  private draw(r: number, f: Field): void {
    const ground = f.floor(this.ballX);
    const sprite = this.sprite;
    sprite.position.set(this.ballX, this.ballY);
    sprite.rotation = this.ballSpin;
    sprite.scale.set(r / GLYPH_BALL);
    shade(this.shadow, this.ballX, ground, ground - r - this.ballY, r, f);
  }

  /** Hops the lying ball to a fetching head that has strained toward it for a moment. */
  private pickUp(lying: boolean, dt: number, f: Field): void {
    let near = -1;
    for (let h = 0; h < f.count && lying && near < 0; h++) if (f.task[h] === TOY + BALL && reachesGround(f, h, this.ballX)) near = h;
    this.reachFor = near >= 0 ? this.reachFor + dt : 0;
    if (near < 0 || this.reachFor < PICK_UP) return;
    this.reachFor = 0;
    this.pass(near, f);
  }

  /** Moves the ball by share k toward the mouth of head h, inside the side walls. */
  private mouth(h: number, r: number, f: Field, k: number): void {
    const dx = f.x[h] - f.px[h];
    const dy = f.y[h] - f.py[h];
    const d = Math.max(1e-3, Math.hypot(dx, dy));
    this.ballX += (f.x[h] + (dx / d) * (f.r[h] * 0.6 + r * 0.5) - this.ballX) * k;
    this.ballY += (f.y[h] + (dy / d) * (f.r[h] * 0.6 + r * 0.5) - this.ballY) * k;
    this.ballX = clamp(this.ballX, f.left + r, f.right - r);
  }

  /** Head h catches the ball, holds it a moment, and picks the next receiver. */
  private catchBall(h: number, f: Field): void {
    const c = partner(f, h, BALL, BALL_NEAR, BALL_FAR);
    this.ballHolder = h;
    this.ballNext = c >= 0 ? c : h;
    this.ballCatcher = -1;
    this.rest = Math.random() < Math.min(REST_ODDS, REST_HYDRAS / Math.max(1, f.bodies)) ? rand(2, 4) : 0;
    this.ballHold = this.rest + THRUST + SINK_TIME + (Math.random() < KEEP_ODDS ? rand(0.8, 1.8) : rand(0, 0.2));
    this.ballHX = f.x[h];
    this.ballHY = f.y[h];
    f.claim(h, TOY + BALL, this.ballHold + 0.4);
    sound.play("catch", f.x[h]);
    if (this.ballNext !== h) f.claim(this.ballNext, TOY + BALL, this.ballHold + 1.6);
    f.cheer(h);
  }

  /** Aims the holder: a loose rest on a small stage, a pause, a sink away from the receiver, then a throwing thrust. */
  private windUp(h: number, f: Field, out: Float32Array): number {
    const c = this.ballNext;
    const self = c < 0 || c === h;
    const tx = self ? this.ballHX : f.x[c];
    const ty = self ? this.ballHY - f.reach[h] * 3 : f.y[c];
    const side = self ? (f.x[h] >= f.px[h] ? 1 : -1) : Math.sign(tx - this.ballHX) || 1;
    const reach = f.reach[h];
    if (this.rest > 0) return aimAt(out, this.ballHX, this.ballHY, tx, ty, REST_PULL);
    if (this.ballHold > THRUST + SINK_TIME) return aimAt(out, this.ballHX, this.ballHY, tx, ty, 0.6);
    if (this.ballHold > THRUST) return aimAt(out, this.ballHX - side * DRAW_BACK * reach, this.ballHY + SINK * reach, tx, ty, 1, BRISK);
    return aimAt(out, this.ballHX + side * LEAD * reach, this.ballHY - RISE * reach, tx, ty, 1, BRISK);
  }

  /** Pops the fumbled ball up and back off the mouth of head h, to fall close by. */
  private pop(h: number, f: Field): void {
    this.fumble = false;
    this.fumbler = h;
    this.dismay = DISMAY;
    this.ballCatcher = -1;
    this.ballVX = -this.ballVX * POP_KEEP;
    this.ballVY = -POP * f.scale;
    this.ballWait = 0.3;
    sound.play("bounce", f.x[h], 0, 0.4);
  }

  /** Sends the ball on an arc to head c, which rarely fumbles it; c waits for it. */
  private pass(c: number, f: Field): void {
    const g = GRAVITY * f.scale;
    this.fumble = Math.random() < FUMBLE_ODDS;
    const ax = f.x[c] + rand(-0.3, 0.3) * f.r[c];
    const ay = f.y[c] - f.r[c] * 0.5;
    const time = clamp(0.75 + Math.hypot(ax - this.ballX, ay - this.ballY) / (1100 * f.scale), 0.8, 1.5);
    this.ballVX = (ax - this.ballX) / time;
    this.ballVY = (ay - this.ballY - 0.5 * g * time * time) / time;
    this.ballAX = f.x[c];
    this.ballAY = f.y[c];
    this.ballT = time;
    this.ballCatcher = c;
    this.ballWait = 0.25;
    f.claim(c, TOY + BALL, time + 1.2);
  }

  /** Pushes the ball out of every body disc, reflects its velocity off the disc, and caps its sideways speed. */
  private bounceOffBodies(r: number, f: Field): void {
    for (let i = 0; i < f.bodies; i++) {
      const dx = this.ballX - f.bodyX[i];
      const dy = this.ballY - f.bodyY[i];
      const d = Math.hypot(dx, dy);
      const gap = r + f.bodyR[i] - d;
      if (gap <= 0 || d < 1e-3) continue;
      const nx = dx / d;
      const ny = dy / d;
      this.ballX += nx * gap;
      this.ballY = Math.min(this.ballY + ny * gap, f.floor(this.ballX) - r);
      const along = this.ballVX * nx + this.ballVY * ny;
      if (along < 0) {
        this.ballVX -= BODY_BOUNCE * along * nx;
        this.ballVY -= BODY_BOUNCE * along * ny;
        if (Math.abs(nx) > 0.2 && this.ballVY === 0) this.ballVX += nx * 40 * f.scale;
      }
      this.ballVX = clamp(this.ballVX, -BODY_SPEED * f.scale, BODY_SPEED * f.scale);
      if (this.ballVY === 0 && Math.abs(this.ballVX) < REST_SPEED * f.scale) this.ballVX = 0;
    }
  }
}
