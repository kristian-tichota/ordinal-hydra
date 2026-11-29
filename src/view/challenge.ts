import { Container, Graphics, type Sprite } from "pixi.js";
import { ROLE, SOLARIZED, VIEW } from "../config";
import type { State } from "../game/state";
import { Drift } from "./drift";
import { TAU, clamp01, mix } from "./num";
import type { Palette } from "./palette";
import { LIVE, SLOTS, type Slots } from "./slots";
import { Spring } from "./spring";
import { EMBLEM_SIZE, GLOW_SIZE, RING_RADIUS, type Textures, centered } from "./textures";

const R = VIEW.bodyRadius;
const FADE_W = 8;
const READY_W = 7;
const INTENSITY_W = 4;
const PULSE_RINGS = 3;
const C1_PERIOD = 1.15;
const C1_SPAN = 1.15;
const DROPS = 14;
const MINUSES = 12;

/** Returns how strongly the active Challenge shows: decrementy in 8, lost dynamic in 6. */
export function challengeIntensity(s: State): number {
  const c = s.challenge;
  return c === 8 ? Math.min(1, Math.log1p(Math.max(0, s.decrementy)) / Math.log1p(25)) : c === 6 ? 1 - Math.min(1, s.dynamic) : 0;
}

export interface MotionMod {
  fanScale: number;
  lenScale: number;
  droopBias: number;
  swayScale: number;
}

/** Smoothly blended visual modifiers and minimal attached marks for regular Challenges 1 through 9. */
export class ChallengeFx {
  readonly under = new Container();
  readonly over = new Container();

  wash = 0;
  darken = 0;
  cool = 0;
  dimHeart = 0;
  darkCore = 0;
  hollow = 0;
  hideHeart = 0;
  showCoreBare = 0;
  beatRate = 1;
  beatAmpScale = 1;
  singleBeat = 0;
  neckWidthScale = 1;
  waveAmpScale = 1;
  waveRateScale = 1;
  sag = 0;
  headScale = 1;
  headWidthScale = 1;
  timeScale = 1;
  bodyScale = 1;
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
  private bodyColor: number = ROLE.hydra;
  private headColor: number = ROLE.hydra;
  private eyeColor: number = SOLARIZED.base03;
  private heartColor: number = ROLE.hydra;
  private bgColor: number = SOLARIZED.base3;

  private readonly readyGlow: Sprite;
  private readonly readyRing: Sprite;
  private readonly pulseRings: Sprite[] = [];
  private readonly c1Collar = new Graphics();
  private readonly c3Plus: Sprite;
  private readonly c4Anchor = new Graphics();
  private readonly c5Pips = new Graphics();
  private readonly c7Hex = new Graphics();
  private readonly c8CoreRim = new Graphics();

  private readonly drops: Drift;
  private readonly minus: Drift;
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
    this.buildAnchor();
    this.buildPips();
    this.buildHex();
    this.buildCoreRim();
    this.under.addChild(this.c1Collar, this.c4Anchor, this.c7Hex);

    this.c3Plus = centered(tex.plus, this.over);
    this.c3Plus.visible = false;
    this.over.addChild(this.c5Pips, this.c8CoreRim);

    this.drops = new Drift(DROPS, tex.drop, this.over);
    this.minus = new Drift(MINUSES, tex.minus, this.over);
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
    return clamp01(this.ready.value);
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
    this.intensityGoal = id > 0 ? clamp01(intensity) : 0;
    return crossedReady;
  }

  setTheme(dark: boolean, palette: Palette): void {
    this.dark = dark;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base01;
    this.accent = ink;
    this.bodyColor = palette.body;
    this.headColor = palette.head[0];
    this.eyeColor = palette.eye;
    this.bgColor = palette.bg;
    this.heartColor = palette.heart;
  }

  /** Advances transitions and updates scalar visual modifiers for the current frame. */
  step(dt: number): void {
    const goal = this.id > 0 ? 1 : 0;
    const w = clamp01(this.presence.step(goal, FADE_W, dt));
    if (goal === 0 && w < 0.005) {
      this.presence.set(0);
      this.shown = 0;
      this.clearParticles();
    }
    const r = clamp01(this.ready.step(this.readyGoal, READY_W, dt));
    const p = clamp01(this.intensity.step(this.intensityGoal, INTENSITY_W, dt));
    const c = w > 0.005 ? this.shown : 0;
    this.resetMods();
    this.applyRule(c, w, r, p);
    this.stepPulses(c, dt);
  }

  /** Sets every visual modifier to its neutral value. */
  private resetMods(): void {
    this.wash = 0;
    this.darken = 0;
    this.cool = 0;
    this.dimHeart = 0;
    this.darkCore = 0;
    this.hollow = 0;
    this.hideHeart = 0;
    this.showCoreBare = 0;
    this.beatRate = 1;
    this.beatAmpScale = 1;
    this.singleBeat = 0;
    this.neckWidthScale = 1;
    this.waveAmpScale = 1;
    this.waveRateScale = 1;
    this.sag = 0;
    this.headScale = 1;
    this.headWidthScale = 1;
    this.timeScale = 1;
    this.bodyScale = 1;
    this.extraStrain = 0;
    this.wearyBias = 0;
    this.motion.fanScale = 1;
    this.motion.lenScale = 1;
    this.motion.droopBias = 0;
    this.motion.swayScale = 1;
  }

  /** Sets the visual modifiers of Challenge c at presence w, readiness r, and intensity p. */
  private applyRule(c: number, w: number, r: number, p: number): void {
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
        this.hideHeart = w;
        this.bodyScale = 1 + 0.22 * w;
        this.motion.fanScale = 1 + 0.2 * w;
        this.motion.lenScale = 1 + 0.06 * w;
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
        this.hideHeart = w;
        this.headScale = 1 - 0.12 * w;
        this.motion.lenScale = 1 - 0.18 * w;
        this.motion.swayScale = 1 - 0.35 * w;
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
        this.showCoreBare = w;
        this.motion.lenScale = 1 - 0.06 * w;
        this.waveAmpScale = 1 - 0.6 * w;
        this.waveRateScale = 1 + 0.3 * w;
        this.motion.swayScale = 1 - 0.6 * w;
        this.beatRate = 1 + 0.4 * w;
        this.extraStrain = 0.25 * w * (1 - 0.85 * r);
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
        this.cool = 0.7 * w;
        this.wash = 0.3 * w;
        this.timeScale = 1 - 0.96 * w;
        this.beatAmpScale = 1 - 0.75 * w;
        this.motion.swayScale = 1 - 0.92 * w;
        this.wearyBias = 0.6 * w * (1 - 0.8 * r);
        break;
    }
  }

  /** Starts and ages the pulse rings of Challenge 1. */
  private stepPulses(c: number, dt: number): void {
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
  }

  /** Positions and tints all attached Challenge visuals for the current frame. */
  draw(slots: Slots, bodyRadius: number, beat: number, camScale: number, dt: number, time: number): void {
    const w = clamp01(this.presence.value);
    const r = clamp01(this.ready.value);
    const p = clamp01(this.intensity.value);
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

    this.c1Collar.visible = c === 1;
    if (c === 1) {
      this.c1Collar.scale.set(scale * (1 + 0.05 * beat));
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

    this.c3Plus.visible = c === 3;
    if (c === 3) {
      this.c3Plus.scale.set((bodyRadius * (0.74 + 0.1 * beat)) / EMBLEM_SIZE);
      this.c3Plus.alpha = 0.92 * w;
      this.c3Plus.tint = mix(this.bgColor, SOLARIZED.blue, 0.45 * r);
    }

    this.c4Anchor.visible = c === 4;
    if (c === 4) {
      this.c4Anchor.scale.set(scale);
      this.c4Anchor.alpha = 0.86 * w;
      this.c4Anchor.tint = mix(mix(this.bodyColor, this.accent, 0.5), SOLARIZED.blue, 0.8 * r);
    }

    this.c5Pips.visible = c === 5;
    if (c === 5) {
      this.c5Pips.scale.set(scale * (1 + 0.1 * beat));
      this.c5Pips.alpha = w;
      this.c5Pips.tint = mix(this.heartColor, SOLARIZED.blue, 0.6 * r);
    }

    this.drawDrops(slots, bodyRadius, c === 6 ? w : 0, p, r, boost, dt);

    this.c7Hex.visible = c === 7;
    if (c === 7) {
      this.c7Hex.scale.set(scale * (1 + VIEW.beatAmp * beat));
      this.c7Hex.alpha = w;
      this.c7Hex.tint = mix(this.bodyColor, SOLARIZED.blue, 0.6 * r);
    }

    this.c8CoreRim.visible = c === 8 && slots.orderCount > 1;
    if (this.c8CoreRim.visible) {
      const corePulse = 1 + VIEW.beatAmp * beat;
      this.c8CoreRim.scale.set(scale * corePulse);
      this.c8CoreRim.alpha = 0.58 * w;
      this.c8CoreRim.tint = markColor;
    }
    this.drawMinus(slots, bodyRadius, c === 8 ? w : 0, p, r, boost, dt);
  }

  /** Expands rest layout bounds so attached Challenge visuals stay framed. */
  padBounds(bounds: Float64Array): void {
    const c = this.id > 0 ? this.id : this.displayed;
    if (c === 3) {
      bounds[0] -= R * 1.1;
      bounds[1] += R * 1.1;
    }
  }

  private drawDrops(slots: Slots, bodyRadius: number, w: number, intensity: number, ready: number, boost: number, dt: number): void {
    if (w > 0.05) {
      this.drops.wait -= dt;
      if (this.drops.wait <= 0) {
        this.drops.wait = 0.22 - 0.05 * intensity + this.rand() * 0.11;
        this.spawnDrop(slots, bodyRadius, boost);
      }
    }
    this.drops.draw(dt, w, mix(this.headColor, SOLARIZED.blue, 0.65 * ready), 0.16, 1.15, 0.25, 0.68);
  }

  private spawnDrop(slots: Slots, bodyRadius: number, boost: number): void {
    const d = this.drops;
    const i = d.slot();
    const heads = this.collectLiveHeads(slots);
    if (heads > 0 && this.rand() < 0.68) {
      const s = this.liveHeads[Math.floor(this.rand() * heads)];
      d.x[i] = slots.x[s] + (this.rand() - 0.5) * slots.radius[s] * 0.9;
      d.y[i] = slots.y[s] + slots.radius[s] * 0.55;
    } else {
      d.x[i] = (this.rand() - 0.5) * bodyRadius * 1.3;
      d.y[i] = bodyRadius * 0.68;
    }
    d.vy[i] = (28 + this.rand() * 18) * Math.sqrt(boost);
    d.age[i] = 0;
    d.life[i] = 1.2 + this.rand() * 0.45;
    d.size[i] = (6.8 + this.rand() * 2.8) * boost;
  }

  private drawMinus(slots: Slots, bodyRadius: number, w: number, intensity: number, ready: number, boost: number, dt: number): void {
    if (w > 0.05) {
      this.minus.wait -= dt;
      if (this.minus.wait <= 0) {
        this.minus.wait = 0.3 - 0.12 * intensity + this.rand() * 0.12;
        this.spawnMinus(slots, bodyRadius, boost);
      }
    }
    const baseTint = this.dark ? mix(SOLARIZED.base1, SOLARIZED.violet, 0.32) : mix(this.eyeColor, SOLARIZED.violet, 0.28);
    this.minus.draw(dt, w, mix(baseTint, SOLARIZED.blue, 0.72 * ready), 0.2, 1.1, 0, 0.56 + 0.24 * intensity);
  }

  private spawnMinus(slots: Slots, bodyRadius: number, boost: number): void {
    const m = this.minus;
    const i = m.slot();
    const heads = this.collectLiveHeads(slots);
    if (heads > 0 && this.rand() < 0.72) {
      const s = this.liveHeads[Math.floor(this.rand() * heads)];
      m.x[i] = slots.x[s] + (this.rand() - 0.5) * 44;
      m.y[i] = slots.y[s] + (this.rand() - 0.5) * 28;
    } else {
      const a = this.rand() * TAU;
      const rad = bodyRadius * (1.2 + this.rand() * 0.9);
      m.x[i] = Math.cos(a) * rad;
      m.y[i] = Math.sin(a) * rad * 0.7 - bodyRadius * 0.2;
    }
    m.vy[i] = (18 + this.rand() * 14) * Math.sqrt(boost);
    m.age[i] = 0;
    m.life[i] = 1.65 + this.rand() * 0.65;
    m.size[i] = (9.5 + this.rand() * 3.5) * boost;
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

  private buildAnchor(): void {
    const g = this.c4Anchor;
    const rad = R * 1.22;
    g.arc(0, 0, rad, Math.PI * 0.14, Math.PI * 0.86).stroke({ width: 4.6, color: 0xffffff, cap: "round" });
    g.moveTo(0, rad).lineTo(0, R * 1.72).stroke({ width: 4.2, color: 0xffffff, cap: "round" });
    g.moveTo(-R * 1.08, R * 1.44).quadraticCurveTo(0, R * 1.92, R * 1.08, R * 1.44).stroke({ width: 4.2, color: 0xffffff, cap: "round" });
    g.circle(-rad * Math.cos(Math.PI * 0.14), rad * Math.sin(Math.PI * 0.14), 3.6).fill(0xffffff);
    g.circle(rad * Math.cos(Math.PI * 0.14), rad * Math.sin(Math.PI * 0.14), 3.6).fill(0xffffff);
  }

  private buildPips(): void {
    this.c5Pips.circle(-R * 0.17, 0, R * 0.15).circle(R * 0.17, 0, R * 0.15).fill(0xffffff);
  }

  private buildHex(): void {
    const points: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 6;
      points.push(Math.cos(a) * R * 1.16, Math.sin(a) * R * 1.16);
    }
    this.c7Hex.poly(points, true).fill(0xffffff);
  }

  private buildCoreRim(): void {
    this.c8CoreRim.circle(0, 0, R * 0.44).stroke({ width: 2.2, color: 0xffffff });
  }

  private hideAll(): void {
    this.c1Collar.visible = this.c4Anchor.visible = this.c5Pips.visible = this.c7Hex.visible = this.c8CoreRim.visible = false;
  }

  private clearParticles(): void {
    this.drops.clear();
    this.minus.clear();
    this.pulseAge.fill(-1);
    for (const s of this.pulseRings) s.visible = false;
  }

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
}
