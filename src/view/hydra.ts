import { Container } from "pixi.js";
import { ROLE, VIEW } from "../config";
import { Badges } from "./badges";
import { Body, Heartbeat } from "./body";
import { LoopFlow } from "./flow";
import { Camera } from "./camera";
import { ChallengeFx } from "./challenge";
import { Charms } from "./charms";
import { TAU, clamp01 } from "./num";
import { Heads } from "./heads";
import { HAPPY, type Interest, Moods, WINCE } from "./mood";
import { Motion } from "./motion";
import type { Figure } from "./muster";
import { Necks } from "./necks";
import { Palette, WASH_W, toneOf } from "./palette";
import { DEPTHS, FREE, LIVE, SLOTS, Slots, UNPAINTED } from "./slots";
import { Spring } from "./spring";
import type { HydraAtlas, Textures } from "./textures";
import type { TreeBuf } from "./tree";

const POPS = 96;
const MAX_STEP = 0.05;
const FOE_CALM = 0.3;

/** The hydra on stage: pooled nodes on springs, necks, heads and badges. */
export class HydraView {
  readonly world = new Container();
  popCount = 0;
  readonly popX = new Float32Array(POPS);
  readonly popY = new Float32Array(POPS);
  readonly popTint = new Uint32Array(POPS);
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
  /** Body motif that shows a fast reset loop. */
  readonly flow: LoopFlow;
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
  private readonly padScratch = new Float64Array(3);
  private readonly nodeOf = new Int16Array(SLOTS);

  /** A foe hydra takes the opponent colour, sways less, and glares at the pointer. */
  constructor(tex: Textures, foe = false, hue?: number) {
    this.palette = new Palette(hue ?? (foe ? ROLE.foe : ROLE.hydra));
    this.moods.menace = foe;
    if (foe) this.motion.calm = FOE_CALM;
    this.body = new Body(tex);
    this.flow = new LoopFlow(tex);
    this.challenge = new ChallengeFx(tex);
    this.charms = new Charms(tex);
    this.heads = new Heads(tex);
    this.badges = new Badges(tex);
    this.scene.addChild(
      this.body.shadow,
      this.challenge.under,
      this.necks.mesh,
      this.necks.lens,
      this.body.disc,
      this.body.hollow,
      this.flow.layer,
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

  /** Sets the base for recursive cardinal label mini-hydras. */
  setLabelBase(base: number): void {
    this.heads.setLabelBase(base);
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

  /** Textures of the head silhouette and its eyes. */
  get headShapes(): HydraAtlas {
    return this.heads.shapes;
  }

  /** Writes the hydra as it was last drawn, save receding copies, into a figure in screen pixels. */
  pose(fig: Figure): void {
    const { slots, camera, nodeOf } = this;
    const { state, parent, order, x, y } = slots;
    fig.begin(camera.x, camera.y);
    fig.soft = 1;
    this.body.pose(fig, camera.scale);
    nodeOf.fill(-1);
    for (let n = 0; n < slots.orderCount; n++) {
      const s = order[n];
      if (state[s] === FREE) continue;
      const p = parent[s];
      if (p < 0) {
        nodeOf[s] = 0;
        continue;
      }
      if (nodeOf[p] < 0 || !this.heads.shown(s) || slots.recede[s] > 0) continue;
      const i = fig.add(nodeOf[p], camera.x + x[s] * camera.scale, camera.y + y[s] * camera.scale, 0, 0, 1);
      if (i < 0) break;
      nodeOf[s] = i;
      this.necks.pose(s, fig, i, camera.x, camera.y, camera.scale, this.palette.neck);
      this.heads.pose(s, fig, i, camera.scale, slots.leaf[s] === 1);
    }
    fig.link();
  }

  /** Returns the screen coordinates of the hydra's root body. */
  rootScreen(): { x: number; y: number } {
    return { x: this.camera.x, y: this.camera.y };
  }

  /** Local screen x of the hydra's root body. */
  get rootX(): number {
    return this.camera.x;
  }

  /** Local screen y of the hydra's root body. */
  get rootY(): number {
    return this.camera.y;
  }

  /** Writes the drawn head of a slot in screen pixels as x, y, rotation, and x and y scale per head unit; false without one. */
  headFrame(slot: number, out: Float64Array): boolean {
    if (slot < 0 || !this.heads.drawnHead(slot, out)) return false;
    const c = this.camera;
    out[0] = c.x + out[0] * c.scale;
    out[1] = c.y + out[1] * c.scale;
    out[3] *= c.scale;
    out[4] *= c.scale;
    return true;
  }

  /** Writes the drawn label mini-hydra of a slot in screen pixels as base x, y, direction, and unit; false without one. */
  hatFrame(slot: number, out: Float64Array): boolean {
    if (slot < 0 || !this.heads.drawnHat(slot, out)) return false;
    const c = this.camera;
    out[0] = c.x + out[0] * c.scale;
    out[1] = c.y + out[1] * c.scale;
    out[3] *= c.scale;
    return true;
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
    const w = Math.max(clamp01(this.wash.value), ch.wash);
    this.lastWash = w;
    this.lastDarken = ch.darken;
    this.lastCool = ch.cool;
    this.lastDim = ch.dimHeart;
    this.lastCore = ch.darkCore;
    palette.set(this.dark, w, ch.darken, ch.cool, ch.dimHeart, ch.darkCore);
    this.necks.setColors(palette.neck);
    this.heads.setTheme(palette);
    this.body.setTheme(palette);
    this.flow.setTint(palette.bg);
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

  /** Matches the new tree to live nodes by key; unmatched nodes retract or fuse. */
  apply(buf: TreeBuf, fuse = false): void {
    const slots = this.slots;
    slots.match(buf, fuse);
    this.heads.order(slots);
    this.necks.order(slots);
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

  /** Draws a head toward a point and turns its gaze; joy cheers or saddens it. */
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

  /** Returns the pooled slot index of tree node index. */
  slotOf(index: number): number {
    return index >= 0 ? this.slots.slotOf[index] : -1;
  }

  slotScreenX(slot: number): number {
    return this.camera.x + this.slots.x[slot] * this.camera.scale;
  }

  slotScreenY(slot: number): number {
    return this.camera.y + this.slots.y[slot] * this.camera.scale;
  }

  toScreenX(wx: number): number {
    return this.camera.x + wx * this.camera.scale;
  }

  toScreenY(wy: number): number {
    return this.camera.y + wy * this.camera.scale;
  }

  /** Returns the screen x of a point at an angle and radius about the body. */
  polarX(angle: number, r: number): number {
    return this.camera.x + Math.sin(angle) * r * this.camera.scale;
  }

  polarY(angle: number, r: number): number {
    return this.camera.y - Math.cos(angle) * r * this.camera.scale;
  }

  /** Sets the worn charms as a bit mask over ASPECTS. */
  setCharms(mask: number): void {
    this.charms.set(mask);
  }

  /** Sends a felt event from a screen point, or everywhere when x is NaN. */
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

  /** Sets a screen-space neighbor target that idle heads may curiously glance toward. */
  setNeighbor(x: number, y: number, active: boolean): void {
    this.moods.setNeighbor(x, y, active);
  }

  /** Turns up to count live heads to glance curiously toward the active neighbor. */
  glanceNeighbor(count = 2): void {
    this.moods.glanceNeighbor(this.slots, count);
  }

  /** Marks the opponent at a screen point and the node it cuts next, each frame. */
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
    const { popX, popY, popTint } = this;
    const sx = this.camera.x + this.slots.x[s] * this.camera.scale;
    let i = this.popCount++;
    for (; i > 0 && popX[i - 1] > sx; i--) {
      popX[i] = popX[i - 1];
      popY[i] = popY[i - 1];
      popTint[i] = popTint[i - 1];
    }
    popX[i] = sx;
    popY[i] = this.camera.y + this.slots.y[s] * this.camera.scale;
    popTint[i] = this.palette.head[this.slots.look[s] & 15];
  }

  /** Removes every node but the body at once. */
  prune(): void {
    const slots = this.slots;
    for (let s = 0; s < SLOTS; s++) if (slots.state[s] !== FREE && slots.parent[s] >= 0) slots.release(s);
    this.drop();
  }

  /** Whether a changed label shrinks away and grows back instead of switching at once. */
  set sprouting(on: boolean) {
    this.motion.sprouting = on;
  }

  /** Scales how fast necks grow, shrink, and bend; 1 is the game's. */
  set pace(v: number) {
    this.motion.pace = v;
  }

  /** Scales, on top of the pace, how fast joints grow in after they appear. */
  set grow(v: number) {
    this.motion.grow = v;
  }

  /** Scales, on top of the pace, how fast removed joints shrink away. */
  set shrink(v: number) {
    this.motion.shrink = v;
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    const slots = this.slots;
    const camera = this.camera;
    const ch = this.challenge;
    const step = Math.min(dt, MAX_STEP);
    camera.step(step, this.scene);
    this.body.fade(step);
    ch.step(step);
    this.fadeWash(step);
    this.waveTime += step * ch.waveRateScale * ch.timeScale;
    this.beatTime += step * ch.beatRate * ch.timeScale;
    this.moods.setChallengeMood(ch.extraStrain, ch.wearyBias, ch.readyWeight, ch.timeScale);
    this.moods.stepPose(slots, step, time, camera.x, camera.y, camera.scale, pointerX, pointerY);
    this.motion.step(slots, step, this.waveTime, this.moods.lean, this.moods.reach, this.moods.brisk, ch.motion);
    this.drop();
    this.beat.update(this.beatTime, DEPTHS - 1, ch.singleBeat, ch.beatAmpScale);
    this.necks.draw(slots, this.waveTime, camera.scale, ch.neckWidthScale, ch.waveAmpScale, ch.sag, step);
    this.flow.step(step);
    this.moods.stepFace(slots, step);
    const zoomLift = camera.scale < 0.82 ? Math.min(1.52, Math.pow(0.82 / Math.max(0.35, camera.scale), 0.58)) : 1;
    this.heads.draw(slots, this.beat, this.moods, step, ch.hollow, ch.headScale * zoomLift, ch.headWidthScale);
    const root = this.motion.root;
    const bodyRadius = (root >= 0 ? Math.max(0, slots.radius[root]) : VIEW.bodyRadius) * ch.bodyScale;
    if (root >= 0) {
      this.body.draw(bodyRadius, this.beat.pulse[0], ch.hollow, ch.beatAmpScale, ch.hideHeart, ch.showCoreBare, 1 - this.flow.boost);
      this.flow.draw(bodyRadius, ch.hollow);
    }
    ch.draw(slots, bodyRadius, this.beat.pulse[0], camera.scale, step, time);
    this.charms.draw(slots, bodyRadius, camera.scale, step, time);
    this.necks.upload(slots.extent);
    this.badges.place(slots, camera, step);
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
    const w = Math.max(clamp01(this.wash.value), ch.wash);
    if (
      Math.abs(w - this.lastWash) > 1e-3 ||
      Math.abs(ch.darken - this.lastDarken) > 1e-3 ||
      Math.abs(ch.cool - this.lastCool) > 1e-3 ||
      Math.abs(ch.dimHeart - this.lastDim) > 1e-3 ||
      Math.abs(ch.darkCore - this.lastCore) > 1e-3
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
