import { Container } from "pixi.js";
import { VIEW } from "../config";
import { Badges } from "./badges";
import { Body, Heartbeat } from "./body";
import { Camera } from "./camera";
import { Heads } from "./heads";
import { Motion } from "./motion";
import { Necks } from "./necks";
import { Palette, toneOf } from "./palette";
import { FREE, LIVE, SLOTS, Slots, UNPAINTED } from "./slots";
import type { Textures } from "./textures";
import type { TreeBuf } from "./tree";

const POPS = 96;
const MAX_STEP = 0.05;

/** The hydra on stage: pooled nodes on springs, necks, heads and badges. */
export class HydraView {
  readonly world = new Container();
  popCount = 0;
  readonly popX = new Float32Array(POPS);
  readonly popY = new Float32Array(POPS);
  readonly popTint = new Uint32Array(POPS);
  rim = 0;

  private readonly scene = new Container();
  private readonly slots = new Slots();
  private readonly motion = new Motion();
  private readonly beat = new Heartbeat();
  private readonly palette = new Palette();
  private readonly camera = new Camera();
  private readonly necks = new Necks();
  private readonly body: Body;
  private readonly heads: Heads;
  private readonly badges: Badges;

  constructor(tex: Textures) {
    this.body = new Body(tex);
    this.heads = new Heads(tex);
    this.badges = new Badges(tex);
    this.scene.addChild(this.body.shadow, this.necks.mesh, this.body.disc, this.body.heart, this.body.sleepy, this.heads.layer);
    this.world.addChild(this.scene, this.badges.layer);
    this.setTheme(false);
  }

  setTheme(dark: boolean): void {
    const palette = this.palette;
    palette.set(dark);
    this.necks.setColors(palette.neck);
    this.heads.setTheme(palette);
    this.body.setTheme(palette);
    this.badges.setTheme(palette.bg);
    const { state, look } = this.slots;
    for (let s = 0; s < SLOTS; s++) {
      look[s] = UNPAINTED;
      if (state[s] !== FREE) this.paint(s);
    }
    this.necks.commitTones();
  }

  /** Matches the new tree against live nodes by key; unmatched nodes retract into their parent. */
  apply(buf: TreeBuf): void {
    const slots = this.slots;
    slots.match(buf);
    for (let i = 0; i < buf.count; i++) if (slots.slotOf[i] >= 0) this.paint(slots.slotOf[i]);
    this.necks.commitTones();
    this.body.setBare(buf.count <= 1);
    this.badges.assign(slots, this.palette.neck);
    this.fit();
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.camera.setViewport(x, y, w, h);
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

  /** Returns the rest angle of the neck that ends at a tree node. */
  neckAngle(index: number): number {
    const s = this.slots.slotOf[index];
    return s < 0 ? 0 : this.slots.restSeg[s];
  }

  /** Returns the screen x of a point at polar angle and world radius about the body. */
  polarX(angle: number, r: number): number {
    return this.camera.x + Math.sin(angle) * r * this.camera.scale;
  }

  polarY(angle: number, r: number): number {
    return this.camera.y - Math.cos(angle) * r * this.camera.scale;
  }

  /** Records screen positions of up to 96 live heads for pop effects. */
  collectHeads(): void {
    const { state, leaf, x, y, look } = this.slots;
    const { x: camX, y: camY, scale } = this.camera;
    let heads = 0;
    for (let s = 0; s < SLOTS; s++) if (state[s] === LIVE && leaf[s]) heads++;
    const stride = Math.max(1, Math.ceil(heads / POPS));
    let n = 0;
    let seen = 0;
    for (let s = 0; s < SLOTS && n < POPS; s++) {
      if (state[s] !== LIVE || !leaf[s]) continue;
      if (seen++ % stride !== 0) continue;
      this.popX[n] = camX + x[s] * scale;
      this.popY[n] = camY + y[s] * scale;
      this.popTint[n] = this.palette.head[look[s] & 15];
      n++;
    }
    this.popCount = n;
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    const slots = this.slots;
    const camera = this.camera;
    const step = Math.min(dt, MAX_STEP);
    camera.step(dt, this.scene);
    const px = (pointerX - camera.x) / camera.scale;
    const py = (pointerY - camera.y) / camera.scale;
    this.body.fade(dt);
    this.motion.step(slots, step, time, px, py);
    this.drop();
    this.beat.update(time, slots.maxDepth);
    this.necks.draw(slots, time);
    this.heads.draw(slots, this.beat, px, py, step);
    const root = this.motion.root;
    if (root >= 0) this.body.draw(Math.max(0, slots.radius[root]), this.beat.pulse[0]);
    this.necks.upload(slots.extent);
    this.badges.place(slots, camera);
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
    this.heads.paint(s, tone, slots.leaf[s] === 1, slots.kind[s], this.palette.neck[tone]);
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
    this.rim = rim;
    this.camera.frame(minX, maxX, minY);
  }
}
