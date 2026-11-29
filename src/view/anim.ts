/** Whether the player asks for reduced motion. */
export const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Cancels prev and plays frames on el, unless motion is reduced. */
export function replayAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
  prev?.cancel();
  return reducedMotion() ? null : el.animate(frames, ms);
}
