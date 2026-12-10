import { Mesh, MeshGeometry, Texture } from "pixi.js";
import { VIEW } from "../config";
import { TAU, clamp01 } from "./num";
import { BENDS, type Figure } from "./muster";
import { TONES } from "./palette";
import { DYING, FREE, SLOTS, Slots } from "./slots";

const SEG = 12;
const VERTS = (SEG + 1) * 2;
const FLOATS = VERTS * 2;
const INDICES = SEG * 6;
const ROWS = 8;
const ALPHA_STEPS = 16;
const STRIP_W = TONES * ALPHA_STEPS;
const EDGE = 0.5 / ROWS;
const WAVE_LAG = 0.9;
const WAVE_SPAN = 5.5;
const TAPER = 0.75;
const LENS_BOW = 1.35;
const LENS_GAP = 2.4;
const LENS_WIDTH = 0.55;
const LENS_ALPHA = 0.7;
const LENS_FLOATS = FLOATS * 2;
const LENS_OPEN_S = 0.35;
const LENS_DROP_S = 0.6;
const LENS_DROP_G = 240;
const LENS_DRIFT = 26;

const T = new Float64Array(SEG + 1);
const C0 = new Float64Array(SEG + 1);
const C1 = new Float64Array(SEG + 1);
const C2 = new Float64Array(SEG + 1);
const C3 = new Float64Array(SEG + 1);
const D0 = new Float64Array(SEG + 1);
const D1 = new Float64Array(SEG + 1);
const D2 = new Float64Array(SEG + 1);
const ARCH = new Float64Array(SEG + 1);
const TRAIL = new Float64Array(SEG + 1);
for (let i = 0; i <= SEG; i++) {
  const t = i / SEG;
  const u = 1 - t;
  T[i] = t;
  C0[i] = u * u * u;
  C1[i] = 3 * u * u * t;
  C2[i] = 3 * u * t * t;
  C3[i] = t * t * t;
  D0[i] = u * u;
  D1[i] = 2 * u * t;
  D2[i] = t * t;
  ARCH[i] = Math.sin(Math.PI * t);
  TRAIL[i] = t * WAVE_SPAN;
}

/** Writes the triangles of ribbon block s at draw place k. */
function writeBlock(indices: Uint32Array, k: number, s: number): void {
  for (let i = 0, at = k * INDICES; i < SEG; i++, at += 6) {
    const v = s * VERTS + i * 2;
    indices[at] = v;
    indices[at + 1] = v + 1;
    indices[at + 2] = v + 2;
    indices[at + 3] = v + 1;
    indices[at + 4] = v + 3;
    indices[at + 5] = v + 2;
  }
}

function ribbonIndices(blocks: number): Uint32Array {
  const indices = new Uint32Array(blocks * INDICES);
  for (let s = 0; s < blocks; s++) writeBlock(indices, s, s);
  return indices;
}

function fillUv(uvs: Float32Array, at: number, verts: number, tone: number, alpha: number): void {
  const u = (tone * ALPHA_STEPS + 0.5 + clamp01(alpha) * (ALPHA_STEPS - 2)) / STRIP_W;
  for (let i = 0; i < verts; i++) {
    uvs[at + i * 2] = u;
    uvs[at + i * 2 + 1] = i % 2 === 0 ? EDGE : 1 - EDGE;
  }
}

/** Tapered ribbons from every node to its parent in one mesh, with lens strands. */
export class Necks {
  readonly mesh: Mesh;
  readonly lens: Mesh;
  private readonly positions = new Float32Array(SLOTS * FLOATS);
  private readonly uvs = new Float32Array(SLOTS * FLOATS);
  private readonly lensPositions = new Float32Array(SLOTS * LENS_FLOATS);
  private readonly lensUvs = new Float32Array(SLOTS * LENS_FLOATS);
  private readonly tone = new Uint8Array(SLOTS);
  private readonly alpha = new Float32Array(SLOTS).fill(1);
  private readonly strands = new Uint8Array(SLOTS);
  /** The slot whose neck is drawn at each place, deeper queue places first. */
  private readonly drawn = new Int16Array(SLOTS);
  private readonly indices = ribbonIndices(SLOTS);
  /** Per strand: how far it opened, seconds since it dropped off, and its alpha. */
  private readonly lensOpen = new Float32Array(SLOTS * 2);
  private readonly lensDrop = new Float32Array(SLOTS * 2).fill(-1);
  private readonly lensAlpha = new Float32Array(SLOTS * 2);
  private readonly geometry: MeshGeometry;
  private readonly lensGeometry: MeshGeometry;
  private readonly strip = document.createElement("canvas");
  private readonly texture: Texture;
  private uvsDirty = false;
  private lensUvsDirty = false;

  constructor() {
    this.strip.width = STRIP_W;
    this.strip.height = ROWS;
    this.texture = Texture.from(this.strip);
    this.texture.source.scaleMode = "linear";
    for (let s = 0; s < SLOTS; s++) this.drawn[s] = s;
    this.geometry = new MeshGeometry({ positions: this.positions, uvs: this.uvs, indices: this.indices });
    this.mesh = new Mesh({ geometry: this.geometry, texture: this.texture });
    this.lensGeometry = new MeshGeometry({ positions: this.lensPositions, uvs: this.lensUvs, indices: ribbonIndices(SLOTS * 2) });
    this.lens = new Mesh({ geometry: this.lensGeometry, texture: this.texture });
  }

  /** Paints alpha-ramped columns per tone, transparent at top and bottom rows. */
  setColors(neck: ArrayLike<number>): void {
    const g = this.strip.getContext("2d")!;
    g.clearRect(0, 0, STRIP_W, ROWS);
    for (let i = 0; i < TONES; i++) {
      const c = neck[i];
      const r = (c >> 16) & 255;
      const gr = (c >> 8) & 255;
      const b = c & 255;
      for (let a = 0; a < ALPHA_STEPS; a++) {
        const op = Math.min(1, a / (ALPHA_STEPS - 2));
        g.fillStyle = `rgba(${r},${gr},${b},${op})`;
        g.fillRect(i * ALPHA_STEPS + a, 1, 1, ROWS - 2);
      }
    }
    this.texture.source.update();
  }

  setTone(s: number, tone: number): void {
    this.tone[s] = tone;
    this.writeUv(s, tone, this.alpha[s]);
    for (let b = s * 2; b < s * 2 + 2; b++) if (this.lensOpen[b] > 0) this.writeLensUv(b, tone, this.lensAlpha[b]);
  }

  private writeUv(s: number, tone: number, alpha: number): void {
    fillUv(this.uvs, s * FLOATS, VERTS, tone, alpha);
    this.uvsDirty = true;
  }

  private writeLensUv(b: number, tone: number, alpha: number): void {
    fillUv(this.lensUvs, b * FLOATS, VERTS, tone, alpha);
    this.lensUvsDirty = true;
  }

  clear(s: number): void {
    this.positions.fill(0, s * FLOATS, (s + 1) * FLOATS);
    this.alpha[s] = 1;
    this.strands[s] = 0;
    for (let b = s * 2; b < s * 2 + 2; b++) this.dropStrand(b);
  }

  /** Draws the necks of receding copies beneath the others, deeper queue places lowest. */
  order(slots: Slots): void {
    const { state, recede } = slots;
    let k = 0;
    let moved = false;
    for (let u = slots.maxRecede; u >= 0; u--) {
      for (let s = 0; s < SLOTS; s++) {
        if ((state[s] === FREE ? 0 : recede[s]) !== u) continue;
        if (this.drawn[k] !== s) {
          this.drawn[k] = s;
          writeBlock(this.indices, k, s);
          moved = true;
        }
        k++;
      }
    }
    if (moved) this.geometry.indexBuffer.update();
  }

  /** Removes strand block b at once. */
  private dropStrand(b: number): void {
    this.lensPositions.fill(0, b * FLOATS, (b + 1) * FLOATS);
    this.lensOpen[b] = 0;
    this.lensDrop[b] = -1;
    this.lensAlpha[b] = -1;
  }

  /** Writes the drawn neck of slot s into figure node i in screen pixels. */
  pose(s: number, fig: Figure, i: number, cx: number, cy: number, scale: number, colors: ArrayLike<number>): void {
    let mean = 0;
    for (let k = 0; k < BENDS; k++) {
      const v = Math.round((k * SEG) / (BENDS - 1)) * 4;
      const pos = this.positions;
      const at = s * FLOATS + v;
      const w = Math.hypot(pos[at] - pos[at + 2], pos[at + 1] - pos[at + 3]) * scale;
      mean += w / BENDS;
      fig.bend(i, k, cx + ((pos[at] + pos[at + 2]) / 2) * scale, cy + ((pos[at + 1] + pos[at + 3]) / 2) * scale, w);
      for (let j = 0; j < 2; j++) {
        const b = s * 2 + j;
        const lens = this.lensPositions;
        const la = b * FLOATS + v;
        if (this.lensOpen[b] <= 0 || this.lensAlpha[b] <= 0.01) continue;
        fig.strand(i, j, k, cx + ((lens[la] + lens[la + 2]) / 2) * scale, cy + ((lens[la + 1] + lens[la + 3]) / 2) * scale, Math.hypot(lens[la] - lens[la + 2], lens[la + 1] - lens[la + 3]) * scale, this.lensAlpha[b]);
      }
    }
    fig.width[i] = mean;
    fig.tint[i] = colors[this.tone[s]];
    fig.alpha[i] = this.alpha[s];
  }

  /** Bends every neck toward its node and stores the end tangent for the heads. */
  draw(slots: Slots, time: number, scale: number, widthScale = 1, waveAmpScale = 1, sag = 0, step = 0): void {
    const { state, parent, x, y, tangentX, tangentY, radius, restRadius } = slots;
    const wave = time * VIEW.waveHz * TAU;
    const pixel = 1 / (Math.max(0.05, scale) * Math.min(globalThis.devicePixelRatio || 1, 2));
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      const p = parent[s];
      if (state[s] === FREE || p < 0) continue;
      const x0 = x[p];
      const y0 = y[p];
      const x1 = x[s];
      const y1 = y[s];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const fromRoot = parent[p] < 0;
      const t0x = fromRoot ? dx / len : tangentX[p];
      const t0y = fromRoot ? dy / len : tangentY[p];
      const arch = sag * Math.abs(dx);
      const ax = x0 + t0x * len * 0.4;
      const ay = y0 + t0y * len * 0.4 - arch * 0.25;
      let ex = x1 - ax;
      let ey = y1 - ay;
      const el = Math.sqrt(ex * ex + ey * ey) + 1e-6;
      if (len > 1e-3 && el > 1e-3) {
        ex /= el;
        ey /= el;
        tangentX[s] = ex;
        tangentY[s] = ey;
      } else {
        ex = tangentX[s];
        ey = tangentY[s];
      }
      const bx = x1 - ex * len * 0.3 - Math.sign(dx) * arch * 0.22;
      const by = y1 - ey * len * 0.3 - arch * 0.36;
      const r = Math.max(0, radius[s]);
      const dying = state[s] === DYING;
      const grown = Math.min(1, r / (restRadius[s] > 0 ? restRadius[s] : dying ? slots.deathRadius[s] : VIEW.knotRadius));
      const wRaw = slots.width[s] * (dying || !slots.smooth ? grown : 1) * widthScale;
      const w0 = Math.max(wRaw, pixel);
      const thin = w0 > 0 ? wRaw / w0 : 0;
      const nextAlpha = dying ? grown * thin : thin;
      if (Math.abs(nextAlpha - this.alpha[s]) > 0.015 || (nextAlpha === 1 && this.alpha[s] !== 1)) {
        this.alpha[s] = nextAlpha;
        this.writeUv(s, this.tone[s], nextAlpha);
      }
      const amp = Math.min(VIEW.waveAmp, len * 0.05) * grown * waveAmpScale;
      const swing = wave - slots.depth[s] * WAVE_LAG + slots.phase[s];
      this.ribbon(this.positions, s * FLOATS, x0, y0, ax, ay, bx, by, x1, y1, w0, Math.max(pixel, w0 * TAPER), amp, swing);
      const k = slots.copies[s];
      this.strands[s] = k >= 2 && k <= VIEW.lensCopies ? Math.round(k) - 1 : k > VIEW.lensCopies && slots.stub[s] ? 2 : 0;
      if (this.strands[s] === 0 && this.lensOpen[s * 2] === 0 && this.lensOpen[s * 2 + 1] === 0) continue;
      const lw = Math.max(pixel, w0 * LENS_WIDTH, grown);
      const bow = (w0 * 0.9 + LENS_GAP * grown) * LENS_BOW;
      const nx = -dy / len;
      const ny = dx / len;
      for (let j = 0; j < 2; j++) {
        const b = s * 2 + j;
        const side = j === 0 ? 1 : -1;
        let fade = nextAlpha * LENS_ALPHA;
        let ox = 0;
        let oy = 0;
        if (j < this.strands[s]) {
          this.lensDrop[b] = -1;
          this.lensOpen[b] = Math.min(1, this.lensOpen[b] + step / LENS_OPEN_S);
        } else if (this.lensOpen[b] > 0) {
          const t = (this.lensDrop[b] = Math.max(0, this.lensDrop[b]) + step);
          if (t >= LENS_DROP_S) {
            this.dropStrand(b);
            continue;
          }
          fade *= 1 - t / LENS_DROP_S;
          ox = side * nx * LENS_DRIFT * t;
          oy = side * ny * LENS_DRIFT * t + 0.5 * LENS_DROP_G * t * t;
        } else continue;
        const u = this.lensOpen[b];
        const o = side * bow * u * u * (3 - 2 * u);
        if (Math.abs(fade - this.lensAlpha[b]) > 0.015) {
          this.lensAlpha[b] = fade;
          this.writeLensUv(b, this.tone[s], fade);
        }
        this.ribbon(this.lensPositions, b * FLOATS, x0 + ox, y0 + oy, ax + nx * o + ox, ay + ny * o + oy, bx + nx * o + ox, by + ny * o + oy, x1 + ox, y1 + oy, lw, lw, amp, swing);
      }
    }
    this.commitTones();
  }

  /** Uploads the tones set since the last commit. */
  commitTones(): void {
    if (this.uvsDirty) {
      this.uvsDirty = false;
      this.geometry.buffers[1].update();
    }
    if (this.lensUvsDirty) {
      this.lensUvsDirty = false;
      this.lensGeometry.buffers[1].update();
    }
  }

  /** Uploads the necks of the first extent slots and draws only those. */
  upload(extent: number): void {
    this.geometry.buffers[0].update(extent * FLOATS * Float32Array.BYTES_PER_ELEMENT);
    this.geometry.indexCount = Math.max(1, extent) * INDICES;
    this.lensGeometry.buffers[0].update(extent * LENS_FLOATS * Float32Array.BYTES_PER_ELEMENT);
    this.lensGeometry.indexCount = Math.max(1, extent) * 2 * INDICES;
  }

  private ribbon(pos: Float32Array, at: number, x0: number, y0: number, ax: number, ay: number, bx: number, by: number, x1: number, y1: number, w0: number, w1: number, amp: number, swing: number): void {
    const dax = ax - x0;
    const day = ay - y0;
    const dbx = bx - ax;
    const dby = by - ay;
    const d1x = x1 - bx;
    const d1y = y1 - by;
    const dw = w1 - w0;
    for (let i = 0; i <= SEG; i++) {
      let dx = D0[i] * dax + D1[i] * dbx + D2[i] * d1x;
      let dy = D0[i] * day + D1[i] * dby + D2[i] * d1y;
      const inv = 1 / (Math.sqrt(dx * dx + dy * dy) + 1e-6);
      dx *= inv;
      dy *= inv;
      const off = amp * ARCH[i] * Math.sin(swing - TRAIL[i]);
      const cx = C0[i] * x0 + C1[i] * ax + C2[i] * bx + C3[i] * x1 - dy * off;
      const cy = C0[i] * y0 + C1[i] * ay + C2[i] * by + C3[i] * y1 + dx * off;
      const w = (w0 + dw * T[i]) * 0.5;
      pos[at++] = cx - dy * w;
      pos[at++] = cy + dx * w;
      pos[at++] = cx + dy * w;
      pos[at++] = cy - dx * w;
    }
  }
}
