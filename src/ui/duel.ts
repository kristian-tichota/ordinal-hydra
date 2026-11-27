import type { FightOverlay } from "./contract";
import { button, h, put } from "./dom";
import { hint } from "./keys";

const MARK_MS = 1400;
const RISE: Keyframe[] = [
  { opacity: 0, transform: "translate(-50%, -110%) scale(0.7)" },
  { opacity: 1, transform: "translate(-50%, -190%) scale(1)", offset: 0.12 },
  { opacity: 1, transform: "translate(-50%, -230%) scale(1)", offset: 0.75 },
  { opacity: 0, transform: "translate(-50%, -260%) scale(1)" },
];

/** Creates the hidden duel overlay with opponent, goal, counter, verdict, cut mark, and Skip controls. */
export function duelOverlay(): FightOverlay {
  const root = h("div", "duel");
  const who = h("div", "who");
  const goal = h("div", "goal");
  const count = h("div", "count");
  const total = h("div", "total");
  const verdict = h("div", "verdict");
  const end = button("Skip", () => undefined, "small end", hint("skip"));
  const label = h("div", "cut-mark");
  end.hidden = true;
  root.hidden = true;
  put(root, who, goal, count, total, verdict, end, label);
  let shown: Animation | null = null;
  const mark = (x: number, y: number, html: string): void => {
    shown?.cancel();
    label.innerHTML = html;
    label.style.left = `${x}px`;
    label.style.top = `${y}px`;
    shown = label.animate(RISE, MARK_MS);
  };
  return { root, who, goal, count, total, verdict, end, mark };
}
