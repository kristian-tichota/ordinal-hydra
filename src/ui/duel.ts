import type { DuelOverlay } from "./contract";
import { h, put } from "./dom";

/** Creates the hidden duel overlay: opponent line, live count, and verdict. */
export function duelOverlay(): DuelOverlay {
  const root = h("div", "duel");
  const who = h("div", "who");
  const count = h("div", "count");
  const verdict = h("div", "verdict");
  root.hidden = true;
  put(root, who, count, verdict);
  return { root, who, count, verdict };
}
