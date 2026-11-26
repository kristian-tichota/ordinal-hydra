import { BitmapText, Container, NineSliceSprite } from "pixi.js";
import { VIEW } from "../config";
import type { Camera } from "./camera";
import { LIVE, SLOTS, Slots } from "./slots";
import { PILL_RADIUS, type Textures } from "./textures";

const TAGS = 40;
const PILL_SCALE = 0.5;
const MIN_WIDTH = 36;
const BUMP_S = 0.32;
const BUMP_SCALE = 0.45;
const SMALL = Array.from({ length: VIEW.maxNodes + 1 }, (_, n) => `×${n}`);

/** Formats a copy count as ×n, or as ×m.de from 10^4 on. */
function label(n: number): string {
  if (n <= VIEW.maxNodes) return SMALL[n];
  if (!Number.isFinite(n)) return "×∞";
  const e = Math.floor(Math.log10(n));
  return n < 1e4 ? `×${Math.round(n)}` : `×${(n / 10 ** e).toFixed(1)}e${e}`;
}

/** Pill-shaped ×n labels beside folded nodes, in screen space. */
export class Badges {
  readonly layer = new Container();
  private readonly pills: NineSliceSprite[] = [];
  private readonly texts: BitmapText[] = [];
  private readonly slot = new Int16Array(TAGS);
  private readonly nudge = new Float64Array(TAGS);
  private readonly shown = new Float64Array(TAGS);
  /** Per slot: the last labeled count and key, and the pulse left after the count fell. */
  private readonly last = new Float64Array(SLOTS);
  private readonly lastKey = new Int32Array(SLOTS);
  private readonly bump = new Float32Array(SLOTS);
  private count = 0;

  constructor(tex: Textures) {
    for (let i = 0; i < TAGS; i++) {
      const pill = new NineSliceSprite({ texture: tex.pill, leftWidth: PILL_RADIUS, rightWidth: PILL_RADIUS, topHeight: PILL_RADIUS, bottomHeight: PILL_RADIUS });
      pill.pivot.set(0, PILL_RADIUS);
      pill.scale.set(PILL_SCALE);
      const text = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 11, fontWeight: "700", fill: 0xffffff } });
      text.anchor.set(0.5);
      pill.visible = false;
      text.visible = false;
      this.layer.addChild(pill, text);
      this.pills.push(pill);
      this.texts.push(text);
    }
  }

  setTheme(bg: number): void {
    for (const t of this.texts) t.tint = bg;
  }

  /** Labels the first live slots, stubs excepted, that stand for more copies than lens strands show. */
  assign(slots: Slots, neck: ArrayLike<number>): void {
    this.count = 0;
    for (let s = 0; s < SLOTS && this.count < TAGS; s++) {
      if (slots.state[s] !== LIVE || slots.copies[s] <= VIEW.lensCopies || slots.stub[s]) continue;
      if (this.lastKey[s] === slots.key[s] && slots.copies[s] < this.last[s]) this.bump[s] = 1;
      this.last[s] = slots.copies[s];
      this.lastKey[s] = slots.key[s];
      const i = this.count++;
      const text = this.texts[i];
      const pill = this.pills[i];
      if (this.shown[i] !== slots.copies[s]) {
        this.shown[i] = slots.copies[s];
        const next = label(slots.copies[s]);
        if (text.text !== next) {
          text.text = next;
          pill.width = Math.max(MIN_WIDTH, 2 * text.width + 18);
          pill.pivot.x = pill.width / 2;
          this.nudge[i] = pill.width / 4 - 4;
        }
      }
      pill.tint = neck[slots.look[s] & 15];
      this.slot[i] = s;
    }
    for (let i = this.count; i < TAGS; i++) {
      this.texts[i].visible = false;
      this.pills[i].visible = false;
    }
  }

  /** Follows each labeled node; head labels sit at the upper right of the head; a label whose count fell swells once. */
  place(slots: Slots, camera: Camera, step = 0): void {
    for (let i = 0; i < this.count; i++) {
      const s = this.slot[i];
      const bump = this.bump[s];
      if (bump > 0) this.bump[s] = Math.max(0, bump - step / BUMP_S);
      const swell = 1 + BUMP_SCALE * Math.sin(Math.PI * bump);
      const text = this.texts[i];
      const pill = this.pills[i];
      const g = slots.state[s] === LIVE ? Math.min(1, slots.radius[s] / Math.max(1, slots.restRadius[s])) : 0;
      text.visible = pill.visible = g > 0.15;
      if (!text.visible) continue;
      const k = Math.min(1, (g - 0.15) / 0.55);
      const ease = k * k * (3 - 2 * k);
      const off = slots.leaf[s] ? slots.radius[s] * 0.8 * camera.scale : 0;
      const sx = camera.x + slots.x[s] * camera.scale + off + (off > 0 ? this.nudge[i] * ease : 0);
      const sy = camera.y + slots.y[s] * camera.scale - off;
      text.position.set(sx, sy);
      pill.position.set(sx, sy);
      text.scale.set(ease * swell);
      pill.scale.set(PILL_SCALE * ease * swell);
      text.alpha = pill.alpha = ease;
    }
  }
}
