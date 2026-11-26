import { Mesh, MeshGeometry, Texture } from "pixi.js";
import { VIEW } from "../config";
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
const TAU = Math.PI * 2;
const WAVE_LAG = 0.9;
const WAVE_SPAN = 5.5;
const TAPER = 0.75;
const LENS_BOW = 1.35;
const LENS_GAP = 2.4;
const LENS_WIDTH = 0.55;
const LENS_ALPHA = 0.7;
const LENS_FLOATS = FLOATS * 2;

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

function ribbonIndices(blocks: number): Uint32Array {
  const indices = new Uint32Array(blocks * INDICES);
  for (let s = 0; s < blocks; s++) {
    for (let i = 0; i < SEG; i++) {
      const v = s * VERTS + i * 2;
      indices.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], (s * SEG + i) * 6);
    }
  }
  return indices;
}

function fillUv(uvs: Float32Array, at: number, verts: number, tone: number, alpha: number): void {
  const u = (tone * ALPHA_STEPS + 0.5 + Math.max(0, Math.min(1, alpha)) * (ALPHA_STEPS - 2)) / STRIP_W;
  for (let i = 0; i < verts; i++) {
    uvs[at + i * 2] = u;
    uvs[at + i * 2 + 1] = i % 2 === 0 ? EDGE : 1 - EDGE;
  }
}

/** Tapered cubic ribbons from every node to its parent, drawn as one mesh; a neck standing for two or three copies adds lens strands that bow out beside it. */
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
  private readonly lensAlpha = new Float32Array(SLOTS);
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
    this.geometry = new MeshGeometry({ positions: this.positions, uvs: this.uvs, indices: ribbonIndices(SLOTS) });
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
    if (this.strands[s] > 0) this.writeLensUv(s, tone, this.lensAlpha[s]);
  }

  private writeUv(s: number, tone: number, alpha: number): void {
    fillUv(this.uvs, s * FLOATS, VERTS, tone, alpha);
    this.uvsDirty = true;
  }

  private writeLensUv(s: number, tone: number, alpha: number): void {
    fillUv(this.lensUvs, s * LENS_FLOATS, VERTS * 2, tone, alpha);
    this.lensUvsDirty = true;
  }

  clear(s: number): void {
    this.positions.fill(0, s * FLOATS, (s + 1) * FLOATS);
    this.alpha[s] = 1;
    this.setStrands(s, 0);
  }

  /** Collapses the lens strands of s past count. */
  private setStrands(s: number, count: number): void {
    if (this.strands[s] === count) return;
    if (count < this.strands[s]) this.lensPositions.fill(0, s * LENS_FLOATS + count * FLOATS, (s + 1) * LENS_FLOATS);
    this.strands[s] = count;
    this.lensAlpha[s] = -1;
  }

  /** Bends every neck toward its node and stores the end tangent for the heads. */
  draw(slots: Slots, time: number, scale: number, widthScale = 1, waveAmpScale = 1, sag = 0): void {
    const { state, parent, x, y, tangentX, tangentY, radius, restRadius } = slots;
    const wave = time * VIEW.waveHz * TAU;
    const pixel = 1 / (Math.max(0.05, scale) * Math.min(globalThis.devicePixelRatio || 1, 2));
    for (let n = 0; n < slots.orderCount; n++) {
      const s = slots.order[n];
      const p = parent[s];
      if (state[s] === FREE || p < 0) continue;
      const cut = slots.falling[s] === 1 && slots.falling[p] === 0;
      const x0 = cut ? slots.fallX[s] : x[p];
      const y0 = cut ? slots.fallY[s] : y[p];
      const x1 = x[s];
      const y1 = y[s];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const fromRoot = parent[p] < 0 || cut;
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
      const wRaw = slots.thickness[s] * grown * widthScale;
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
      const count = k >= 2 && k <= VIEW.lensCopies ? Math.round(k) - 1 : 0;
      this.setStrands(s, count);
      if (count === 0) continue;
      const fade = nextAlpha * LENS_ALPHA;
      if (Math.abs(fade - this.lensAlpha[s]) > 0.015) {
        this.lensAlpha[s] = fade;
        this.writeLensUv(s, this.tone[s], fade);
      }
      const lw = Math.max(pixel, w0 * LENS_WIDTH, grown);
      const bow = (w0 * 0.9 + LENS_GAP * grown) * LENS_BOW;
      const nx = -dy / len;
      const ny = dx / len;
      for (let j = 0; j < count; j++) {
        const o = j === 0 ? bow : -bow;
        this.ribbon(this.lensPositions, s * LENS_FLOATS + j * FLOATS, x0, y0, ax + nx * o, ay + ny * o, bx + nx * o, by + ny * o, x1, y1, lw, lw, amp, swing);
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
