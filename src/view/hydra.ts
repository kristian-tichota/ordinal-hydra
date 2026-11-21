import { BitmapText, Container, Mesh, MeshGeometry, NineSliceSprite, Sprite, Texture } from "pixi.js";
import { SOLARIZED, VIEW } from "../config";
import { HEAD, HEAD_TONES, HydraAtlas, Textures, mix } from "./textures";
import type { TreeBuf } from "./tree";

const SLOTS = VIEW.maxNodes + 260;
const TABLE = 4096;
const FREE = 0;
const LIVE = 1;
const DYING = 2;
const DEPTHS = 64;
const SEG = 12;
const RING = (SEG + 1) * 2;
const DEPTH_TONES = HEAD_TONES - 2;
const GOLD = DEPTH_TONES;
const ROSE = DEPTH_TONES + 1;
const COLORS = 8;
const ROWS = 8;
const EDGE = 0.5 / ROWS;
const POPS = 96;
const TAGS = 40;
const DISC = 124;
const INHERIT = 0.9;
const TAU = Math.PI * 2;
const BADGES = Array.from({ length: VIEW.maxNodes + 1 }, (_, n) => `×${n}`);
let lastBig = 0;
let lastBadge = "";

function badge(n: number): string {
  if (n !== lastBig) {
    lastBig = n;
    lastBadge = n < 1e4 ? `×${Math.round(n)}` : `×${(n / 10 ** Math.floor(Math.log10(n))).toFixed(1)}e${Math.floor(Math.log10(n))}`;
  }
  return lastBadge;
}

function pulse(t: number): number {
  const u = ((t + 0.2) % VIEW.beatPeriod) - 0.2;
  const a = u / 0.09;
  const b = (u - 0.26) / 0.09;
  return Math.exp(-a * a) + 0.55 * Math.exp(-b * b);
}

export class HydraView {
  readonly world = new Container();
  popCount = 0;
  readonly popX = new Float32Array(POPS);
  readonly popY = new Float32Array(POPS);
  readonly popTint = new Uint32Array(POPS);

  private readonly scene = new Container();
  private readonly nodes = new Container();
  private readonly tags = new Container();
  private readonly shadow: Sprite;
  private readonly body: Sprite;
  private readonly heart: Sprite;
  private readonly sleepy: Sprite;
  private readonly atlas = new HydraAtlas();
  private readonly ghost: Sprite[] = [];
  private readonly core: Sprite[] = [];
  private readonly crown: Sprite[] = [];
  private readonly tag: BitmapText[] = [];
  private readonly pill: NineSliceSprite[] = [];
  private readonly tagSlot = new Int16Array(TAGS);
  private tagCount = 0;

  private readonly positions = new Float32Array(SLOTS * RING * 2);
  private readonly uvs = new Float32Array(SLOTS * RING * 2);
  private readonly geometry: MeshGeometry;
  private readonly paletteCanvas = document.createElement("canvas");
  private readonly neckColor = new Uint32Array(COLORS);
  private readonly knotColor = new Uint32Array(COLORS);
  private readonly headColor = new Uint32Array(COLORS);
  private readonly paletteTexture: Texture;

  private readonly state = new Uint8Array(SLOTS);
  private readonly seen = new Uint32Array(SLOTS);
  private readonly key = new Int32Array(SLOTS);
  private readonly par = new Int16Array(SLOTS);
  private readonly depth = new Uint8Array(SLOTS);
  private readonly kind = new Uint8Array(SLOTS);
  private readonly leaf = new Uint8Array(SLOTS);
  private readonly color = new Uint8Array(SLOTS).fill(255);
  private readonly gx = new Float32Array(SLOTS);
  private readonly gy = new Float32Array(SLOTS);
  private readonly dir = new Float32Array(SLOTS);
  private readonly restR = new Float32Array(SLOTS);
  private readonly thick = new Float32Array(SLOTS);
  private readonly many = new Float32Array(SLOTS);
  private readonly x = new Float32Array(SLOTS);
  private readonly y = new Float32Array(SLOTS);
  private readonly vx = new Float32Array(SLOTS);
  private readonly vy = new Float32Array(SLOTS);
  private readonly r = new Float32Array(SLOTS);
  private readonly rv = new Float32Array(SLOTS);
  private readonly tx = new Float32Array(SLOTS);
  private readonly ty = new Float32Array(SLOTS);
  private readonly phase = new Float32Array(SLOTS);
  private readonly blink = new Float32Array(SLOTS);

  private readonly free = new Int16Array(SLOTS);
  private freeTop = 0;
  private readonly order = new Int16Array(SLOTS);
  private readonly ends = new Int16Array(SLOTS);
  private endCount = 0;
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
    this.shadow = this.sprite(tex.glow, this.scene);
    this.scene.addChild(new Mesh({ geometry: this.geometry, texture: this.paletteTexture }));
    this.body = this.sprite(tex.disc, this.scene);
    this.heart = this.sprite(tex.disc, this.scene);
    this.sleepy = this.sprite(tex.sleepy, this.scene);
    this.scene.addChild(this.nodes);
    this.world.addChild(this.scene, this.tags);
    for (let i = 0; i < SLOTS; i++) {
      const ghost = this.sprite(this.atlas.ghost[0], this.nodes);
      ghost.anchor.set(0.5, HEAD.midY / HEAD.h);
      this.ghost.push(ghost);
      this.core.push(this.sprite(tex.disc, this.nodes));
      const crown = this.sprite(tex.crown, this.nodes);
      crown.anchor.set(0.5, 1);
      this.crown.push(crown);
      this.free[i] = SLOTS - 1 - i;
    }
    for (let i = 0; i < TAGS; i++) {
      const pill = new NineSliceSprite({ texture: tex.pill, leftWidth: 16, rightWidth: 16, topHeight: 16, bottomHeight: 16 });
      pill.pivot.set(0, 16);
      pill.scale.set(0.5);
      const t = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 11, fontWeight: "700", fill: 0xffffff } });
      t.anchor.set(0.5);
      pill.visible = false;
      t.visible = false;
      this.tags.addChild(pill, t);
      this.pill.push(pill);
      this.tag.push(t);
    }
    this.freeTop = SLOTS;
    this.shadow.visible = true;
    this.shadow.alpha = 0.2;
    this.body.visible = true;
    this.heart.visible = true;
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
    const bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    const ink = dark ? SOLARIZED.base1 : SOLARIZED.base02;
    const g = this.paletteCanvas.getContext("2d")!;
    const ghosts = new Uint32Array(HEAD_TONES);
    for (let i = 0; i < COLORS; i++) {
      const t = Math.min(i, DEPTH_TONES - 1);
      let head = mix(SOLARIZED.cyan, ink, dark ? 0.05 * t : 0.16 - 0.04 * t);
      let neck = mix(SOLARIZED.cyan, ink, dark ? 0.12 + 0.05 * t : 0.5 - 0.06 * t);
      if (i === GOLD) [head, neck] = [SOLARIZED.yellow, mix(SOLARIZED.yellow, ink, 0.3)];
      if (i === ROSE) [head, neck] = [SOLARIZED.magenta, mix(SOLARIZED.magenta, ink, 0.3)];
      this.headColor[i] = head;
      this.neckColor[i] = neck;
      this.knotColor[i] = neck;
      if (i < HEAD_TONES) ghosts[i] = mix(head, bg, 0.45);
      g.fillStyle = `#${neck.toString(16).padStart(6, "0")}`;
      g.clearRect(i, 0, 1, ROWS);
      g.fillRect(i, 1, 1, ROWS - 2);
    }
    this.paletteTexture.source.update();
    this.atlas.paint(this.headColor, ghosts, dark ? SOLARIZED.base3 : SOLARIZED.base03);
    this.shadow.tint = dark ? 0x000000 : SOLARIZED.base01;
    this.body.tint = mix(SOLARIZED.cyan, ink, dark ? 0.2 : 0.6);
    this.heart.tint = mix(SOLARIZED.cyan, bg, 0.25);
    for (const t of this.tag) t.tint = bg;
    for (let s = 0; s < SLOTS; s++) {
      this.color[s] = 255;
      if (this.state[s] !== FREE) this.paint(s);
    }
  }

  private paint(s: number): void {
    const k = this.kind[s];
    const index = k === 1 ? GOLD : k === 2 ? ROSE : Math.min(DEPTH_TONES - 1, Math.max(0, this.depth[s] - 1));
    const look = index | (this.leaf[s] << 4);
    if (this.color[s] === look) return;
    this.color[s] = look;
    const core = this.core[s];
    core.texture = this.leaf[s] ? this.atlas.open[index] : this.tex.disc;
    core.anchor.set(0.5, this.leaf[s] ? HEAD.midY / HEAD.h : 0.5);
    core.tint = this.leaf[s] ? 0xffffff : this.knotColor[index];
    this.ghost[s].texture = this.atlas.ghost[index];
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
    this.core[s].visible = false;
    this.ghost[s].visible = false;
    this.crown[s].visible = false;
    this.positions.fill(0, s * RING * 2, (s + 1) * RING * 2);
    this.free[this.freeTop++] = s;
  }

  /** Matches the new tree against live nodes by key; unmatched nodes retract into their parent. */
  apply(buf: TreeBuf): void {
    const stamp = ++this.stamp;
    for (let i = 0; i < buf.count; i++) {
      const key = buf.key[i];
      const p = i === 0 ? -1 : this.slotOf[buf.parent[i]];
      if (i > 0 && p < 0) {
        this.slotOf[i] = -1;
        continue;
      }
      let s = this.lookup(key);
      if (s < 0 || this.seen[s] === stamp || this.state[s] !== LIVE) {
        if (this.freeTop === 0) {
          this.slotOf[i] = -1;
          continue;
        }
        s = this.free[--this.freeTop];
        this.state[s] = LIVE;
        this.key[s] = key;
        this.x[s] = p < 0 ? 0 : this.x[p];
        this.y[s] = p < 0 ? 0 : this.y[p];
        this.vx[s] = 0;
        this.vy[s] = 0;
        this.r[s] = i === 0 ? buf.radius[0] : 0;
        this.rv[s] = 0;
        this.tx[s] = 0;
        this.ty[s] = -1;
        this.phase[s] = Math.random() * TAU;
        this.blink[s] = 0.5 + Math.random() * VIEW.blinkEvery;
        this.color[s] = 255;
      }
      this.seen[s] = stamp;
      this.slotOf[i] = s;
      this.par[s] = p;
      this.depth[s] = Math.min(DEPTHS - 1, buf.depth[i]);
      this.leaf[s] = buf.kids[i] === 0 && i > 0 ? 1 : 0;
      this.kind[s] = buf.kind[i];
      this.gx[s] = buf.x[i];
      this.gy[s] = buf.y[i];
      this.dir[s] = buf.angle[i];
      this.restR[s] = buf.radius[i];
      this.thick[s] = buf.thick[i];
      this.many[s] = buf.times[i];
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
    this.tagCount = 0;
    this.endCount = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] === FREE) continue;
      this.order[this.bucket[this.depth[s]]++] = s;
      if (this.state[s] !== LIVE) continue;
      let h = this.key[s] & (TABLE - 1);
      while (this.table[h] !== 0) h = (h + 1) & (TABLE - 1);
      this.table[h] = s + 1;
      if (this.leaf[s]) this.ends[this.endCount++] = s;
      if (this.many[s] > 1 && this.tagCount < TAGS) {
        const t = this.tag[this.tagCount];
        const pill = this.pill[this.tagCount];
        const text = this.many[s] <= VIEW.maxNodes ? BADGES[this.many[s]] : badge(this.many[s]);
        if (t.text !== text) {
          t.text = text;
          pill.width = Math.max(36, 2 * t.width + 18);
          pill.pivot.x = pill.width / 2;
        }
        pill.tint = this.neckColor[this.color[s] & 15];
        this.tagSlot[this.tagCount++] = s;
      }
    }
    for (let i = this.tagCount; i < TAGS; i++) {
      this.tag[i].visible = false;
      this.pill[i].visible = false;
    }
    this.measure();
  }

  private measure(): void {
    let minX = -VIEW.bodyRadius * 2;
    let maxX = VIEW.bodyRadius * 2;
    let minY = -VIEW.bodyRadius;
    for (let s = 0; s < SLOTS; s++) {
      if (this.state[s] !== LIVE || this.par[s] < 0) continue;
      const r = this.restR[s] * (this.leaf[s] ? 1.6 : 1.2) + VIEW.wander * 2;
      minX = Math.min(minX, this.gx[s] - r);
      maxX = Math.max(maxX, this.gx[s] + r);
      minY = Math.min(minY, this.gy[s] - r);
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
    const pad = 28;
    const maxY = VIEW.bodyRadius * 1.5;
    const w = this.maxX - this.minX + pad * 2;
    const h = maxY - this.minY + pad * 2;
    this.goalS = Math.min(1.8, this.viewW / w, this.viewH / h);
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
      if (this.par[s] < 0) continue;
      const m = strength * 30 * Math.sin(this.phase[s] * 3) * (1 + 0.25 * Math.min(6, this.depth[s]));
      this.vx[s] += Math.cos(this.dir[s]) * m;
      this.vy[s] += Math.sin(this.dir[s]) * m;
    }
  }

  screenX(index: number): number {
    const s = this.slotOf[index];
    return s < 0 ? this.camX : this.camX + this.x[s] * this.camS;
  }

  screenY(index: number): number {
    const s = this.slotOf[index];
    return s < 0 ? this.camY : this.camY + this.y[s] * this.camS;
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
      this.popX[n] = this.camX + this.x[s] * this.camS;
      this.popY[n] = this.camY + this.y[s] * this.camS;
      this.popTint[n] = this.headColor[this.color[s] & 15];
      n++;
    }
    this.popCount = n;
  }

  private ribbon(s: number, x0: number, y0: number, ax: number, ay: number, bx: number, by: number, x1: number, y1: number, w0: number, w1: number, amp: number, wave: number): void {
    let at = s * RING * 2;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const u = 1 - t;
      const c0 = u * u * u;
      const c1 = 3 * u * u * t;
      const c2 = 3 * u * t * t;
      const c3 = t * t * t;
      let dx = u * u * (ax - x0) + 2 * u * t * (bx - ax) + t * t * (x1 - bx);
      let dy = u * u * (ay - y0) + 2 * u * t * (by - ay) + t * t * (y1 - by);
      const inv = 1 / (Math.sqrt(dx * dx + dy * dy) + 1e-6);
      dx *= inv;
      dy *= inv;
      const off = amp * Math.sin(Math.PI * t) * Math.sin(wave - t * 5.5);
      const x = c0 * x0 + c1 * ax + c2 * bx + c3 * x1 - dy * off;
      const y = c0 * y0 + c1 * ay + c2 * by + c3 * y1 + dx * off;
      const w = (w0 + (w1 - w0) * t) * 0.5;
      this.positions[at++] = x - dy * w;
      this.positions[at++] = y + dx * w;
      this.positions[at++] = x + dy * w;
      this.positions[at++] = y - dx * w;
    }
  }

  /** Pushes overlapping heads apart through their velocities. */
  private separate(step: number): void {
    for (let i = 0; i < this.endCount; i++) {
      const a = this.ends[i];
      if (this.state[a] !== LIVE) continue;
      for (let j = i + 1; j < this.endCount; j++) {
        const b = this.ends[j];
        if (this.state[b] !== LIVE) continue;
        const dx = this.x[b] - this.x[a];
        const dy = this.y[b] - this.y[a];
        const reach = (this.r[a] + this.r[b]) * 1.15;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2) + 1e-3;
        const push = (VIEW.spring * 6 * (reach - d) * step) / d;
        this.vx[a] -= dx * push;
        this.vy[a] -= dy * push;
        this.vx[b] += dx * push;
        this.vy[b] += dy * push;
      }
    }
  }

  private root(r: number, time: number): void {
    const beat = pulse(time);
    this.body.position.set(0, 0);
    this.body.scale.set((r * (1 + VIEW.beatAmp * beat)) / DISC);
    this.heart.scale.set((r * (0.34 + 0.1 * beat) * (1 - this.bareShown)) / DISC);
    this.heart.visible = this.bareShown < 0.97;
    this.shadow.position.set(0, r * 0.95);
    this.shadow.scale.set((r * 3.4) / 256, (r * 0.55) / 256);
    this.sleepy.visible = this.bareShown > 0.03;
    this.sleepy.scale.set((this.bareShown * r * 1.5) / 256);
  }

  update(dt: number, time: number, pointerX: number, pointerY: number): void {
    const step = Math.min(dt, 0.05);
    const cam = 1 - Math.exp(-dt * 7);
    this.camX += (this.goalX - this.camX) * cam;
    this.camY += (this.goalY - this.camY) * cam;
    this.camS += (this.goalS - this.camS) * cam;
    this.scene.position.set(this.camX, this.camY);
    this.scene.scale.set(this.camS);
    const px = (pointerX - this.camX) / this.camS;
    const py = (pointerY - this.camY) / this.camS;
    const k = VIEW.spring;
    const damp = 1.4 * Math.sqrt(k);
    this.bareShown += (this.bare - this.bareShown) * (1 - Math.exp(-dt * 9));
    const wave = time * VIEW.waveHz * TAU;
    this.separate(step);

    for (let n = 0; n < this.orderCount; n++) {
      const s = this.order[n];
      if (this.state[s] === FREE) continue;
      const p = this.par[s];
      if (p >= 0 && this.state[p] === FREE) {
        this.release(s);
        continue;
      }
      const dying = this.state[s] === DYING;
      const kr = dying ? k * 5 : k * 2;
      this.rv[s] += (-(dying ? 2 : 1.3) * Math.sqrt(kr) * this.rv[s] - kr * (this.r[s] - this.restR[s])) * step;
      this.r[s] += this.rv[s] * step;
      if (dying && this.r[s] < 0.4) {
        this.release(s);
        continue;
      }
      if (p < 0) {
        this.x[s] = 0;
        this.y[s] = 0;
        this.root(Math.max(0, this.r[s]), time);
        continue;
      }
      const d = this.depth[s];
      const ph = this.phase[s];
      const ux = Math.sin(this.dir[s]);
      const uy = -Math.cos(this.dir[s]);
      let gx = this.x[p];
      let gy = this.y[p];
      if (!dying) {
        const amp = VIEW.wander * (0.6 + 0.25 * Math.min(5, d));
        const sway = amp * (Math.sin(time * (0.9 + 0.08 * (ph % 3)) + ph) + 0.45 * Math.sin(time * 2.1 + 2 * ph));
        const bob = amp * 0.35 * Math.sin(time * 1.6 + 3 * ph);
        gx = this.gx[s] + (this.x[p] - this.gx[p]) * INHERIT - uy * sway + ux * bob;
        gy = this.gy[s] + (this.y[p] - this.gy[p]) * INHERIT + ux * sway + uy * bob;
        if (this.leaf[s]) {
          const dx = px - this.x[s];
          const dy = py - this.y[s];
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < VIEW.curiosity) {
            const pull = 0.22 * (1 - dist / VIEW.curiosity);
            gx += dx * pull;
            gy += dy * pull;
          }
        }
      }
      this.vx[s] += (k * (gx - this.x[s]) - damp * this.vx[s]) * step;
      this.vy[s] += (k * (gy - this.y[s]) - damp * this.vy[s]) * step;
      const x = (this.x[s] += this.vx[s] * step);
      const y = (this.y[s] += this.vy[s] * step);

      const x0 = this.x[p];
      const y0 = this.y[p];
      const len = Math.sqrt((x - x0) * (x - x0) + (y - y0) * (y - y0)) + 1e-6;
      const fromRoot = this.par[p] < 0;
      const t0x = fromRoot ? (x - x0) / len : this.tx[p];
      const t0y = fromRoot ? (y - y0) / len : this.ty[p];
      const ax = x0 + t0x * len * 0.4;
      const ay = y0 + t0y * len * 0.4;
      let ex = x - ax;
      let ey = y - ay;
      const el = Math.sqrt(ex * ex + ey * ey) + 1e-6;
      ex /= el;
      ey /= el;
      this.tx[s] = ex;
      this.ty[s] = ey;
      const r = Math.max(0, this.r[s]);
      const grown = this.restR[s] > 0 ? Math.min(1, r / this.restR[s]) : Math.min(1, r / VIEW.knotRadius);
      const w0 = this.thick[s] * grown;
      const amp = Math.min(VIEW.waveAmp, len * 0.05) * grown;
      this.ribbon(s, x0, y0, ax, ay, x - ex * len * 0.3, y - ey * len * 0.3, x, y, w0, w0 * 0.75, amp, wave - d * 0.9 + ph);

      const beat = 1 + VIEW.beatAmp * pulse(time - d * VIEW.beatLag);
      const core = this.core[s];
      const crown = this.crown[s];
      const ghost = this.ghost[s];
      core.visible = r > 0.3;
      core.position.set(x, y);
      crown.visible = this.kind[s] !== 0 && core.visible;
      if (!this.leaf[s]) {
        core.rotation = 0;
        core.scale.set((r * beat) / DISC);
        ghost.visible = false;
        if (crown.visible) {
          crown.position.set(x + ex * r * 1.1, y + ey * r * 1.1);
          crown.rotation = Math.atan2(ex, -ey);
          crown.scale.set((r * 2) / 128);
        }
        continue;
      }
      let aim = Math.atan2(ex, -ey);
      let lag = this.dir[s] - aim;
      lag -= TAU * Math.round(lag / TAU);
      aim += lag * 0.35;
      const dx = px - x;
      const dy = py - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < VIEW.curiosity) {
        let turn = Math.atan2(dx, -dy) - aim;
        turn -= TAU * Math.round(turn / TAU);
        aim += turn * 0.7 * (1 - dist / VIEW.curiosity) * Math.min(1, dist / (r * 2 + 1e-3));
      }
      const sc = (r * beat) / HEAD.unit;
      this.blink[s] -= step;
      if (this.blink[s] < -0.13) this.blink[s] = VIEW.blinkEvery * (0.5 + Math.random());
      const tone = this.color[s] & 15;
      core.texture = this.blink[s] < 0 ? this.atlas.closed[tone] : this.atlas.open[tone];
      core.rotation = aim;
      core.scale.set(sc);
      const hx = Math.sin(aim);
      const hy = -Math.cos(aim);
      ghost.visible = this.many[s] > 1 && core.visible;
      if (ghost.visible) {
        ghost.position.set(x - hx * r * 0.75, y - hy * r * 0.75);
        ghost.rotation = aim;
        ghost.scale.set(sc * 0.88);
      }
      if (crown.visible) {
        const ly = (HEAD.midY - HEAD.tipY) * sc;
        crown.position.set(x + hx * ly, y + hy * ly);
        crown.rotation = aim;
        crown.scale.set((r * 1.2) / 128);
      }
    }
    this.geometry.buffers[0].update();
    for (let i = 0; i < this.tagCount; i++) {
      const s = this.tagSlot[i];
      const t = this.tag[i];
      const pill = this.pill[i];
      t.visible = pill.visible = this.state[s] === LIVE && this.r[s] > 1;
      if (!t.visible) continue;
      const off = this.leaf[s] ? this.r[s] * 0.8 * this.camS : 0;
      const sx = this.camX + this.x[s] * this.camS + off + (off > 0 ? pill.width / 4 - 4 : 0);
      const sy = this.camY + this.y[s] * this.camS - off;
      t.position.set(sx, sy);
      pill.position.set(sx, sy);
    }
  }
}
