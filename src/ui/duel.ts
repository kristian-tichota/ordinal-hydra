import type { FightOverlay } from "./contract";
import { button, h, put } from "./dom";
import { hint } from "./keys";

const MARKS = 3;
const MARK_MS = 1400;
const RISE: Keyframe[] = [
  { opacity: 0, transform: "translate(-50%, -110%) scale(0.7)" },
  { opacity: 1, transform: "translate(-50%, -190%) scale(1)", offset: 0.12 },
  { opacity: 1, transform: "translate(-50%, -230%) scale(1)", offset: 0.75 },
  { opacity: 0, transform: "translate(-50%, -260%) scale(1)" },
];

/** Creates the hidden duel overlay with opponent, goal, counter, verdict, cut marks, and Skip controls. */
export function duelOverlay(): FightOverlay {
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
  const marks = Array.from({ length: MARKS }, () => root.appendChild(h("div", "cut-mark")));
  let at = 0;
  const mark = (x: number, y: number, html: string): void => {
    const el = marks[at];
    at = (at + 1) % MARKS;
    el.innerHTML = html;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.animate(RISE, MARK_MS);
  };
  return { root, who, goal, count, total, verdict, end, mark };
}
