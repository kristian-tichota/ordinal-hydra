import { Container, Mesh, MeshGeometry, Sprite, Texture } from "pixi.js";
import { SOLARIZED, VIEW } from "../config";
import { BODY, HEAD, HydraAtlas, Textures, mix } from "./textures";
import type { TreeBuf } from "./tree";

const SLOTS = VIEW.maxNodes + 260;
const TABLE = 4096;
const FREE = 0;
const LIVE = 1;
const DYING = 2;
const UP = -Math.PI / 2;
const DEPTHS = 64;
const SEG = 6;
const RING = (SEG + 1) * 2;
const SHADES = 8;
const GOLD = SHADES;
const ROSE = SHADES + 1;
const COLORS = 16;
const ROWS = 16;
const EDGE = 0.5 / ROWS;
const POPS = 96;
const BODY_SCALE = 5 / 576;
const ATTACH = 1.25;
const FULL = 14;
const SLIM = 5;
const TONE = [0, 1, 2, 3, 4, 4, 4, 4, 5, 6];

export class HydraView {
  readonly world = new Container();
  popCount = 0;
  readonly popX = new Float32Array(POPS);
  readonly popY = new Float32Array(POPS);
  readonly popTint = new Uint32Array(POPS);

  private readonly heads = new Container();
  private readonly shadow: Sprite;
  private readonly sleepy: Sprite;
  private readonly body: Sprite;
  private readonly atlas = new HydraAtlas();
  private readonly joint: Sprite[] = [];
  private readonly ghost: Sprite[] = [];
  private readonly skull: Sprite[] = [];
  private readonly pupil: Sprite[] = [];
  private readonly crown: Sprite[] = [];

  private readonly positions = new Float32Array(SLOTS * RING * 2);
  private readonly uvs = new Float32Array(SLOTS * RING * 2);
  private readonly geometry: MeshGeometry;
  private readonly paletteCanvas = document.createElement("canvas");
  private readonly palette = new Uint32Array(COLORS);
  private readonly paletteTexture: Texture;

  private readonly state = new Uint8Array(SLOTS);
  private readonly seen = new Uint32Array(SLOTS);
  private readonly key = new Int32Array(SLOTS);
  private readonly par = new Int16Array(SLOTS);
  private readonly depth = new Uint8Array(SLOTS);
  private readonly kind = new Uint8Array(SLOTS);
  private readonly leaf = new Uint8Array(SLOTS);
  private readonly color = new Uint8Array(SLOTS).fill(255);
  private readonly restA = new Float32Array(SLOTS);
  private readonly restL = new Float32Array(SLOTS);
  private readonly restR = new Float32Array(SLOTS);
  private readonly thick = new Float32Array(SLOTS);
  private readonly many = new Float32Array(SLOTS);
  private readonly a = new Float32Array(SLOTS);
  private readonly av = new Float32Array(SLOTS);
  private readonly l = new Float32Array(SLOTS);
  private readonly lv = new Float32Array(SLOTS);
  private readonly r = new Float32Array(SLOTS);
  private readonly rv = new Float32Array(SLOTS);
  private readonly wx = new Float32Array(SLOTS);
  private readonly wy = new Float32Array(SLOTS);
  private readonly wa = new Float32Array(SLOTS);
  private readonly tx = new Float32Array(SLOTS);
  private readonly ty = new Float32Array(SLOTS);
  private readonly width = new Float32Array(SLOTS);
  private readonly phase = new Float32Array(SLOTS);
  private readonly blink = new Float32Array(SLOTS);
  private readonly tone = new Uint8Array(SLOTS);
  private readonly bx = new Float32Array(SLOTS);
  private readonly by = new Float32Array(SLOTS);
  private readonly hx = new Float32Array(SLOTS);
  private readonly hy = new Float32Array(SLOTS);

  private readonly free = new Int16Array(SLOTS);
  private freeTop = 0;
  private readonly order = new Int16Array(SLOTS);
  private orderCount = 0;
  private readonly bucket = new Int16Array(DEPTHS + 1);
  private readonly table = new Int16Array(TABLE);
  private readonly slotOf = new Int16Array(VIEW.maxNodes);
  private stamp = 0;
  private bare = 1;
  private bareShown = 1;

  private camX = 0;
  private camY = 0;
  private camS = 1;
  private goalX = 0;
  private goalY = 0;
  private goalS = 1;
  private viewX = 0;
  private viewY = 0;
  private viewW = 800;
  private viewH = 600;
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private settled = false;

  constructor(private readonly tex: Textures) {
    this.paletteCanvas.width = COLORS;
    this.paletteCanvas.height = ROWS;
    this.paletteTexture = Texture.from(this.paletteCanvas);
    this.paletteTexture.source.scaleMode = "linear";
    const indices = new Uint32Array(SLOTS * SEG * 6);
    for (let s = 0; s < SLOTS; s++) {
      for (let i = 0; i < SEG; i++) {
        const v = s * RING + i * 2;
        indices.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], (s * SEG + i) * 6);
      }
    }
    this.geometry = new MeshGeometry({ positions: this.positions, uvs: this.uvs, indices });
    const necks = new Mesh({ geometry: this.geometry, texture: this.paletteTexture });
    this.shadow = this.sprite(tex.glow, this.world);
    this.world.addChild(necks);
    this.body = this.sprite(this.atlas.body, this.world);
    this.body.anchor.set(BODY.anchorX / BODY.w, BODY.anchorY / BODY.h);
    this.world.addChild(this.heads);
    for (let i = 0; i < SLOTS; i++) {
      this.joint.push(this.sprite(tex.disc, this.heads));
      for (const [list, texture] of [
        [this.ghost, this.atlas.ghost[0]],
        [this.skull, this.atlas.open[0]],
      ] as const) {
        const sprite = this.sprite(texture, this.heads);
        sprite.anchor.set(0.5, HEAD.socketY / HEAD.h);
        list.push(sprite);
      }
      this.pupil.push(this.sprite(this.atlas.pupils, this.heads));
      const crown = this.sprite(tex.crown, this.heads);
      crown.anchor.set(0.5, 1);
      this.crown.push(crown);
      this.free[i] = SLOTS - 1 - i;
    }
    this.sleepy = this.sprite(tex.sleepy, this.world);
    this.freeTop = SLOTS;
    this.shadow.visible = true;
    this.shadow.alpha = 0.22;
    this.setTheme(false);
  }

  private sprite(texture: Texture, parent: Container): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.visible = false;
    parent.addChild(s);
    return s;
  }

  setTheme(dark: boolean): void {
    const g = this.paletteCanvas.getContext("2d")!;
    for (let i = 0; i < COLORS; i++) {
      let c: number = mix(SOLARIZED.cyan, SOLARIZED.base02, Math.max(0, 0.26 - 0.07 * i));
      if (i === GOLD) c = SOLARIZED.yellow;
      if (i === ROSE) c = SOLARIZED.magenta;
      this.palette[i] = c;
      g.fillStyle = `#${c.toString(16).padStart(6, "0")}`;
      g.clearRect(i, 0, 1, ROWS);
      g.fillRect(i, 1, 1, ROWS - 2);
    }
    this.paletteTexture.source.update();
    this.atlas.paint(
      [0, 1, 2, 3, 4, GOLD, ROSE].map((i) => this.palette[i]),
      this.palette[1],
    );
    this.shadow.tint = dark ? SOLARIZED.base03 : SOLARIZED.base01;
    for (let s = 0; s < SLOTS; s++) {
      this.color[s] = 255;
      if (this.state[s] !== FREE) this.paint(s);
    }
  }

  private paint(s: number): void {
    const k = this.kind[s];
    const index = k === 1 ? GOLD : k === 2 ? ROSE : Math.min(SHADES - 1, this.depth[s]);
    if (this.color[s] === index) return;
    this.color[s] = index;
    const c = this.palette[index];
    this.joint[s].tint = mix(c, SOLARIZED.base03, 0.22);
    this.tone[s] = TONE[index];
    this.ghost[s].texture = this.atlas.ghost[TONE[index]];
    this.crown[s].tint = k === 2 ? SOLARIZED.violet : SOLARIZED.orange;
    this.crown[s].texture = k === 2 ? this.tex.gem : this.tex.crown;
    const u = (index + 0.5) / COLORS;
    const at = s * RING * 2;
    for (let i = 0; i < RING; i++) {
      this.uvs[at + i * 2] = u;
      this.uvs[at + i * 2 + 1] = i % 2 === 0 ? EDGE : 1 - EDGE;
    }
    this.geometry.buffers[1].update();
  }

  private lookup(key: number): number {
    let h = key & (TABLE - 1);
    for (;;) {
      const v = this.table[h];
      if (v === 0) return -1;
      if (this.key[v - 1] === key) return v - 1;
      h = (h + 1) & (TABLE - 1);
    }
  }

  private release(s: number): void {
    this.state[s] = FREE;
    this.joint[s].visible = false;
    this.ghost[s].visible = false;
    this.skull[s].visible = false;
    this.pupil[s].visible = false;
    this.crown[s].visible = false;
    this.positions.fill(0, s * RING * 2, (s + 1) * RING * 2);
    this.free[this.freeTop++] = s;
  }

  /** Matches the new tree against live nodes by key; unmatched nodes shrink away. */
  apply(buf: TreeBuf): void {
    const stamp = ++this.stamp;
    for (let i = 0; i < buf.count; i++) {
      const key = buf.key[i];
      let s = this.lookup(key);
      if (s < 0 || this.seen[s] === stamp || this.state[s] !== LIVE) {
        if (this.freeTop === 0) {
          this.slotOf[i] = -1;
          continue;
        }
        s = this.free[--this.freeTop];
        this.state[s] = LIVE;
        this.key[s] = key;
        this.a[s] = buf.angle[i];
        this.av[s] = 0;
        this.l[s] = i === 0 ? 0 : buf.length[i] * 0.15;
        this.lv[s] = 0;
        this.r[s] = i === 0 ? buf.radius[0] : 0;
        this.rv[s] = 0;
        this.phase[s] = Math.random() * Math.PI * 2;
        this.blink[s] = 0.5 + Math.random() * VIEW.blinkEvery;
        this.color[s] = 255;
      }
      this.seen[s] = stamp;
      this.slotOf[i] = s;
      const p = buf.parent[i];
      this.par[s] = p < 0 ? -1 : this.slotOf[p];
      this.depth[s] = Math.min(DEPTHS - 1, buf.depth[i]);
      this.leaf[s] = buf.kids[i] === 0 && i > 0 ? 1 : 0;
      this.kind[s] = buf.kind[i];
      this.restA[s] = buf.angle[i];
      this.restL[s] = buf.length[i];
      this.restR[s] = buf.radius[i];
      this.thick[s] = buf.thick[i];
      this.many[s] = buf.heads[i];
      const n = p === 0 ? Math.max(-1, Math.min(1, buf.angle[i] / ATTACH)) : 0;
      this.bx[s] = n * VIEW.bodyRadius * 1.6;
      this.by[s] = p === 0 ? VIEW.bodyRadius * (-0.3 + 0.55 * n * n) : 0;
      this.paint(s);
    }
    this.bare = buf.count <= 1 ? 1 : 0;
    this.bucket.fill(0);
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE) continue;
      if (this.seen[s] !== stamp) {
        this.state[s] = DYING;
        this.restR[s] = 0;
      }
      this.bucket[this.depth[s] + 1]++;
    }
    for (let d = 0; d < DEPTHS; d++) this.bucket[d + 1] += this.bucket[d];
    this.orderCount = this.bucket[DEPTHS];
    this.table.fill(0);
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE) continue;
      this.order[this.bucket[this.depth[s]]++] = s;
      if (this.state[s] !== LIVE) continue;
      let h = this.key[s] & (TABLE - 1);
      while (this.table[h] !== 0) h = (h + 1) & (TABLE - 1);
      this.table[h] = s + 1;
    }
    this.measure();
  }

  private measure(): void {
    let minX = -VIEW.bodyRadius * 2.5;
    let maxX = VIEW.bodyRadius * 3.6;
    let minY = -VIEW.bodyRadius;
    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      if (this.state[s] !== LIVE) continue;
      const p = this.par[s];
      if (p < 0) {
        this.wa[s] = UP;
        this.wx[s] = 0;
        this.wy[s] = 0;
        continue;
      }
      const ang = this.wa[p] + this.restA[s];
      this.wa[s] = ang;
      this.wx[s] = this.wx[p] + this.bx[s] + Math.cos(ang) * this.restL[s];
      this.wy[s] = this.wy[p] + this.by[s] + Math.sin(ang) * this.restL[s];
      const r = this.restR[s] * (this.leaf[s] ? 1.7 : 1.5);
      if (this.wx[s] - r < minX) minX = this.wx[s] - r;
      if (this.wx[s] + r > maxX) maxX = this.wx[s] + r;
      if (this.wy[s] - r < minY) minY = this.wy[s] - r;
    }
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.aim();
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.viewX = x;
    this.viewY = y;
    this.viewW = w;
    this.viewH = h;
    this.aim();
  }

  private aim(): void {
    const pad = 30;
    const maxY = (BODY.bottomY - BODY.anchorY) * BODY_SCALE * VIEW.bodyRadius + 10;
    const w = this.maxX - this.minX + pad * 2;
    const h = maxY - this.minY + pad * 2;
    this.goalS = Math.min(1.7, this.viewW / w, this.viewH / h);
    this.goalX = this.viewX + this.viewW / 2 - ((this.minX + this.maxX) / 2) * this.goalS;
    this.goalY = this.viewY + this.viewH - (maxY + pad * 0.4) * this.goalS;
    if (!this.settled) {
      this.camX = this.goalX;
      this.camY = this.goalY;
      this.camS = this.goalS;
      this.settled = true;
    }
  }

  kick(strength: number): void {
    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      if (this.par[s] >= 0) this.av[s] += strength * Math.sin(this.phase[s] * 3) * (1 + 0.3 * Math.min(6, this.depth[s]));
    }
  }

  screenX(index: number): number {
    const s = this.slotOf[index];
    return s < 0 ? this.camX : this.camX + this.hx[s] * this.camS;
  }

  screenY(index: number): number {
    const s = this.slotOf[index];
    return s < 0 ? this.camY : this.camY + this.hy[s] * this.camS;
  }

  /** Records screen positions of up to 96 live heads for pop effects. */
  collectHeads(): void {
    let leaves = 0;
    for (let s = 0; s < SLOTS; s++) if (this.state[s] === LIVE && this.leaf[s]) leaves++;
    const stride = Math.max(1, Math.ceil(leaves / POPS));
    let n = 0;
    let seen = 0;
    for (let s = 0; s < SLOTS && n < POPS; s++) {
      if (this.state[s] !== LIVE || !this.leaf[s]) continue;
      if (seen++ % stride !== 0) continue;
      this.popX[n] = this.camX + this.hx[s] * this.camS;
      this.popY[n] = this.camY + this.hy[s] * this.camS;
      this.popTint[n] = this.palette[this.color[s] & 15];
      n++;
    }
    this.popCount = n;
  }

  private ribbon(s: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number): void {
    let at = s * RING * 2;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const u = 1 - t;
      const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
      const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
      let dx = u * (cx - x0) + t * (x1 - cx);
      let dy = u * (cy - y0) + t * (y1 - cy);
      const inv = 0.5 / (Math.sqrt(dx * dx + dy * dy) + 1e-6);
      const w = (w0 + (w1 - w0) * t) * inv;
      dx *= w;
      dy *= w;
      this.positions[at++] = x - dy;
      this.positions[at++] = y + dx;
      this.positions[at++] = x + dy;
      this.positions[at++] = y - dx;
    }
  }

  private posture(): void {
    const k = VIEW.bodyRadius * BODY_SCALE;
    this.body.visible = true;
    this.body.scale.set(k);
    this.shadow.position.set(0, (BODY.bottomY - BODY.anchorY) * k);
    this.shadow.scale.set((VIEW.bodyRadius * 5.6) / 256, (VIEW.bodyRadius * 0.7) / 256);
    this.sleepy.visible = this.bareShown > 0.03;
    this.sleepy.position.set(0, (150 - BODY.anchorY) * k);
    this.sleepy.scale.set(this.bareShown * 0.42);
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    const step = Math.min(dt, 0.05);
    const cam = 1 - Math.exp(-dt * 7);
    this.camX += (this.goalX - this.camX) * cam;
    this.camY += (this.goalY - this.camY) * cam;
    this.camS += (this.goalS - this.camS) * cam;
    this.world.position.set(this.camX, this.camY);
    this.world.scale.set(this.camS);
    const px = (pointerX - this.camX) / this.camS;
    const py = (pointerY - this.camY) / this.camS;
    const k = VIEW.spring;
    const damp = 2 * Math.sqrt(k);
    const soft = 1.1 * Math.sqrt(k * 2.2);
    this.bareShown += (this.bare - this.bareShown) * (1 - Math.exp(-dt * 9));

    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      if (this.state[s] === FREE) continue;
      const p = this.par[s];
      if (p >= 0 && this.state[p] === FREE) {
        this.release(s);
        continue;
      }
      const dying = this.state[s] === DYING;
      this.av[s] += (-damp * this.av[s] - k * (this.a[s] - this.restA[s])) * step;
      this.a[s] += this.av[s] * step;
      this.lv[s] += (-damp * this.lv[s] - k * (this.l[s] - this.restL[s])) * step;
      this.l[s] += this.lv[s] * step;
      const kr = dying ? k * 6 : k * 2.2;
      this.rv[s] += (-(dying ? 2 * Math.sqrt(kr) : soft) * this.rv[s] - kr * (this.r[s] - this.restR[s])) * step;
      this.r[s] += this.rv[s] * step;
      if (dying && this.r[s] < 0.4) {
        this.release(s);
        continue;
      }
      const joint = this.joint[s];
      const r = Math.max(0, this.r[s]);
      if (p < 0) {
        this.wa[s] = UP;
        this.wx[s] = 0;
        this.wy[s] = 0;
        this.hx[s] = 0;
        this.hy[s] = 0;
        this.tx[s] = 0;
        this.ty[s] = -1;
        this.width[s] = r * 1.05;
        this.posture();
        continue;
      }
      const d = Math.min(6, this.depth[s]);
      const sway = VIEW.swayAmp * (0.55 + 0.22 * d) * Math.sin(time * 6.2832 * VIEW.swayHz * (0.8 + 0.07 * (this.phase[s] % 5)) + this.phase[s]);
      const ang = this.wa[p] + this.a[s] + sway;
      const len = Math.max(0, this.l[s]);
      const x0 = this.wx[p] + this.bx[s];
      const y0 = this.wy[p] + this.by[s];
      const x = x0 + Math.cos(ang) * len;
      const y = y0 + Math.sin(ang) * len;
      this.wa[s] = ang;
      this.wx[s] = x;
      this.wy[s] = y;
      const cx = x0 + this.tx[p] * len * 0.48;
      const cy = y0 + this.ty[p] * len * 0.48;
      let ex = x - cx;
      let ey = y - cy;
      const el = Math.sqrt(ex * ex + ey * ey) + 1e-6;
      ex /= el;
      ey /= el;
      this.tx[s] = ex;
      this.ty[s] = ey;
      const sr = r * this.camS;
      const dn = Math.min(1, Math.max(0, (FULL - sr) / (FULL - SLIM)));
      const grown = this.restR[s] > 0 ? Math.min(1, r / this.restR[s]) : Math.min(1, r / 6);
      const w1 = this.thick[s] * grown * (this.leaf[s] ? 1 - 0.35 * dn : 1);
      const w0 = Math.min(this.width[p], w1 * 1.7 + 2);
      this.width[s] = w1;
      this.ribbon(s, x0, y0, cx, cy, x, y, w0, w1);

      const skull = this.skull[s];
      const ghost = this.ghost[s];
      const pupil = this.pupil[s];
      const crown = this.crown[s];
      const crowned = this.kind[s] !== 0;
      crown.visible = crowned;
      if (this.leaf[s] === 0) {
        skull.visible = false;
        ghost.visible = false;
        pupil.visible = false;
        joint.visible = true;
        joint.position.set(x, y);
        joint.scale.set((w1 * 0.62) / 124);
        this.hx[s] = x;
        this.hy[s] = y;
        if (crowned) {
          const tilt = Math.atan2(ey, ex) - UP;
          const rise = Math.max(w1 * 0.5, r) * 0.9;
          crown.position.set(x + Math.sin(tilt) * rise, y - Math.cos(tilt) * rise);
          crown.rotation = tilt;
          crown.scale.set((Math.max(r, w1 * 0.6) * 1.35) / 128);
        }
        continue;
      }
      joint.visible = false;
      const lean = (Math.atan2(ey, ex) - UP) * 0.55;
      const cos = Math.cos(lean);
      const sin = Math.sin(lean);
      const sy = r / HEAD.unit;
      const sx = sy * (1 - 0.35 * dn);
      this.blink[s] -= step;
      if (this.blink[s] < -0.13) this.blink[s] = VIEW.blinkEvery * (0.5 + Math.random());
      const closed = this.blink[s] < 0;
      skull.texture = closed ? this.atlas.closed[this.tone[s]] : this.atlas.open[this.tone[s]];
      skull.visible = true;
      skull.position.set(x, y);
      skull.rotation = lean;
      skull.scale.set(sx, sy);
      ghost.visible = this.many[s] > 1;
      if (ghost.visible) {
        const lift = r * 0.45;
        ghost.position.set(x + sin * lift, y - cos * lift);
        ghost.rotation = lean;
        ghost.scale.set(sx, sy);
      }
      let ly = (HEAD.midY - HEAD.socketY) * sy;
      this.hx[s] = x - sin * ly;
      this.hy[s] = y + cos * ly;
      pupil.visible = !closed && sr > 3;
      if (pupil.visible) {
        ly = (HEAD.eyeY - HEAD.socketY) * sy;
        const qx = x - sin * ly;
        const qy = y + cos * ly;
        const dx = px - qx;
        const dy = py - qy;
        const dist = Math.sqrt(dx * dx + dy * dy) + 1e-3;
        const reach = Math.min(1, dist / (r * 6)) * 6 * sx;
        pupil.position.set(qx + (dx / dist) * reach, qy + (dy / dist) * reach);
        pupil.rotation = lean;
        pupil.scale.set(sx, sy);
      }
      if (crowned) {
        ly = (HEAD.topY - HEAD.socketY) * sy;
        crown.position.set(x - sin * ly, y + cos * ly);
        crown.rotation = lean;
        crown.scale.set((r * 1.1) / 128);
      }
    }
    this.geometry.buffers[0].update();
  }
}
