import { Container, Graphics, type Sprite } from "pixi.js";
import { ROLE, SOLARIZED, VIEW } from "../config";
import type { Heartbeat } from "./body";
import type { Moods } from "./mood";
import type { Palette } from "./palette";
import { LIVE, SLOTS, type Slots } from "./slots";
import { Spring } from "./spring";
import { BAR_LENGTH, EMBLEM_SIZE, GLOW_SIZE, RING_RADIUS, type Textures, centered, mix } from "./textures";
import { PLAIN } from "./tree";

const R = VIEW.bodyRadius;
const TAU = Math.PI * 2;
const FADE_W = 8;
const READY_W = 7;
const INTENSITY_W = 4;
const PULSE_RINGS = 3;
const C1_PERIOD = 1.15;
const C1_SPAN = 1.15;
const DROPS = 14;
const MINUSES = 12;
const NECK_TICKS = 180;
const KNOT_RINGS = 96;
const HEAD_CAPS = 64;
const WAVE_LAG = 0.9;
const WAVE_SPAN = 5.5;
const T2 = [0.36, 0.66];
const T3 = [0.28, 0.52, 0.76];

export interface MotionMod {
  fanScale: number;
  lenScale: number;
  droopBias: number;
  swayScale: number;
}

/** Smoothly blended visual modifiers and attached vector marks for regular Challenges 1 through 9. */
export class ChallengeFx {
  readonly under = new Container();
  readonly mid = new Container();
  readonly over = new Container();

  wash = 0;
  darken = 0;
  cool = 0;
  dimHeart = 0;
  darkCore = 0;
  hollow = 0;
  diamondKnots = 0;
  beatRate = 1;
  beatAmpScale = 1;
  singleBeat = 0;
  neckWidthScale = 1;
  waveAmpScale = 1;
  waveRateScale = 1;
  sag = 0;
  headWidthScale = 1;
  timeScale = 1;
  extraStrain = 0;
  wearyBias = 0;
  readonly motion: MotionMod = { fanScale: 1, lenScale: 1, droopBias: 0, swayScale: 1 };

  private id = 0;
  private shown = 0;
  private readyGoal = 0;
  private intensityGoal = 0;
  private readonly presence = new Spring();
  private readonly ready = new Spring();
  private readonly intensity = new Spring();
  private dark = false;
  private accent: number = SOLARIZED.base01;
  private warnAccent: number = ROLE.foe;
  private bodyColor: number = ROLE.hydra;
  private headColor: number = ROLE.hydra;
  private neckColor: number = ROLE.hydra;
  private eyeColor: number = SOLARIZED.base03;

  private readonly readyGlow: Sprite;
  private readonly readyRing: Sprite;
  private readonly pulseRings: Sprite[] = [];
  private readonly c1Collar = new Graphics();
  private readonly c3Ticks = new Graphics();
  private readonly c4Anchor = new Graphics();
  private readonly c5Arcs = new Graphics();
  private readonly c7Arcs = new Graphics();
  private readonly c8CoreRim = new Graphics();
  private readonly c9Stasis = new Graphics();

  private readonly neckTickSprites: Sprite[] = [];
  private readonly knotRingSprites: Sprite[] = [];
  private readonly headCapSprites: Sprite[] = [];
  private shownTicks = 0;
  private shownRings = 0;
  private shownCaps = 0;

  private readonly dropSprites: Sprite[] = [];
  private readonly dropX = new Float32Array(DROPS);
  private readonly dropY = new Float32Array(DROPS);
  private readonly dropVy = new Float32Array(DROPS);
  private readonly dropAge = new Float32Array(DROPS);
  private readonly dropLife = new Float32Array(DROPS);
  private readonly dropSize = new Float32Array(DROPS);
  private dropSpawn = 0;
  private dropNext = 0;

  private readonly minusSprites: Sprite[] = [];
  private readonly minusX = new Float32Array(MINUSES);
  private readonly minusY = new Float32Array(MINUSES);
  private readonly minusVy = new Float32Array(MINUSES);
  private readonly minusAge = new Float32Array(MINUSES);
  private readonly minusLife = new Float32Array(MINUSES);
  private readonly minusSize = new Float32Array(MINUSES);
  private minusSpawn = 0;
  private minusNext = 0;
  private seed = 1;

  private pulseClock = 0;
  private readonly pulseAge = new Float32Array(PULSE_RINGS).fill(-1);
  private pulseNext = 0;
  private readonly liveHeads = new Int16Array(SLOTS);

  constructor(tex: Textures) {
    this.readyGlow = centered(tex.glow, this.under);
    this.readyRing = centered(tex.ring, this.under);
    this.readyGlow.tint = this.readyRing.tint = SOLARIZED.blue;
    this.readyGlow.visible = this.readyRing.visible = false;

    for (let i = 0; i < PULSE_RINGS; i++) {
      const s = centered(tex.ring, this.under);
      s.visible = false;
      this.pulseRings.push(s);
    }

    this.buildCollar();
    this.buildC3Ticks();
    this.buildAnchor();
    this.buildC5Arcs();
    this.buildC7Arcs();
    this.buildCoreRim();
    this.buildStasis();
    this.under.addChild(this.c1Collar, this.c3Ticks, this.c4Anchor, this.c5Arcs, this.c7Arcs, this.c9Stasis);
    this.over.addChild(this.c8CoreRim);

    for (let i = 0; i < NECK_TICKS; i++) {
      const s = centered(tex.bar, this.mid);
      s.visible = false;
      this.neckTickSprites.push(s);
    }
    for (let i = 0; i < KNOT_RINGS; i++) {
      const s = centered(tex.ring, this.mid);
      s.visible = false;
      this.knotRingSprites.push(s);
    }
    for (let i = 0; i < HEAD_CAPS; i++) {
      const s = centered(tex.bar, this.over);
      s.visible = false;
      this.headCapSprites.push(s);
    }

    for (let i = 0; i < DROPS; i++) {
      const s = centered(tex.drop, this.over);
      s.visible = false;
      this.dropSprites.push(s);
    }
    for (let i = 0; i < MINUSES; i++) {
      const s = centered(tex.minus, this.over);
      s.visible = false;
      this.minusSprites.push(s);
    }
    this.hideAll();
  }

  /** Returns the active regular Challenge id, or 0 when inactive. */
  get active(): number {
    return this.id;
  }

  /** Returns the Challenge id currently drawn during fade-out. */
  get displayed(): number {
    return this.presence.value > 0.01 ? this.shown : 0;
  }

  /** Returns the blended readiness in [0, 1]. */
  get readyWeight(): number {
    return Math.max(0, Math.min(1, this.ready.value));
  }

  /** Sets the active Challenge id (0 through 9), completion readiness, and live mechanical intensity. */
  set(id: number, ready = false, intensity = 0): boolean {
    const crossedReady = id > 0 && id === this.id && ready && this.readyGoal === 0;
    if (id !== this.id) {
      if (id > 0) {
        if (this.shown !== id) {
          this.clearParticles();
          this.pulseClock = C1_PERIOD * 0.85;
          if (this.shown > 0) this.presence.set(0);
        }
        this.shown = id;
      }
      this.id = id;
    }
    this.readyGoal = id > 0 && ready ? 1 : 0;
    this.intensityGoal = id > 0 ? Math.max(0, Math.min(1, intensity)) : 0;
    return crossedReady;
  }

  setTheme(dark: boolean, palette: Palette): void {
    this.dark = dark;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    this.accent = ink;
    this.warnAccent = mix(ROLE.foe, ink, dark ? 0.22 : 0.28);
    this.bodyColor = palette.body;
    this.headColor = palette.head[0];
    this.neckColor = palette.neck[0];
    this.eyeColor = palette.eye;
  }

  /** Advances transitions and updates scalar visual modifiers for the current frame. */
  step(dt: number, time: number): void {
    const goal = this.id > 0 ? 1 : 0;
    const w = Math.max(0, Math.min(1, this.presence.step(goal, FADE_W, dt)));
    if (goal === 0 && w < 0.005) {
      this.presence.set(0);
      this.shown = 0;
      this.clearParticles();
    }
    const r = Math.max(0, Math.min(1, this.ready.step(this.readyGoal, READY_W, dt)));
    const p = Math.max(0, Math.min(1, this.intensity.step(this.intensityGoal, INTENSITY_W, dt)));
    const c = w > 0.005 ? this.shown : 0;

    this.wash = 0;
    this.darken = 0;
    this.cool = 0;
    this.dimHeart = 0;
    this.darkCore = 0;
    this.hollow = 0;
    this.diamondKnots = 0;
    this.beatRate = 1;
    this.beatAmpScale = 1;
    this.singleBeat = 0;
    this.neckWidthScale = 1;
    this.waveAmpScale = 1;
    this.waveRateScale = 1;
    this.sag = 0;
    this.headWidthScale = 1;
    this.timeScale = 1;
    this.extraStrain = 0;
    this.wearyBias = 0;
    this.motion.fanScale = 1;
    this.motion.lenScale = 1;
    this.motion.droopBias = 0;
    this.motion.swayScale = 1;

    switch (c) {
      case 1:
        this.singleBeat = w;
        this.beatRate = 1 + w;
        this.beatAmpScale = 1 + 0.45 * w;
        this.waveAmpScale = 1 - 0.92 * w;
        this.motion.swayScale = 1 - 0.85 * w;
        break;
      case 2:
        this.hollow = w;
        this.neckWidthScale = 1 - 0.14 * w;
        break;
      case 3:
        break;
      case 4:
        this.sag = 0.22 * w;
        this.motion.droopBias = 0.14 * w;
        this.waveRateScale = 1 - 0.48 * w;
        this.waveAmpScale = 1 - 0.32 * w;
        this.motion.swayScale = 1 - 0.4 * w;
        this.beatRate = 1 - 0.28 * w;
        break;
      case 5:
        this.motion.lenScale = 1 - 0.14 * w;
        break;
      case 6:
        this.wash = (1.05 + 0.25 * p) * w;
        this.dimHeart = 0.78 * w;
        this.neckWidthScale = 1 - 0.38 * w;
        this.headWidthScale = 1 - 0.12 * w;
        this.beatAmpScale = 1 - 0.55 * w;
        this.wearyBias = 0.35 * w * (1 - 0.8 * r);
        break;
      case 7:
        this.diamondKnots = w;
        this.wash = 0.24 * w;
        this.darken = 0.16 * w;
        this.motion.lenScale = 1 - 0.1 * w;
        this.waveAmpScale = 1 - 0.72 * w;
        this.waveRateScale = 1 + 0.45 * w;
        this.motion.swayScale = 1 - 0.65 * w;
        this.beatRate = 1 + 0.55 * w;
        this.extraStrain = 0.28 * w * (1 - 0.85 * r);
        break;
      case 8:
        this.darken = (0.45 + 0.32 * p) * w;
        this.darkCore = 0.92 * w;
        this.sag = (0.1 + 0.14 * p) * w;
        this.motion.droopBias = (0.08 + 0.12 * p) * w;
        this.waveRateScale = 1 - (0.25 + 0.3 * p) * w;
        this.waveAmpScale = 1 - 0.25 * w;
        this.motion.swayScale = 1 - (0.28 + 0.32 * p) * w;
        this.beatRate = 1 - (0.22 + 0.28 * p) * w;
        this.wearyBias = (0.22 + 0.25 * p) * w * (1 - 0.8 * r);
        break;
      case 9:
        this.cool = 0.88 * w;
        this.wash = 0.42 * w;
        this.timeScale = 1 - 0.96 * w;
        this.beatAmpScale = 1 - 0.75 * w;
        this.motion.swayScale = 1 - 0.92 * w;
        break;
    }

    if (c === 1) {
      this.pulseClock += dt;
      if (this.pulseClock >= C1_PERIOD) {
        this.pulseClock -= C1_PERIOD;
        this.pulseAge[this.pulseNext] = 0;
        this.pulseNext = (this.pulseNext + 1) % PULSE_RINGS;
      }
    }
    for (let i = 0; i < PULSE_RINGS; i++) {
      if (this.pulseAge[i] < 0) continue;
      this.pulseAge[i] += dt;
      if (this.pulseAge[i] >= C1_SPAN) this.pulseAge[i] = -1;
    }
    void time;
  }

  /** Positions and tints all attached Challenge visuals for the current frame. */
  draw(slots: Slots, bodyRadius: number, beat: Heartbeat, moods: Moods, camScale: number, dt: number, time: number, waveTime: number): void {
    const rootBeat = beat.pulse[0];
    const w = Math.max(0, Math.min(1, this.presence.value));
    const r = Math.max(0, Math.min(1, this.ready.value));
    const p = Math.max(0, Math.min(1, this.intensity.value));
    const c = w > 0.005 ? this.shown : 0;
    const scale = bodyRadius / R;
    const boost = Math.min(2.6, 1 / Math.max(0.32, camScale));

    const readyOn = r > 0.01 && w > 0.01;
    this.readyGlow.visible = this.readyRing.visible = readyOn;
    if (readyOn) {
      const breathe = 1 + 0.045 * Math.sin(time * 3.2);
      const hr = bodyRadius * 1.48 * breathe;
      this.readyGlow.scale.set((hr * 2.7) / GLOW_SIZE);
      this.readyGlow.alpha = (this.dark ? 0.34 : 0.24) * r * w;
      this.readyRing.scale.set(hr / RING_RADIUS);
      this.readyRing.alpha = 0.82 * r * w;
    }

    const markColor = mix(this.accent, SOLARIZED.blue, 0.8 * r);
    const warnColor = mix(this.warnAccent, SOLARIZED.blue, 0.85 * r);

    this.c1Collar.visible = c === 1;
    if (c === 1) {
      this.c1Collar.scale.set(scale * (1 + 0.05 * rootBeat));
      this.c1Collar.alpha = 0.78 * w;
      this.c1Collar.tint = mix(this.bodyColor, SOLARIZED.blue, 0.75 * r);
    }
    const pulseTint = mix(this.headColor, SOLARIZED.blue, 0.78 * r);
    for (let i = 0; i < PULSE_RINGS; i++) {
      const age = this.pulseAge[i];
      const sprite = this.pulseRings[i];
      const on = c === 1 && age >= 0;
      sprite.visible = on;
      if (!on) continue;
      const t = Math.min(1, age / C1_SPAN);
      const ease = 1 - (1 - t) * (1 - t);
      const rad = bodyRadius * (1.05 + 2.4 * ease);
      sprite.scale.set(rad / RING_RADIUS);
      sprite.tint = pulseTint;
      sprite.alpha = 0.7 * Math.pow(1 - t, 1.35) * w;
    }

    this.c3Ticks.visible = c === 3;
    if (c === 3) {
      this.c3Ticks.scale.set(scale * (1 + VIEW.beatAmp * rootBeat));
      this.c3Ticks.alpha = 0.82 * w;
      this.c3Ticks.tint = mix(this.bodyColor, SOLARIZED.blue, 0.78 * r);
    }
    this.drawC3(slots, c === 3 ? w : 0, r, boost, waveTime);

    this.c4Anchor.visible = c === 4;
    if (c === 4) {
      this.c4Anchor.scale.set(scale);
      this.c4Anchor.alpha = 0.86 * w;
      this.c4Anchor.tint = mix(mix(this.bodyColor, this.accent, 0.5), SOLARIZED.blue, 0.8 * r);
    }

    this.c5Arcs.visible = c === 5;
    if (c === 5) {
      this.c5Arcs.scale.set(scale);
      this.c5Arcs.alpha = 0.84 * w;
      this.c5Arcs.tint = warnColor;
    }
    this.drawHeadCaps(slots, beat, moods, c === 5 ? w : 0, warnColor, boost);

    this.drawDrops(slots, bodyRadius, c === 6 ? w : 0, p, r, boost, dt);

    this.c7Arcs.visible = c === 7;
    if (c === 7) {
      this.c7Arcs.scale.set(scale * (1 + 0.04 * rootBeat));
      this.c7Arcs.rotation = time * 0.32;
      this.c7Arcs.alpha = 0.85 * w;
      this.c7Arcs.tint = warnColor;
    }

    this.c8CoreRim.visible = c === 8 && slots.orderCount > 1;
    if (this.c8CoreRim.visible) {
      const corePulse = 1 + VIEW.beatAmp * rootBeat;
      this.c8CoreRim.scale.set(scale * corePulse);
      this.c8CoreRim.alpha = 0.58 * w;
      this.c8CoreRim.tint = markColor;
    }
    this.drawMinus(slots, bodyRadius, c === 8 ? w : 0, p, r, boost, dt);

    this.c9Stasis.visible = c === 9;
    if (c === 9) {
      this.c9Stasis.scale.set(scale);
      this.c9Stasis.alpha = 0.7 * w;
      this.c9Stasis.tint = mix(SOLARIZED.base0, SOLARIZED.blue, 0.42);
    }
  }

  /** Expands rest layout bounds so attached Challenge visuals stay framed. */
  padBounds(bounds: Float64Array): void {
    const c = this.id > 0 ? this.id : this.displayed;
    if (c === 7 || c === 5) {
      bounds[0] -= R * 0.5;
      bounds[1] += R * 0.5;
    }
  }

  private drawC3(slots: Slots, w: number, ready: number, boost: number, waveTime: number): void {
    let ticks = 0;
    let rings = 0;
    if (w > 0.01) {
      const tickTint = mix(this.neckColor, SOLARIZED.blue, 0.75 * ready);
      const ringTint = mix(this.headColor, SOLARIZED.blue, 0.78 * ready);
      const wave = waveTime * VIEW.waveHz * TAU;
      const rootBoost = Math.sqrt(boost);
      const { state, parent, leaf, x, y, radius, restRadius, thickness, tangentX, tangentY, depth, phase } = slots;
      for (let n = 0; n < slots.orderCount; n++) {
        const s = slots.order[n];
        const p = parent[s];
        if (state[s] !== LIVE || p < 0) continue;
        const r = Math.max(0, radius[s]);
        const grown = Math.min(1, r / (restRadius[s] > 0 ? restRadius[s] : VIEW.knotRadius));
        if (grown < 0.25) continue;
        if (!leaf[s] && rings < KNOT_RINGS) {
          const sprite = this.knotRingSprites[rings++];
          sprite.visible = true;
          sprite.position.set(x[s], y[s]);
          sprite.scale.set((Math.max(4, r) * 1.95) / RING_RADIUS);
          sprite.tint = ringTint;
          sprite.alpha = 0.75 * grown * w;
        }
        const x0 = x[p];
        const y0 = y[p];
        const x1 = x[s];
        const y1 = y[s];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 22) continue;
        const fromRoot = parent[p] < 0;
        const t0x = fromRoot ? dx / len : tangentX[p];
        const t0y = fromRoot ? dy / len : tangentY[p];
        const ax = x0 + t0x * len * 0.4;
        const ay = y0 + t0y * len * 0.4;
        const bx = x1 - tangentX[s] * len * 0.3;
        const by = y1 - tangentY[s] * len * 0.3;
        const amp = Math.min(VIEW.waveAmp, len * 0.05) * grown;
        const swing = wave - depth[s] * WAVE_LAG + phase[s];
        const stops = len > 82 ? T3 : T2;
        const tickLen = (thickness[s] * 2.5 + 3.4 * rootBoost) * grown;
        const tickThick = 1.85 * rootBoost;
        for (let k = 0; k < stops.length && ticks < NECK_TICKS; k++) {
          const t = stops[k];
          const u = 1 - t;
          const cx = u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1;
          const cy = u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1;
          let tx = 3 * u * u * (ax - x0) + 6 * u * t * (bx - ax) + 3 * t * t * (x1 - bx);
          let ty = 3 * u * u * (ay - y0) + 6 * u * t * (by - ay) + 3 * t * t * (y1 - by);
          const inv = 1 / (Math.sqrt(tx * tx + ty * ty) + 1e-6);
          tx *= inv;
          ty *= inv;
          const off = amp * Math.sin(Math.PI * t) * Math.sin(swing - t * WAVE_SPAN);
          const sprite = this.neckTickSprites[ticks++];
          sprite.visible = true;
          sprite.position.set(cx - ty * off, cy + tx * off);
          sprite.rotation = Math.atan2(ty, tx) + Math.PI / 2;
          sprite.scale.set(tickLen / BAR_LENGTH, tickThick / 12);
          sprite.tint = tickTint;
          sprite.alpha = 0.78 * grown * w;
        }
      }
    }
    for (let i = ticks; i < this.shownTicks; i++) this.neckTickSprites[i].visible = false;
    for (let i = rings; i < this.shownRings; i++) this.knotRingSprites[i].visible = false;
    this.shownTicks = ticks;
    this.shownRings = rings;
  }

  private drawHeadCaps(slots: Slots, beat: Heartbeat, moods: Moods, w: number, tint: number, boost: number): void {
    let caps = 0;
    if (w > 0.01) {
      const thick = 2.4 * Math.sqrt(boost);
      const { state, parent, leaf, kind, x, y, radius, restRadius, depth } = slots;
      for (let n = 0; n < slots.orderCount && caps < HEAD_CAPS; n++) {
        const s = slots.order[n];
        if (state[s] !== LIVE || !leaf[s] || parent[s] < 0 || kind[s] !== PLAIN) continue;
        const r = Math.max(0, radius[s]);
        if (r <= 1.5) continue;
        const fade = Math.min(1, (r - 0.3) / 1.6);
        const swell = beat.swell[depth[s]];
        const aim = moods.face[s];
        const fx = Math.sin(aim);
        const fy = -Math.cos(aim);
        const grow = restRadius[s] > 0 ? Math.min(1, r / restRadius[s]) : 1;
        const stretch = 1 + 0.1 * (1 - grow);
        const tipDist = r * swell * moods.size[s] * stretch * 1.64;
        const lift = moods.bob[s] * r;
        const sprite = this.headCapSprites[caps++];
        sprite.visible = true;
        sprite.position.set(x[s] + fx * (lift + tipDist), y[s] + fy * (lift + tipDist));
        sprite.rotation = aim;
        sprite.scale.set((r * 1.18) / BAR_LENGTH, thick / 12);
        sprite.tint = tint;
        sprite.alpha = 0.86 * fade * w;
      }
    }
    for (let i = caps; i < this.shownCaps; i++) this.headCapSprites[i].visible = false;
    this.shownCaps = caps;
  }

  private drawDrops(slots: Slots, bodyRadius: number, w: number, intensity: number, ready: number, boost: number, dt: number): void {
    if (w > 0.05) {
      this.dropSpawn -= dt;
      if (this.dropSpawn <= 0) {
        this.dropSpawn = 0.22 - 0.05 * intensity + this.rand() * 0.11;
        this.spawnDrop(slots, bodyRadius, boost);
      }
    }
    const tint = mix(this.headColor, SOLARIZED.blue, 0.65 * ready);
    for (let i = 0; i < DROPS; i++) {
      const sprite = this.dropSprites[i];
      if (this.dropLife[i] <= 0) {
        sprite.visible = false;
        continue;
      }
      this.dropAge[i] += dt;
      const t = this.dropAge[i] / this.dropLife[i];
      if (t >= 1) {
        this.dropLife[i] = 0;
        sprite.visible = false;
        continue;
      }
      this.dropY[i] += this.dropVy[i] * dt;
      const fade = Math.min(1, t / 0.16) * Math.pow(1 - t, 1.15);
      sprite.visible = w > 0.01;
      sprite.position.set(this.dropX[i], this.dropY[i]);
      sprite.scale.set((this.dropSize[i] * (1 - 0.25 * t)) / EMBLEM_SIZE);
      sprite.tint = tint;
      sprite.alpha = 0.68 * fade * w;
    }
  }

  private spawnDrop(slots: Slots, bodyRadius: number, boost: number): void {
    const i = this.dropNext;
    this.dropNext = (i + 1) % DROPS;
    const heads = this.collectLiveHeads(slots);
    if (heads > 0 && this.rand() < 0.68) {
      const s = this.liveHeads[Math.floor(this.rand() * heads)];
      this.dropX[i] = slots.x[s] + (this.rand() - 0.5) * slots.radius[s] * 0.9;
      this.dropY[i] = slots.y[s] + slots.radius[s] * 0.55;
    } else {
      this.dropX[i] = (this.rand() - 0.5) * bodyRadius * 1.3;
      this.dropY[i] = bodyRadius * 0.68;
    }
    this.dropVy[i] = (28 + this.rand() * 18) * Math.sqrt(boost);
    this.dropAge[i] = 0;
    this.dropLife[i] = 1.2 + this.rand() * 0.45;
    this.dropSize[i] = (6.8 + this.rand() * 2.8) * boost;
  }

  private drawMinus(slots: Slots, bodyRadius: number, w: number, intensity: number, ready: number, boost: number, dt: number): void {
    if (w > 0.05) {
      this.minusSpawn -= dt;
      if (this.minusSpawn <= 0) {
        this.minusSpawn = 0.3 - 0.12 * intensity + this.rand() * 0.12;
        this.spawnMinus(slots, bodyRadius, boost);
      }
    }
    const baseTint = this.dark ? mix(SOLARIZED.base1, SOLARIZED.violet, 0.32) : mix(this.eyeColor, SOLARIZED.violet, 0.28);
    const tint = mix(baseTint, SOLARIZED.blue, 0.72 * ready);
    for (let i = 0; i < MINUSES; i++) {
      const sprite = this.minusSprites[i];
      if (this.minusLife[i] <= 0) {
        sprite.visible = false;
        continue;
      }
      this.minusAge[i] += dt;
      const t = this.minusAge[i] / this.minusLife[i];
      if (t >= 1) {
        this.minusLife[i] = 0;
        sprite.visible = false;
        continue;
      }
      this.minusY[i] += this.minusVy[i] * dt;
      const fade = Math.min(1, t / 0.2) * Math.pow(1 - t, 1.1);
      sprite.visible = w > 0.01;
      sprite.position.set(this.minusX[i], this.minusY[i]);
      sprite.scale.set(this.minusSize[i] / EMBLEM_SIZE);
      sprite.tint = tint;
      sprite.alpha = (0.56 + 0.24 * intensity) * fade * w;
    }
  }

  private spawnMinus(slots: Slots, bodyRadius: number, boost: number): void {
    const i = this.minusNext;
    this.minusNext = (i + 1) % MINUSES;
    const heads = this.collectLiveHeads(slots);
    if (heads > 0 && this.rand() < 0.72) {
      const s = this.liveHeads[Math.floor(this.rand() * heads)];
      this.minusX[i] = slots.x[s] + (this.rand() - 0.5) * 44;
      this.minusY[i] = slots.y[s] + (this.rand() - 0.5) * 28;
    } else {
      const a = this.rand() * TAU;
      const rad = bodyRadius * (1.2 + this.rand() * 0.9);
      this.minusX[i] = Math.cos(a) * rad;
      this.minusY[i] = Math.sin(a) * rad * 0.7 - bodyRadius * 0.2;
    }
    this.minusVy[i] = (18 + this.rand() * 14) * Math.sqrt(boost);
    this.minusAge[i] = 0;
    this.minusLife[i] = 1.65 + this.rand() * 0.65;
    this.minusSize[i] = (9.5 + this.rand() * 3.5) * boost;
  }

  private collectLiveHeads(slots: Slots): number {
    let count = 0;
    const { state, leaf, parent } = slots;
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      if (state[s] === LIVE && leaf[s] && parent[s] >= 0) this.liveHeads[count++] = s;
    }
    return count;
  }

  private buildCollar(): void {
    const g = this.c1Collar;
    const rad = R * 1.32;
    g.circle(0, 0, rad).stroke({ width: 2.8, color: 0xffffff });
    g.moveTo(-rad - 6, 0).lineTo(-rad + 4.5, 0).moveTo(rad - 4.5, 0).lineTo(rad + 6, 0).stroke({ width: 3.4, color: 0xffffff, cap: "round" });
  }

  private buildC3Ticks(): void {
    const g = this.c3Ticks;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i * TAU) / 5;
      g.moveTo(Math.cos(a) * (R * 1.18), Math.sin(a) * (R * 1.18)).lineTo(Math.cos(a) * (R * 1.5), Math.sin(a) * (R * 1.5));
    }
    g.stroke({ width: 3.2, color: 0xffffff, cap: "round" });
  }

  private buildAnchor(): void {
    const g = this.c4Anchor;
    const rad = R * 1.22;
    g.arc(0, 0, rad, Math.PI * 0.14, Math.PI * 0.86).stroke({ width: 4.6, color: 0xffffff, cap: "round" });
    g.moveTo(0, rad).lineTo(0, R * 1.72).stroke({ width: 4.2, color: 0xffffff, cap: "round" });
    g.moveTo(-R * 1.08, R * 1.44).quadraticCurveTo(0, R * 1.92, R * 1.08, R * 1.44).stroke({ width: 4.2, color: 0xffffff, cap: "round" });
    g.circle(-rad * Math.cos(Math.PI * 0.14), rad * Math.sin(Math.PI * 0.14), 3.6).fill(0xffffff);
    g.circle(rad * Math.cos(Math.PI * 0.14), rad * Math.sin(Math.PI * 0.14), 3.6).fill(0xffffff);
  }

  private buildC5Arcs(): void {
    const g = this.c5Arcs;
    const span = 1.08;
    const top = -Math.PI / 2;
    g.arc(0, 0, R * 1.3, top - span, top + span).stroke({ width: 3.2, color: 0xffffff, cap: "round" });
    g.arc(0, 0, R * 1.58, top - span * 0.88, top + span * 0.88).stroke({ width: 2.5, color: 0xffffff, cap: "round" });
  }

  private buildC7Arcs(): void {
    const g = this.c7Arcs;
    const rad = R * 1.44;
    const seg = (34 * Math.PI) / 180;
    for (let i = 0; i < 6; i++) {
      const mid = (i * TAU) / 6;
      g.moveTo(Math.cos(mid - seg / 2) * rad, Math.sin(mid - seg / 2) * rad);
      g.arc(0, 0, rad, mid - seg / 2, mid + seg / 2);
    }
    g.stroke({ width: 3.4, color: 0xffffff, cap: "round" });
  }

  private buildCoreRim(): void {
    this.c8CoreRim.circle(0, 0, R * 0.44).stroke({ width: 2.2, color: 0xffffff });
  }

  private buildStasis(): void {
    const g = this.c9Stasis;
    const rad = R * 1.42;
    g.circle(0, 0, rad).stroke({ width: 2.4, color: 0xffffff });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.moveTo(Math.cos(a) * (rad - 3.5), Math.sin(a) * (rad - 3.5)).lineTo(Math.cos(a) * (rad + 5.5), Math.sin(a) * (rad + 5.5));
    }
    g.stroke({ width: 2.6, color: 0xffffff, cap: "round" });
  }

  private hideAll(): void {
    this.c1Collar.visible = this.c3Ticks.visible = this.c4Anchor.visible = this.c5Arcs.visible = this.c7Arcs.visible = this.c8CoreRim.visible = this.c9Stasis.visible = false;
  }

  private clearParticles(): void {
    this.dropLife.fill(0);
    this.minusLife.fill(0);
    this.pulseAge.fill(-1);
    for (const s of this.dropSprites) s.visible = false;
    for (const s of this.minusSprites) s.visible = false;
    for (const s of this.pulseRings) s.visible = false;
    for (let i = 0; i < this.shownTicks; i++) this.neckTickSprites[i].visible = false;
    for (let i = 0; i < this.shownRings; i++) this.knotRingSprites[i].visible = false;
    for (let i = 0; i < this.shownCaps; i++) this.headCapSprites[i].visible = false;
    this.shownTicks = 0;
    this.shownRings = 0;
    this.shownCaps = 0;
  }

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
}
