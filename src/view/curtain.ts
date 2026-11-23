import { Container, Graphics } from "pixi.js";
import { SOLARIZED } from "../config";

const RADIUS = 20;
const DIM = 0.3;
const DIM_DARK = 0.5;

/** The open overlay drawn on the stage: a dim over the game and its interface, and an opaque card below the overlay's own hydras. */
export class Curtain {
  readonly layer = new Container();
  private readonly card = new Graphics();
  private dark = false;
  private key = "";

  constructor() {
    this.layer.addChild(this.card);
    this.layer.visible = false;
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.key = "";
  }

  /** Draws the card at a screen rectangle, or hides it for null. */
  set(r: { x: number; y: number; w: number; h: number } | null): void {
    this.layer.visible = r !== null;
    if (!r) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const key = `${r.x}|${r.y}|${r.w}|${r.h}|${w}|${h}|${this.dark ? 1 : 0}`;
    if (key === this.key) return;
    this.key = key;
    this.card.clear();
    this.card.rect(0, 0, w, h).fill({ color: this.dark ? 0x000000 : SOLARIZED.base03, alpha: this.dark ? DIM_DARK : DIM });
    this.card.roundRect(r.x, r.y, r.w, r.h, RADIUS).fill(this.dark ? SOLARIZED.base03 : SOLARIZED.base3);
  }
}
