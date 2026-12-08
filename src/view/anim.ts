import { AlphaFilter, type Container } from "pixi.js";

/** Whether the player asks for reduced motion. */
export const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Cancels prev and plays frames on el, unless motion is reduced. */
export function replayAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
  prev?.cancel();
  return reducedMotion() ? null : el.animate(frames, ms);
}

/** Pulses of the duel counter and its Σ line, with their lengths in milliseconds. */
export const DUEL_COUNTER = {
  bump: [{ transform: "scale(1.3)" }, { transform: "scale(1)" }] as Keyframe[],
  tick: [{ transform: "scale(1.12)" }, { transform: "scale(1)" }] as Keyframe[],
  fall: [
    { transform: "translateY(-0.15em) scale(1.25)", transformOrigin: "50% 0", opacity: 0.3 },
    { transform: "none", transformOrigin: "50% 0", opacity: 1 },
  ] as Keyframe[],
  bumpMs: 280,
  tickMs: 180,
  fallMs: 420,
};

/** Pulses of the puzzle counter and its bank line, with their lengths in milliseconds. */
export const PUZZLE_COUNTER = {
  bump: [{ transform: "scale(1.32)" }, { transform: "scale(1)" }] as Keyframe[],
  tick: [{ transform: "scale(1.16)" }, { transform: "scale(1)" }] as Keyframe[],
  fall: [{ transform: "translateY(-0.4em) scale(1.2)", opacity: 0.35 }, { transform: "none", opacity: 1 }] as Keyframe[],
  bumpMs: 280,
  tickMs: 170,
  bankMs: 180,
  fallMs: 340,
};

/** Fades one container as a single flattened picture, so its overlapping parts never show through each other. */
export class WholeFade {
  private readonly filter = new AlphaFilter({ alpha: 1, resolution: "inherit", antialias: "inherit" });
  private on = false;

  constructor(private readonly target: Container) {}

  /** Sets the picture's alpha; a full alpha drops the offscreen pass. */
  set(alpha: number): void {
    const on = alpha < 0.999;
    this.filter.alpha = alpha;
    if (on === this.on) return;
    this.on = on;
    this.target.filters = on ? this.filter : null;
  }
}
