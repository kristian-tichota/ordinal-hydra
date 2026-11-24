import { Container } from "pixi.js";
import { ROLE, VIEW } from "../config";
import { Badges } from "./badges";
import { Body, Heartbeat } from "./body";
import { Camera } from "./camera";
import { ChallengeFx } from "./challenge";
import { Charms } from "./charms";
import { Heads } from "./heads";
import { HAPPY, type Interest, Moods, WINCE } from "./mood";
import { Motion } from "./motion";
import { Necks } from "./necks";
import { Palette, toneOf } from "./palette";
import { DYING, FREE, LIVE, SLOTS, Slots, UNPAINTED } from "./slots";
import { Spring } from "./spring";
import type { Textures } from "./textures";
import type { TreeBuf } from "./tree";

const POPS = 96;
const MAX_STEP = 0.05;
const WASH_W = 7;
const FOE_CALM = 0.3;
const TAU = Math.PI * 2;

/** The hydra on stage: pooled nodes on springs, necks, heads and badges. */
export class HydraView {
  readonly world = new Container();
  popCount = 0;
  readonly popX = new Float32Array(POPS);
  readonly popY = new Float32Array(POPS);
  readonly popTint = new Uint32Array(POPS);
  readonly popSlot = new Int16Array(POPS);
  rim = 0;
  /** World bounds of the rest layout: left, right, and top edges. */
  left = 0;
  right = 0;
  top = 0;

  private readonly scene = new Container();
  private readonly slots = new Slots();
  private readonly motion = new Motion();
  private readonly moods = new Moods();
  private readonly beat = new Heartbeat();
  private readonly palette: Palette;
  private readonly camera = new Camera();
  private readonly necks = new Necks();
  private dark = false;
  private readonly wash = new Spring();
  private washGoal = 0;
  private readonly body: Body;
  private readonly challenge: ChallengeFx;
  private readonly charms: Charms;
  private readonly heads: Heads;
  private readonly badges: Badges;
  private waveTime = 0;
  private beatTime = 0;
  private lastWash = -1;
  private lastDarken = -1;
  private lastCool = -1;
  private lastDim = -1;
  private lastCore = -1;
  private lastRed = -1;
  private lastReady = -1;
  private readonly padScratch = new Float64Array(3);

  /** A foe hydra takes the opponent colour, sways less, and glares at the pointer. */
  constructor(tex: Textures, foe = false, hue?: number) {
    this.palette = new Palette(hue ?? (foe ? ROLE.foe : ROLE.hydra));
    this.moods.menace = foe;
    if (foe) this.motion.calm = FOE_CALM;
    this.body = new Body(tex);
    this.challenge = new ChallengeFx(tex);
    this.charms = new Charms(tex);
    this.heads = new Heads(tex);
    this.badges = new Badges(tex);
    this.scene.addChild(
      this.body.shadow,
      this.challenge.under,
      this.necks.mesh,
      this.body.disc,
      this.body.hollow,
      this.body.heart,
      this.body.scars,
      this.charms.layer,
      this.heads.layer,
      this.challenge.over,
    );
    this.world.addChild(this.scene, this.badges.layer);
    this.setTheme(false);
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.repaint();
  }

  /** Fades the hydra pale, or back to its colors. */
  setPale(pale: boolean): void {
    this.washGoal = pale ? 1 : 0;
  }

  /** Sets the active regular Challenge visual state, goal readiness, and live intensity. */
  setChallenge(id: number, ready = false, intensity = 0): void {
    const prev = this.challenge.active;
    if (this.challenge.set(id, ready, intensity)) this.feel(HAPPY, 0.85, NaN, NaN, 1.4);
    if (id !== prev) this.fit();
  }

  /** Returns the polar angle of the root neck that holds a tree node. */
  rootAngle(index: number): number {
    const { slotOf, parent, restX, restY } = this.slots;
    let s = slotOf[index];
    if (s < 0) return 0;
    while (parent[s] >= 0 && parent[parent[s]] >= 0) s = parent[s];
    return Math.atan2(restX[s], -restY[s]);
  }

  /** Leaves an ember on the body at a polar angle. */
  sear(angle: number): void {
    this.body.sear(angle);
  }

  /** Removes the embers. */
  heal(): void {
    this.body.heal();
  }

  private repaint(): void {
    const palette = this.palette;
    const ch = this.challenge;
    const w = Math.max(Math.max(0, Math.min(1, this.wash.value)), ch.wash);
    this.lastWash = w;
    this.lastDarken = ch.darken;
    this.lastCool = ch.cool;
    this.lastDim = ch.dimHeart;
    this.lastCore = ch.darkCore;
    this.lastRed = ch.redAccent;
    this.lastReady = ch.readyAccent;
    palette.set(this.dark, w, ch.darken, ch.cool, ch.dimHeart, ch.darkCore, ch.redAccent, ch.readyAccent);
    this.necks.setColors(palette.neck);
    this.heads.setTheme(palette);
    this.body.setTheme(palette);
    this.challenge.setTheme(this.dark, palette);
    this.charms.setTheme(palette.bg);
    this.badges.setTheme(palette.bg);
    const { state, look } = this.slots;
    for (let s = 0; s < SLOTS; s++) {
      look[s] = UNPAINTED;
      if (state[s] !== FREE) this.paint(s);
    }
    this.necks.commitTones();
  }

  /** Matches the new tree against live nodes by key; unmatched nodes retract, or fuse into new nodes when asked. */
  apply(buf: TreeBuf, fuse = false): void {
    const slots = this.slots;
    slots.match(buf, fuse);
    for (let i = 0; i < buf.count; i++) if (slots.slotOf[i] >= 0) this.paint(slots.slotOf[i]);
    this.moods.dress(slots);
    this.necks.commitTones();
    this.body.setBare(buf.count <= 1);
    this.badges.assign(slots, this.palette.neck);
    this.fit();
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.camera.setViewport(x, y, w, h);
  }

  /** Fixes the body at a screen point and the world at a scale. */
  pin(x: number, y: number, scale: number): void {
    this.camera.pin(x, y, scale);
  }

  /** Writes the live head slots into out and returns their number. */
  headSlots(out: Int16Array): number {
    const { state, leaf, parent } = this.slots;
    let n = 0;
    for (let s = 0; s < SLOTS && n < out.length; s++) if (state[s] === LIVE && leaf[s] && parent[s] >= 0) out[n++] = s;
    return n;
  }

  slotParent(slot: number): number {
    return this.slots.parent[slot];
  }

  /** Returns the screen radius of a slot. */
  slotRadius(slot: number): number {
    return Math.max(0, this.slots.radius[slot]) * this.camera.scale;
  }

  /** Returns the absolute rest angle of the neck that ends at a slot. */
  slotRestAngle(slot: number): number {
    const { parent, restSeg, turn } = this.slots;
    const p = parent[slot];
    if (p < 0) return 0;
    const bend = restSeg[slot] - (parent[p] < 0 ? 0 : restSeg[p]);
    return turn[p] + bend - TAU * Math.round(bend / TAU);
  }

  /** Returns the screen rest length of the neck that ends at a slot. */
  slotLength(slot: number): number {
    return this.slots.restLen[slot] * this.camera.scale;
  }

  /** Draws a head toward a screen point by pull and turns its gaze to another by look; positive joy cheers it, negative saddens it. */
  lure(slot: number, x: number, y: number, pull: number, gazeX: number, gazeY: number, look: number, joy: number, brisk = 0): void {
    const c = this.camera;
    this.moods.lure(slot, (x - c.x) / c.scale, (y - c.y) / c.scale, pull, (gazeX - c.x) / c.scale, (gazeY - c.y) / c.scale, look, joy, brisk);
  }

  /** Returns the screen x of a tree node, or of the body without one. */
  screenX(index: number): number {
    const s = this.slots.slotOf[index];
    return s < 0 ? this.camera.x : this.camera.x + this.slots.x[s] * this.camera.scale;
  }

  /** Returns the screen y of a tree node, or of the body without one. */
  screenY(index: number): number {
    const s = this.slots.slotOf[index];
    return s < 0 ? this.camera.y : this.camera.y + this.slots.y[s] * this.camera.scale;
  }

  get scale(): number {
    return this.camera.scale;
  }

  /** Returns the polar angle of a tree node's rest position about the body. */
  restAngle(index: number): number {
    const s = this.slots.slotOf[index];
    return s < 0 ? 0 : Math.atan2(this.slots.restX[s], -this.slots.restY[s]);
  }

  /** Returns the live angle of the neck that ends at a tree node. */
  neckAngle(index: number): number {
    const s = this.slots.slotOf[index];
    if (s < 0) return 0;
    const p = this.slots.parent[s];
    if (p < 0) return this.slots.restSeg[s];
    const dx = this.slots.x[s] - this.slots.x[p];
    const dy = this.slots.y[s] - this.slots.y[p];
    return dx * dx + dy * dy > 1 ? Math.atan2(dx, -dy) : this.slots.restSeg[s];
  }

  /** Returns the pooled slot index of tree node index. */
  slotOf(index: number): number {
    return index >= 0 ? this.slots.slotOf[index] : -1;
  }

  slotKey(slot: number): number {
    return slot >= 0 ? this.slots.key[slot] : 0;
  }

  slotAlive(slot: number, key: number): boolean {
    return slot >= 0 && this.slots.state[slot] !== FREE && this.slots.key[slot] === key;
  }

  slotScreenX(slot: number): number {
    return this.camera.x + this.slots.x[slot] * this.camera.scale;
  }

  slotScreenY(slot: number): number {
    return this.camera.y + this.slots.y[slot] * this.camera.scale;
  }

  slotFade(slot: number): number {
    if (this.slots.state[slot] !== DYING) return 1;
    return Math.min(1, Math.max(0, this.slots.radius[slot]) / Math.max(1e-3, this.slots.deathRadius[slot]));
  }

  worldX(sx: number): number {
    return (sx - this.camera.x) / this.camera.scale;
  }

  worldY(sy: number): number {
    return (sy - this.camera.y) / this.camera.scale;
  }

  toScreenX(wx: number): number {
    return this.camera.x + wx * this.camera.scale;
  }

  toScreenY(wy: number): number {
    return this.camera.y + wy * this.camera.scale;
  }

  /** Returns the screen x of a point at polar angle and world radius about the body. */
  polarX(angle: number, r: number): number {
    return this.camera.x + Math.sin(angle) * r * this.camera.scale;
  }

  polarY(angle: number, r: number): number {
    return this.camera.y - Math.cos(angle) * r * this.camera.scale;
  }

  /** Returns target-frame screen x at polar angle and radius. */
  goalPolarX(angle: number, r: number): number {
    return this.camera.goalX + Math.sin(angle) * r * this.camera.targetScale;
  }

  goalPolarY(angle: number, r: number): number {
    return this.camera.goalY - Math.cos(angle) * r * this.camera.targetScale;
  }

  /** Transitions a single collected head slot to dying during a sweep finish. */
  popOne(slot: number): void {
    this.slots.kill(slot);
  }

  /** Sets the worn charms as a bit mask over CHARMS. */
  setCharms(mask: number): void {
    this.charms.set(mask);
  }

  /** Swells charm i for a moment. */
  flashCharm(i: number): void {
    this.charms.flash(i);
  }

  /** Returns the screen x of charm i. */
  charmX(i: number): number {
    return this.camera.x + this.charms.x(i) * this.camera.scale;
  }

  charmY(i: number): number {
    return this.camera.y + this.charms.y(i) * this.camera.scale;
  }

  /** Sends a felt event from a screen point to every head, nearest first; NaN x reaches all at once. */
  feel(feel: number, amp: number, x: number, y: number, life: number): void {
    const c = this.camera;
    this.moods.impulse(feel, amp, (x - c.x) / c.scale, (y - c.y) / c.scale, life);
  }

  /** Turns curious heads toward an interface element at a screen point. */
  attend(x: number, y: number, interest: Interest): void {
    this.moods.attend(x, y, interest);
  }

  unattend(): void {
    this.moods.unattend();
  }

  /** Marks the opponent at a screen point and the tree node it cuts next; renewed every frame. */
  threaten(x: number, y: number, index: number): void {
    this.moods.threaten(x, y, index > 0 ? this.slots.slotOf[index] : -1);
  }

  /** Makes the heads near a cut tree node flinch and look at it. */
  hit(index: number): void {
    const s = this.slots.slotOf[index];
    if (s >= 0) this.moods.impulse(WINCE, 1, this.slots.x[s], this.slots.y[s], 0.35, 140);
  }

  /** Pokes the head under a screen point. */
  poke(x: number, y: number): void {
    const c = this.camera;
    this.moods.prod(this.slots, (x - c.x) / c.scale, (y - c.y) / c.scale);
  }

  wake(): void {
    this.moods.wake();
  }

  setStrain(on: boolean): void {
    this.moods.setStrain(on);
  }

  /** Records screen positions of up to 96 live heads for pop effects, by ascending x. */
  collectHeads(): void {
    const { state, leaf } = this.slots;
    let heads = 0;
    for (let s = 0; s < SLOTS; s++) if (state[s] === LIVE && leaf[s]) heads++;
    const stride = Math.max(1, Math.ceil(heads / POPS));
    this.popCount = 0;
    let seen = 0;
    for (let s = 0; s < SLOTS; s++) if (state[s] === LIVE && leaf[s] && seen++ % stride === 0) this.record(s);
  }

  /** Inserts the head of slot s into the recorded heads, kept sorted by x. */
  private record(s: number): void {
    if (this.popCount >= POPS) return;
    const { popX, popY, popTint, popSlot } = this;
    const sx = this.camera.x + this.slots.x[s] * this.camera.scale;
    let i = this.popCount++;
    for (; i > 0 && popX[i - 1] > sx; i--) {
      popX[i] = popX[i - 1];
      popY[i] = popY[i - 1];
      popTint[i] = popTint[i - 1];
      popSlot[i] = popSlot[i - 1];
    }
    popX[i] = sx;
    popY[i] = this.camera.y + this.slots.y[s] * this.camera.scale;
    popTint[i] = this.palette.head[this.slots.look[s] & 15];
    popSlot[i] = s;
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    const slots = this.slots;
    const camera = this.camera;
    const ch = this.challenge;
    const step = Math.min(dt, MAX_STEP);
    camera.step(step, this.scene);
    this.body.fade(step);
    ch.step(step, time);
    this.fadeWash(step);
    this.waveTime += step * ch.waveRateScale * ch.timeScale;
    this.beatTime += step * ch.beatRate * ch.timeScale;
    this.moods.setChallengeMood(ch.extraStrain, ch.wearyBias, ch.readyWeight, ch.timeScale);
    this.moods.stepPose(slots, step, time, camera.x, camera.y, camera.scale, pointerX, pointerY);
    this.motion.step(slots, step, this.waveTime, this.moods.lean, this.moods.reach, this.moods.brisk, ch.motion);
    this.drop();
    this.beat.update(this.beatTime, slots.maxDepth, ch.singleBeat, ch.beatAmpScale);
    this.necks.draw(slots, this.waveTime, camera.scale, ch.neckWidthScale, ch.waveAmpScale, ch.sag);
    this.moods.stepFace(slots, step);
    this.heads.draw(slots, this.beat, this.moods, ch.hollow, ch.headScale, ch.headWidthScale);
    const root = this.motion.root;
    const bodyRadius = root >= 0 ? Math.max(0, slots.radius[root]) : VIEW.bodyRadius;
    if (root >= 0) this.body.draw(bodyRadius, this.beat.pulse[0], ch.hollow, ch.beatAmpScale, ch.plusCore, ch.showCoreBare);
    ch.draw(slots, bodyRadius, this.beat.pulse[0], camera.scale, step, time);
    this.charms.draw(slots, bodyRadius, camera.scale, step, time);
    this.necks.upload(slots.extent);
    this.badges.place(slots, camera);
  }

  /** Eases palette wash and Challenge color grading smoothly every frame. */
  private fadeWash(dt: number): void {
    const cur = this.wash.value;
    if (Math.abs(cur - this.washGoal) < 1e-3) {
      if (cur !== this.washGoal) this.wash.set(this.washGoal);
    } else {
      this.wash.step(this.washGoal, WASH_W, dt);
    }
    const ch = this.challenge;
    const w = Math.max(Math.max(0, Math.min(1, this.wash.value)), ch.wash);
    if (
      Math.abs(w - this.lastWash) > 1e-3 ||
      Math.abs(ch.darken - this.lastDarken) > 1e-3 ||
      Math.abs(ch.cool - this.lastCool) > 1e-3 ||
      Math.abs(ch.dimHeart - this.lastDim) > 1e-3 ||
      Math.abs(ch.darkCore - this.lastCore) > 1e-3 ||
      Math.abs(ch.redAccent - this.lastRed) > 1e-3 ||
      (ch.redAccent > 0 && Math.abs(ch.readyAccent - this.lastReady) > 1e-3)
    ) {
      this.repaint();
    }
  }

  /** Clears the necks and sprites of slots released this frame. */
  private drop(): void {
    const slots = this.slots;
    for (let i = 0; i < slots.droppedCount; i++) {
      const s = slots.dropped[i];
      this.necks.clear(s);
      this.heads.hide(s);
    }
    slots.droppedCount = 0;
  }

  /** Dresses slot s for its tone and shape unless it already is. */
  private paint(s: number): void {
    const slots = this.slots;
    const tone = toneOf(slots.kind[s], slots.depth[s]);
    const look = tone | (slots.leaf[s] << 4);
    if (slots.look[s] === look) return;
    slots.look[s] = look;
    this.heads.paint(s, tone, slots.leaf[s] === 1, this.palette);
    this.necks.setTone(s, tone);
  }

  /** Frames the rest bounds of all live nodes, padded for their size and sway. */
  private fit(): void {
    const { state, parent, leaf, restX, restY, restRadius } = this.slots;
    let minX = -VIEW.bodyRadius * 2;
    let maxX = VIEW.bodyRadius * 2;
    let minY = -VIEW.bodyRadius;
    let rim: number = VIEW.bodyRadius;
    for (let s = 0; s < SLOTS; s++) {
      if (state[s] !== LIVE || parent[s] < 0) continue;
      const r = restRadius[s] * (leaf[s] ? 1.6 : 1.2) + VIEW.wander * 2;
      minX = Math.min(minX, restX[s] - r);
      maxX = Math.max(maxX, restX[s] + r);
      minY = Math.min(minY, restY[s] - r);
      rim = Math.max(rim, Math.sqrt(restX[s] * restX[s] + restY[s] * restY[s]) + r);
    }
    this.padScratch[0] = minX;
    this.padScratch[1] = maxX;
    this.padScratch[2] = minY;
    this.challenge.padBounds(this.padScratch);
    minX = this.padScratch[0];
    maxX = this.padScratch[1];
    minY = this.padScratch[2];
    this.rim = rim;
    this.left = minX;
    this.right = maxX;
    this.top = minY;
    this.camera.frame(minX, maxX, minY);
  }
}
