import { COLLAPSE, SLUGGISH_TEXT } from "../../config";
import { sluggish } from "../../game/rules";
import { h, put, setClass } from "../dom";
import { prose } from "../format";
import type { View } from "../kit";

function boostsName(n: number): string {
  if (n >= COLLAPSE.sluggish[0]) return "∞ Boosts";
  return n === 1 ? "1 Boost" : `${n} Boosts`;
}

/** Creates the Sluggish Milestones view, marking the reached ones. */
export function milestonesView(): View {
  const root = h("div");
  const rows = SLUGGISH_TEXT.map((text, k) => {
    const row = h("div", "perk slug");
    const effect = h("span");
    effect.innerHTML = prose(text);
    put(row, h("b", "", boostsName(COLLAPSE.sluggish[k])), effect);
    root.append(row);
    return row;
  });

  return {
    root,
    update: (s) => {
      const reached = sluggish(s);
      for (let k = 0; k < rows.length; k++) setClass(rows[k], "won", k < reached);
    },
  };
}
