import { Container, type Sprite, Texture } from "pixi.js";
import { SOLARIZED, type Style } from "../config";
import { type FoeToken, TOOL_SCALE } from "./foe";
import type { HydraView } from "./hydra";
import { STRIKE_AT } from "./playback";
import { Spring } from "./spring";
import { BAR_LENGTH, type Textures, centered, mix } from "./textures";

const CLUB = 0;
const NOTE = 1;
const BRAND = 2;
const DRIP = 3;
const FAR = 4;
const HARPE = 5;
const BOW = 6;
const SCALES = 7;
const KIND: Record<Style, number> = { heracles: CLUB, orpheus: NOTE, iolaus: BRAND, medea: DRIP, apollo: FAR, nemesis: SCALES, hermes: HARPE, philoctetes: BOW };

/** Height in pixels at which Medea's drop hovers over the next head. */
export const HOVER = 60;

const LEAD = 0.55;
const BACK = 0.42;
const BRIEF_BACK = 0.38;
const BRIEF = 0.5;
const TAU = Math.PI * 2;
const QUARTER = Math.PI / 4;
const SHOTS = 16;
const MARKS = 12;
const HAND_W = 6;
const TURN_W = 8;
const SWAY = 0.2;
const SWAY_HZ = 3;
const LUNGE = 12;
const EMERGE = 0.3;

const CLUB_AXIS = Math.atan2(42 - 104, 84 - 34);
const CLUB_LEN = Math.hypot(84 - 34, 42 - 104);
const COCK = 0.5;
const LIFT = 1.6;
const RAISE = 0.52;
const CLUB_BACK = 6;
const DWELL = 0.28;
const CRUSH = 26;

const NOTE_S = 0.2;
const NOTE_FROM = 0.1;
const WAVE = 10;
const SING = 0.12;

const FLAME_BASE = 54;
const BRAND_FROM = 0.1;
const SEAT = 8;
const SEAR = 0.4;
const FLARE = 0.25;

const DROP_S = 0.15;
const DROP_TIP = 50;
const DROP_LEN = 102;
const FORM = 0.35;
const SQUEEZE = 0.1;

const ARROW_S = 0.27;
const ARROW_TIP = 62;
const ARROW_TAIL = 59;
const FAR_FROM = 0.12;
const FAR_ARC = 0.22;
const FAR_ARC_MAX = 90;
const SWEEP_SPAN = 0.18;

const LOOP_FROM = 0.35;
const BEHEAD = 0.4;
const LOOP_WIDTH = 0.35;
const TILT = 0.35;
const SWIFT = 2;

const BELLY = 20;
const STRING = 40;
const RELEASE = 0.58;
const DRAW = 8;
const BEND = 0.22;
const PINCH = 0.06;
const RELAX_W = 45;
const NOCK_IN = 0.22;

const SLASH = 34;
const FREE = 0;
const FLYING = 1;
const STUCK = 2;
const FADING = 3;
const SWEEP = 4;

const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

/** Each opponent's own basic attack: its tool's motion, and one shot or mark per blow. */
export class Strikes {
  readonly layer = new Container();
  private kind = CLUB;
  private tint = 0xffffff;
  private bg: number = SOLARIZED.base3;
  private readonly tool: Sprite;
  private readonly harpe: Texture;
  private readonly venom: Texture;
  private readonly shots: Sprite[] = [];
  private readonly shotState = new Uint8Array(SHOTS);
  private readonly shotAge = new Float32Array(SHOTS);
  private readonly shotSpan = new Float32Array(SHOTS);
  private readonly shotAlpha = new Float32Array(SHOTS);
  private readonly shotSlot = new Int16Array(SHOTS).fill(-1);
  private readonly shotKey = new Int32Array(SHOTS);
  private readonly shotOffX = new Float32Array(SHOTS);
  private readonly shotOffY = new Float32Array(SHOTS);
  private readonly shotSX = new Float32Array(SHOTS);
  private readonly shotSY = new Float32Array(SHOTS);
  private readonly shotTX = new Float32Array(SHOTS);
  private readonly shotTY = new Float32Array(SHOTS);
  private readonly marks: Sprite[] = [];
  private readonly markAge = new Float32Array(MARKS);
  private readonly markSpan = new Float32Array(MARKS);
  private readonly markIn = new Float32Array(MARKS);
  private readonly markLen = new Float32Array(MARKS);
  private readonly markThick = new Float32Array(MARKS);
  private readonly markWX = new Float32Array(MARKS);
  private readonly markWY = new Float32Array(MARKS);
  private nextShot = 0;
  private nextMark = 0;
  private flying = -1;
  private armed = true;
  private loosed = false;
  private ox = 0;
  private oy = 0;
  private readonly hand = new Spring();
  private readonly glyphTurn = new Spring();
  private hx = 0;
  private hy = 0;
  private cx = 0;
  private cy = 0;
  private neck = 0;
  private scale = 1;
  private bx = 0;
  private by = 0;
  private fx = 0;
  private fy = 0;
  private ts = TOOL_SCALE;
  private k = 1;
  private gapMs = 600;
  private window = 0.3;
  private h = 0;
  private dir = 0;
  private px = 0;
  private py = 0;
  private pr = 0;
  private psx = 1;
  private psy = 1;
  private rx = 0;
  private ry = 0;
  private rr = 0;
  private ix = 0;
  private iy = 0;
  private ir = 0;
  private isx = 1;
  private isy = 1;
  private lx = 1;
  private ly = 0;
  private lLen = 0;
  private lw = 0;
  private lh = 1;
  private looping = false;
  private since = Infinity;
  private span = 1;

  constructor(
    tex: Textures,
    private readonly token: FoeToken,
    private readonly view: HydraView,
  ) {
    this.harpe = tex.harpe;
    this.venom = tex.venom;
    for (let i = 0; i < MARKS; i++) this.marks.push(centered(tex.bar, this.layer));
    this.tool = centered(tex.disc, this.layer);
    for (let i = 0; i < SHOTS; i++) this.shots.push(centered(tex.disc, this.layer));
    this.hide();
  }

  /** Multiplies the speed at which the tool rides the rim. */
  get swift(): number {
    return this.kind === HARPE ? SWIFT : 1;
  }

  /** Whether the tool stays at the token and shoots from afar. */
  get far(): boolean {
    return this.kind === FAR;
  }

  /** Whether the tool hovers above the next head instead of riding the rim. */
  get hovers(): boolean {
    return this.kind === DRIP;
  }

  setTheme(bg: number): void {
    this.bg = bg;
  }

  /** Arms the attack of an opponent whose token glyph is emblem. */
  start(style: Style, tint: number, emblem: Texture): void {
    const kind = KIND[style];
    this.kind = kind;
    this.tint = tint;
    this.tool.texture = kind === HARPE ? this.harpe : emblem;
    if (kind === CLUB) this.tool.anchor.set(34 / 128, 104 / 128);
    else if (kind === BRAND) this.tool.anchor.set(0.5, 118 / 128);
    else if (kind === BOW) this.tool.anchor.set(84 / 128, 0.5);
    else this.tool.anchor.set(0.5);
    for (const s of this.shots) {
      s.texture = kind === BOW ? this.venom : emblem;
      s.anchor.set(0.5, kind === DRIP ? 114 / 128 : 0.5);
      s.tint = tint;
    }
    this.hide();
    this.layer.visible = true;
    this.hand.set(0);
    this.glyphTurn.set(0);
  }

  hide(): void {
    this.layer.visible = false;
    this.tool.visible = false;
    for (let i = 0; i < SHOTS; i++) {
      this.shotState[i] = FREE;
      this.shotSlot[i] = -1;
      this.shots[i].visible = false;
    }
    for (let i = 0; i < MARKS; i++) {
      this.markSpan[i] = 0;
      this.marks[i].visible = false;
    }
    this.flying = -1;
    this.armed = true;
    this.loosed = false;
    this.since = Infinity;
  }

  /** Sets the next head, the cut point on its neck, and the neck's angle. */
  target(hx: number, hy: number, cx: number, cy: number, neck: number): void {
    const near = this.kind === HARPE ? BEHEAD : 1;
    this.hx = hx;
    this.hy = hy;
    this.cx = hx + (cx - hx) * near;
    this.cy = hy + (cy - hy) * near;
    this.neck = neck;
  }

  /** Updates current-frame tool origin, facing, scale, level, and beat parameters before impact or drawing. */
  sync(gap: number, literal: boolean, rim: number, scale: number, dt: number, level = 1): void {
    const t = this.token;
    const looking = !Number.isNaN(t.lookX);
    this.gapMs = gap;
    this.k = literal ? 1 : BRIEF;
    this.window = (LEAD * gap) / 1000;
    this.scale = scale;
    this.bx = t.x;
    this.by = t.y;
    this.fx = looking ? t.lookX : t.x;
    this.fy = looking ? t.lookY : t.y + 1;
    this.ts = TOOL_SCALE * (1 + 0.1 * (level - 1)) * (1 - 0.25 * t.away);
    this.h = this.hand.step(rim >= 0 ? 1 : -1, HAND_W, dt);
  }

  /** Poses the tool for the coming blow or its recovery; a negative clock holds. */
  draw(clock: number, dt: number, time: number): void {
    const t = this.token;
    const lead = LEAD * this.gapMs;
    const p = clock < 0 ? 0 : clamp01((clock - STRIKE_AT * this.gapMs + lead) / lead);
    const looking = !Number.isNaN(t.lookX);
    this.rest(time);
    if (p > 0) {
      if (this.armed && p >= this.launchAt()) this.launch();
      this.pose(p);
    } else {
      this.armed = this.flying < 0;
      if (this.since < this.span) this.recover();
      else this.still();
    }
    this.place(t.chop, t.away);
    if (this.kind === FAR && looking) this.aimGlyph(dt);
    this.age(dt);
    this.since += dt;
  }

  /** Fires a quick parabolic arrow during Apollo's sweep finish. */
  volleyShot(tx: number, ty: number): void {
    if (this.kind !== FAR) return;
    const i = this.nextShot;
    this.nextShot = (i + 1) % SHOTS;
    if (this.flying === i) this.flying = -1;
    const s = this.shots[i];
    this.shotState[i] = SWEEP;
    this.shotAge[i] = 0;
    this.shotSpan[i] = SWEEP_SPAN;
    this.shotSlot[i] = -1;
    this.shotSX[i] = this.token.restX;
    this.shotSY[i] = this.token.restY;
    this.shotTX[i] = tx;
    this.shotTY[i] = ty;
    s.visible = true;
    s.tint = this.tint;
    s.scale.set(ARROW_S);
    s.alpha = 1;
    this.arcArrow(s, this.shotSX[i], this.shotSY[i], tx, ty, 0);
  }

  /** Lands the blow, placing shots and level-scaled marks at the cut. */
  hit(gap: number, slot: number, slotKey: number, level = 1): void {
    if (this.flying < 0 && this.launchAt() < 1) this.launch();
    this.pose(1);
    this.ix = this.px;
    this.iy = this.py;
    this.ir = this.pr;
    this.isx = this.psx;
    this.isy = this.psy;
    const i = this.flying;
    if (i >= 0) {
      const s = this.shots[i];
      this.shotState[i] = STUCK;
      this.shotAge[i] = 0;
      this.shotSpan[i] = this.kind === NOTE ? 0.28 : this.kind === DRIP ? 0.3 : this.kind === BOW ? 0.38 : 0.24;
      this.shotSlot[i] = slot;
      this.shotKey[i] = slotKey;
      this.shotOffX[i] = (s.x - this.hx) / Math.max(0.05, this.scale);
      this.shotOffY[i] = (s.y - this.hy) / Math.max(0.05, this.scale);
      this.flying = -1;
    }
    const brief = this.k < 1;
    const lv = level - 1;
    const lenMul = 1 + 0.42 * lv;
    const thickMul = 1 + 0.22 * lv;
    const slash = Math.max(18, Math.min(44, SLASH * this.scale)) * lenMul;
    const mx = this.kind === BRAND || this.kind === HARPE ? this.cx : this.hx;
    const my = this.kind === BRAND || this.kind === HARPE ? this.cy : this.hy;
    const baseAngle = this.kind === CLUB ? this.dir + Math.PI / 2 : this.kind === SCALES ? 0 : this.neck;
    if (this.kind === CLUB) this.mark(mx, my, baseAngle, Math.max(16, Math.min(34, CRUSH * this.scale)) * lenMul, 0.3 * thickMul, 0, brief ? 0.22 : 0.35);
    else if (this.kind === BRAND) this.mark(mx, my, baseAngle, slash * 0.85, 0.3 * thickMul, 0.22, brief ? 0.35 : 0.55);
    else if (this.kind === HARPE) this.mark(mx, my, baseAngle, slash, 0.26 * thickMul, 0.26, 0.3);
    else if (this.kind === SCALES) this.mark(mx, my, baseAngle, slash * 0.92, 0.28 * thickMul, 0.2, brief ? 0.24 : 0.4);
    else if (level >= 2) this.mark(mx, my, baseAngle, slash * 0.8, 0.24 * thickMul, 0.2, 0.28);
    if (level >= 3) this.mark(mx, my, baseAngle + Math.PI / 3, slash * 0.85, 0.26 * thickMul, 0.16, 0.32);
    if (level >= 5) this.mark(mx, my, baseAngle - Math.PI / 3, slash * 0.95, 0.28 * thickMul, 0.14, 0.36);
    if (this.kind === FAR && level >= 2) {
      const spread = 22 * Math.max(0.6, this.scale);
      for (let side = 1; side < level; side++) {
        const sign = side % 2 === 1 ? 1 : -1;
        const off = Math.ceil(side / 2) * spread * sign;
        this.volleyShot(this.hx + off, this.hy + Math.abs(off) * 0.25);
      }
    }
    this.looping = this.kind === HARPE;
    this.since = 0;
    this.span = this.looping ? this.window * (1 - LOOP_FROM) : ((brief ? BRIEF_BACK : BACK) * gap) / 1000;
  }

  /** Fades a shot in flight and eases the tool back when blows end early. */
  abort(): void {
    const i = this.flying;
    if (i >= 0) {
      this.shotState[i] = FADING;
      this.shotAge[i] = 0;
      this.shotSpan[i] = 0.15;
      this.shotAlpha[i] = this.shots[i].alpha;
      this.shotSlot[i] = -1;
      this.flying = -1;
    }
    this.ix = this.px;
    this.iy = this.py;
    this.ir = this.pr;
    this.isx = this.psx;
    this.isy = this.psy;
    this.looping = false;
    this.since = 0;
    this.span = 0.25;
  }

  /** Returns the anticipation at which the shot leaves, or 1 for a tool without shots. */
  private launchAt(): number {
    switch (this.kind) {
      case NOTE:
        return NOTE_FROM;
      case DRIP:
        return 0;
      case FAR:
        return FAR_FROM;
      case BOW:
        return 0;
      default:
        return 1;
    }
  }

  private launch(): void {
    const i = this.nextShot;
    this.nextShot = (i + 1) % SHOTS;
    this.flying = i;
    this.armed = false;
    this.loosed = false;
    this.shotState[i] = FLYING;
    this.shotSlot[i] = -1;
    const s = this.shots[i];
    s.visible = true;
    s.alpha = 0;
    s.tint = this.tint;
    if (this.kind === FAR) {
      this.ox = this.token.restX;
      this.oy = this.token.restY;
    } else {
      this.ox = this.bx;
      this.oy = this.kind === DRIP ? this.by + DROP_TIP * this.ts : this.by;
    }
  }

  /** Computes the tool's pose between blows. */
  private rest(time: number): void {
    const { bx, by, ts } = this;
    const dir = Math.atan2(this.fy - by, this.fx - bx);
    this.rx = bx;
    this.ry = by;
    this.rr = 0;
    if (this.kind === CLUB) {
      const axis = dir + this.h * COCK;
      const half = (CLUB_LEN * ts) / 2;
      this.rx = bx - Math.cos(axis) * half;
      this.ry = by - Math.sin(axis) * half;
      this.rr = axis - CLUB_AXIS;
    } else if (this.kind === NOTE) this.rr = SWAY * Math.sin(time * SWAY_HZ);
    else if (this.kind === BRAND) {
      this.ry = by + FLAME_BASE * ts;
      this.rr = 0.5 * SWAY * Math.sin(time * SWAY_HZ);
    } else if (this.kind === HARPE) this.rr = dir - (this.h >= 0 ? 1 : -1) * QUARTER;
    else if (this.kind === SCALES) this.rr = 0.35 * SWAY * Math.sin(time * SWAY_HZ);
    else if (this.kind === BOW) {
      this.rx = bx + Math.cos(dir) * BELLY * ts;
      this.ry = by + Math.sin(dir) * BELLY * ts;
      this.rr = dir;
    }
  }

  private still(): void {
    this.px = this.rx;
    this.py = this.ry;
    this.pr = this.rr;
    this.psx = this.psy = 1;
  }

  /** Computes the tool's and the shot's pose at anticipation p; 1 is the impact. */
  private pose(p: number): void {
    const { bx, by, k, ts } = this;
    const tx = this.fx + (this.hx - this.fx) * p;
    const ty = this.fy + (this.hy - this.fy) * p;
    const dir = Math.atan2(ty - by, tx - bx);
    const dx = Math.cos(dir);
    const dy = Math.sin(dir);
    this.dir = dir;
    this.still();
    switch (this.kind) {
      case CLUB: {
        const r = smooth(p / RAISE);
        const f = clamp01((p - RAISE) / (1 - RAISE)) ** 2;
        const half = (CLUB_LEN * ts) / 2;
        const cock = dir + this.h * COCK;
        const gx = bx - Math.cos(cock) * half - dx * CLUB_BACK * k * r;
        const gy = by - Math.sin(cock) * half - dy * CLUB_BACK * k * r;
        this.px = gx + (tx - dx * 2 * half - gx) * f;
        this.py = gy + (ty - dy * 2 * half - gy) * f;
        this.pr = dir + this.h * (COCK + LIFT * k * r) * (1 - f) - CLUB_AXIS;
        break;
      }
      case NOTE:
        this.psx = this.psy = 1 + SING * k * Math.sin(Math.PI * p);
        break;
      case BRAND: {
        const e = smooth((p - BRAND_FROM) / (1 - BRAND_FROM));
        this.px = this.rx + (tx - this.rx) * e;
        this.py = this.ry + (ty - SEAT * this.scale - this.ry) * e;
        this.pr = this.rr * (1 - e);
        break;
      }
      case DRIP: {
        const w = Math.sin(Math.PI * Math.min(1, p / FORM));
        this.psx = 1 + 0.5 * SQUEEZE * k * w;
        this.psy = 1 - SQUEEZE * k * w;
        break;
      }
      case HARPE: {
        const ax = this.fx + (this.cx - this.fx) * p - bx;
        const ay = this.fy + (this.cy - this.fy) * p - by;
        const len = Math.hypot(ax, ay) || 1;
        this.lx = ax / len;
        this.ly = ay / len;
        this.lLen = len;
        this.lw = Math.max(10, Math.min(26, LOOP_WIDTH * len)) * k;
        this.lh = this.h;
        this.loop((0.5 * Math.max(0, p - LOOP_FROM)) / (1 - LOOP_FROM));
        break;
      }
      case BOW: {
        const pull = this.pull(p);
        this.px = bx + dx * (BELLY * ts - DRAW * k * pull);
        this.py = by + dy * (BELLY * ts - DRAW * k * pull);
        this.pr = dir;
        this.psx = 1 + BEND * k * pull;
        this.psy = 1 - PINCH * k * pull;
        break;
      }
      case SCALES: {
        const lift = smooth(p / RAISE);
        const drop = clamp01((p - RAISE) / (1 - RAISE)) ** 2;
        const oy = by - 14 * k * lift;
        this.px = bx + (tx - bx) * drop;
        this.py = oy + (ty - oy) * drop;
        this.pr = this.h * 0.28 * k * (1 - drop) * lift;
        break;
      }
    }
    if (this.flying >= 0) this.fly(p, tx, ty, dir);
  }

  /** Returns how far the bow is drawn, relaxing critically damped after the release. */
  private pull(p: number): number {
    if (p <= RELEASE) return smooth(p / RELEASE);
    const x = RELAX_W * (p - RELEASE) * this.window;
    return (1 + x) * Math.exp(-x);
  }

  /** Places the harpe on its loop at τ; it crosses the neck halfway. */
  private loop(tau: number): void {
    const s = smooth(tau);
    const sin = Math.sin(Math.PI * s);
    const along = this.lLen * sin * sin;
    const side = this.lw * this.lh * Math.sin(TAU * s);
    const sgn = this.lh >= 0 ? 1 : -1;
    this.px = this.bx + this.lx * along - this.ly * side;
    this.py = this.by + this.ly * along + this.lx * side;
    this.pr = Math.atan2(this.ly, this.lx) - sgn * QUARTER + sgn * TILT * Math.sin(TAU * s);
  }

  /** Places an arcing arrow along a parabola from (ox, oy) to (tx, ty) at u. */
  private arcArrow(s: Sprite, ox: number, oy: number, tx: number, ty: number, u: number): void {
    const rawX = tx - ox;
    const rawY = ty - oy;
    const dist = Math.hypot(rawX, rawY) || 1;
    const arc = Math.min(FAR_ARC_MAX, dist * FAR_ARC);
    const tip = ARROW_TIP * ARROW_S;
    const inX = rawX;
    const inY = rawY + 4 * arc;
    const inL = Math.hypot(inX, inY) || 1;
    const ex = tx - (inX / inL) * tip;
    const ey = ty - (inY / inL) * tip;
    const vx = ex - ox;
    const vy = ey - oy;
    s.position.set(ox + vx * u, oy + vy * u - arc * 4 * u * (1 - u));
    s.rotation = Math.atan2(vy - arc * 4 * (1 - 2 * u), vx) + QUARTER;
  }

  /** Moves the shot in flight for anticipation p toward the target (tx, ty). */
  private fly(p: number, tx: number, ty: number, dir: number): void {
    const s = this.shots[this.flying];
    switch (this.kind) {
      case NOTE: {
        const { ox, oy } = this;
        const u = clamp01((p - NOTE_FROM) / (1 - NOTE_FROM));
        const e = smooth(u);
        const vx = tx - ox;
        const vy = ty - oy;
        const off = (WAVE * this.k * Math.sin(TAU * e)) / (Math.hypot(vx, vy) || 1);
        s.position.set(ox + vx * e - vy * off, oy + vy * e + vx * off);
        s.rotation = 0;
        s.scale.set(NOTE_S * (0.55 + 0.45 * Math.min(1, u / 0.3)));
        s.alpha = Math.min(1, u / 0.15);
        break;
      }
      case DRIP: {
        const g = smooth(p / FORM);
        const u = clamp01((p - FORM) / (1 - FORM));
        if (u === 0) {
          this.ox = this.bx;
          this.oy = this.by + DROP_TIP * this.ts;
        }
        const formed = this.oy + DROP_LEN * DROP_S;
        const y = u > 0 ? formed + (ty - formed) * u * u : this.oy + DROP_LEN * DROP_S * (0.35 + 0.65 * g);
        s.position.set(this.ox + (tx - this.ox) * u, y);
        s.rotation = 0;
        s.scale.set(DROP_S * (0.35 + 0.65 * g));
        s.alpha = Math.min(1, 4 * g);
        break;
      }
      case FAR: {
        const u = clamp01((p - FAR_FROM) / (1 - FAR_FROM));
        this.arcArrow(s, this.ox, this.oy, tx, ty, u);
        s.scale.set(ARROW_S);
        s.alpha = Math.min(1, u / 0.12);
        break;
      }
      case BOW: {
        const dx = Math.cos(dir);
        const dy = Math.sin(dir);
        const pull = p <= RELEASE ? this.pull(p) : 1;
        const back = BELLY * this.ts - DRAW * this.k * pull - STRING * this.ts * (1 + BEND * this.k * pull) + ARROW_TAIL * ARROW_S;
        const nx = this.bx + dx * back;
        const ny = this.by + dy * back;
        if (p <= RELEASE) {
          this.ox = nx;
          this.oy = ny;
          s.position.set(nx, ny);
          s.rotation = dir + QUARTER;
        } else {
          if (!this.loosed) {
            this.ox = nx;
            this.oy = ny;
            this.loosed = true;
          }
          const u = (p - RELEASE) / (1 - RELEASE);
          const a = Math.atan2(ty - this.oy, tx - this.ox);
          const tip = ARROW_TIP * ARROW_S;
          s.position.set(this.ox + (tx - Math.cos(a) * tip - this.ox) * u, this.oy + (ty - Math.sin(a) * tip - this.oy) * u);
          s.rotation = a + QUARTER;
        }
        s.scale.set(ARROW_S);
        s.alpha = smooth(p / NOCK_IN);
        break;
      }
    }
  }

  /** Eases the tool from impact back to rest; the harpe finishes its loop. */
  private recover(): void {
    const q = this.since / this.span;
    if (this.looping) {
      this.loop(0.5 + 0.5 * q);
      this.pr += wrap(this.rr - this.pr) * smooth(q);
      this.psx = this.psy = 1;
      return;
    }
    const hold = this.kind === CLUB ? DWELL : this.kind === BRAND ? SEAR : 0;
    const e = smooth((q - hold) / (1 - hold));
    this.px = this.ix + (this.rx - this.ix) * e;
    this.py = this.iy + (this.ry - this.iy) * e;
    this.pr = this.ir + wrap(this.rr - this.ir) * e;
    this.psx = this.isx + (1 - this.isx) * e;
    this.psy = this.isy + (1 - this.isy) * e;
    if (this.kind === BRAND && q < hold) this.psy = this.isy * (1 + FLARE * this.k * Math.sin((Math.PI * q) / hold));
  }

  /** Draws the tool at its pose, fading in as it leaves the token; finishing chops lunge. */
  private place(chop: number, away: number): void {
    const tool = this.tool;
    tool.visible = this.kind !== FAR && away > 0.02;
    if (!tool.visible) return;
    const a = Math.atan2(this.fy - this.py, this.fx - this.px);
    tool.position.set(this.px + Math.cos(a) * LUNGE * chop, this.py + Math.sin(a) * LUNGE * chop);
    tool.rotation = this.pr;
    const flip = this.kind === HARPE ? (this.looping ? (this.lh >= 0 ? 1 : -1) : this.h >= 0 ? 1 : -1) : 1;
    tool.scale.set(this.ts * this.psx, this.ts * this.psy * flip);
    tool.tint = mix(this.bg, this.tint, away);
    tool.alpha = smooth(away / EMERGE);
  }

  /** Turns the arrow on the token toward the initial arc tangent to the next head. */
  private aimGlyph(dt: number): void {
    const t = this.token;
    const dx = this.fx - t.restX;
    const dy = this.fy - t.restY;
    const arc = Math.min(FAR_ARC_MAX, Math.hypot(dx, dy) * FAR_ARC);
    const goal = Math.atan2(dy - 4 * arc, dx) + QUARTER;
    const now = this.glyphTurn.value;
    t.turn(this.glyphTurn.step(now + wrap(goal - now), TURN_W, dt));
  }

  /** Ages stuck shots, sweep arrows, and world-locked cut marks. */
  private age(dt: number): void {
    const view = this.view;
    for (let i = 0; i < SHOTS; i++) {
      const state = this.shotState[i];
      if (state !== STUCK && state !== FADING && state !== SWEEP) continue;
      const s = this.shots[i];
      this.shotAge[i] += dt;
      const u = this.shotAge[i] / this.shotSpan[i];
      if (u >= 1) {
        this.shotState[i] = FREE;
        this.shotSlot[i] = -1;
        s.visible = false;
        continue;
      }
      if (state === SWEEP) {
        this.arcArrow(s, this.shotSX[i], this.shotSY[i], this.shotTX[i], this.shotTY[i], u);
        s.alpha = Math.min(1, u / 0.12, (1 - u) / 0.25);
        continue;
      }
      if (state === FADING) {
        s.alpha = this.shotAlpha[i] * (1 - u);
        continue;
      }
      const slot = this.shotSlot[i];
      let slotFade = 1;
      if (slot >= 0) {
        if (!view.slotAlive(slot, this.shotKey[i])) {
          this.shotState[i] = FREE;
          this.shotSlot[i] = -1;
          s.visible = false;
          continue;
        }
        s.position.set(view.slotScreenX(slot) + this.shotOffX[i] * view.scale, view.slotScreenY(slot) + this.shotOffY[i] * view.scale);
        slotFade = view.slotFade(slot);
      }
      if (this.kind === NOTE) {
        s.scale.set(NOTE_S * (1 - 0.5 * u));
        s.alpha = (1 - u) * slotFade;
      } else if (this.kind === DRIP) {
        const e = 1 - (1 - u) * (1 - u);
        s.scale.set(DROP_S * (1 + 0.8 * e), DROP_S * (1 - 0.7 * e));
        s.alpha = (1 - u) * slotFade;
      } else s.alpha = (1 - u * u) * slotFade;
    }
    for (let i = 0; i < MARKS; i++) {
      if (this.markSpan[i] === 0) continue;
      const m = this.marks[i];
      this.markAge[i] += dt;
      const t = this.markAge[i] / this.markSpan[i];
      if (t >= 1) {
        this.markSpan[i] = 0;
        m.visible = false;
        continue;
      }
      m.position.set(view.toScreenX(this.markWX[i]), view.toScreenY(this.markWY[i]));
      const into = this.markIn[i];
      const grow = into > 0 ? Math.min(1, t / into) : 1;
      m.scale.set((this.markLen[i] * (1 - (1 - grow) * (1 - grow))) / BAR_LENGTH, this.markThick[i]);
      m.alpha = t < into ? 1 : 1 - (t - into) / (1 - into);
    }
  }

  /** Starts a world-locked stroke that draws in over the share into of its span. */
  private mark(x: number, y: number, angle: number, len: number, thick: number, into: number, span: number): void {
    const i = this.nextMark;
    this.nextMark = (i + 1) % MARKS;
    const m = this.marks[i];
    this.markWX[i] = this.view.worldX(x);
    this.markWY[i] = this.view.worldY(y);
    m.position.set(x, y);
    m.rotation = angle;
    m.tint = this.tint;
    m.alpha = 1;
    m.visible = true;
    m.scale.set(into > 0 ? 0 : len / BAR_LENGTH, thick);
    this.markAge[i] = 0;
    this.markSpan[i] = span;
    this.markIn[i] = into;
    this.markLen[i] = len;
    this.markThick[i] = thick;
  }
}
