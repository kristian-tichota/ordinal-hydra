import type { X } from "../../math/extended";
import { LANDMARKS, cells, placeOn } from "./model";

/** Maps tape ranks to dial angles: uniform, or magnified near the head by a tanh lens. */
export class DialMap {
  private n = 2;
  private c = 1;
  private k = 1;
  private w = 1;
  private h = 0;
  private start = 0;

  /** Sets the map: span in radians, head rank h, lens strength 0–1 toward k radians per entry, and whether the head sits at angle top. */
  set(n: number, span: number, h: number, lens: number, k: number, w: number, from: number, pinHead: boolean): void {
    this.n = Math.max(2, n);
    this.w = w;
    this.h = h;
    const last = this.n - 1;
    const even = span / last;
    const want = even + lens * Math.max(0, k - even);
    const t = Math.tanh((last - h) / w) + Math.tanh(h / w);
    const rest = last - w * t;
    this.c = rest > 0.5 && want > even ? Math.max(0, (span - want * w * t) / rest) : even;
    this.k = this.c === even ? even : want;
    this.start = from;
    if (pinHead) this.start = from - this.offset(h);
  }

  private offset(r: number): number {
    return this.c * r + (this.k - this.c) * this.w * (Math.tanh((r - this.h) / this.w) + Math.tanh(this.h / this.w));
  }

  angle(r: number): number {
    return this.start + this.offset(r);
  }

  /** Radians per entry at rank r. */
  slope(r: number): number {
    const ch = Math.cosh((r - this.h) / this.w);
    return this.c + (this.k - this.c) / (ch * ch);
  }

  /** True while the lens magnifies. */
  get lensed(): boolean {
    return this.k > this.c * 1.01;
  }
}

/** Per-tape tick data: each entry's cell count, its rank gap to the nearest entry of at most as many cells, and landmark places. */
export class TapeMarks {
  entries: readonly X[] | null = null;
  n = 0;
  level = new Uint8Array(0);
  gap = new Float32Array(0);
  /** Entries by gap, widest first. */
  order = new Int32Array(0);
  readonly places = new Float64Array(LANDMARKS.length);

  /** Rebuilds when the tape changes; returns true when it did. */
  load(entries: readonly X[]): boolean {
    if (entries === this.entries) return false;
    this.entries = entries;
    const n = entries.length;
    this.n = n;
    this.level = new Uint8Array(n);
    this.gap = new Float32Array(n).fill(n);
    let top = 1;
    for (let j = 0; j < n; j++) {
      const z = Math.min(255, cells(entries[j]));
      this.level[j] = z;
      if (z > top) top = z;
    }
    for (let z = 1; z <= top; z++) {
      let last = -1;
      for (let j = 0; j < n; j++) {
        if (this.level[j] > z) continue;
        if (this.level[j] === z && last >= 0) this.gap[j] = j - last;
        last = j;
      }
      last = -1;
      for (let j = n - 1; j >= 0; j--) {
        if (this.level[j] > z) continue;
        if (this.level[j] === z && last >= 0) this.gap[j] = Math.min(this.gap[j], last - j);
        last = j;
      }
    }
    const idx = new Int32Array(n);
    for (let j = 0; j < n; j++) idx[j] = j;
    idx.sort((a, b) => this.gap[b] - this.gap[a] || this.level[a] - this.level[b]);
    this.order = idx;
    for (let i = 0; i < LANDMARKS.length; i++) this.places[i] = placeOn(entries, LANDMARKS[i].term);
    return true;
  }
}
