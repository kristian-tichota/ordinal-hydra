import type { DuelOverlay } from "./contract";
import { button, h, put } from "./dom";
import { hint } from "./keys";

/** Creates the hidden duel overlay: opponent line, live counter, running total, verdict, and a hidden End button. */
export function duelOverlay(): DuelOverlay {
  const root = h("div", "duel");
  const who = h("div", "who");
  const count = h("div", "count");
  const total = h("div", "total");
  const verdict = h("div", "verdict");
  const end = button("End", () => undefined, "end", hint("skip"));
  end.hidden = true;
  root.hidden = true;
  put(root, who, count, total, verdict, end);
  return { root, who, count, total, verdict, end };
}
