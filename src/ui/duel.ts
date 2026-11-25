import type { DuelOverlay } from "./contract";
import { button, h, put } from "./dom";
import { hint } from "./keys";

/** Creates the hidden duel overlay: opponent line, goal, live counter, running total, verdict, and Skip button. */
export function duelOverlay(): DuelOverlay {
  const root = h("div", "duel");
  const who = h("div", "who");
  const goal = h("div", "goal");
  const count = h("div", "count");
  const total = h("div", "total");
  const verdict = h("div", "verdict");
  const end = button("Skip", () => undefined, "small end", hint("skip"));
  end.hidden = true;
  root.hidden = true;
  put(root, who, goal, count, total, verdict, end);
  return { root, who, goal, count, total, verdict, end };
}
