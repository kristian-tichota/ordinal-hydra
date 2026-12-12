import { BASELESS, BASELESS_TEXT, COLLAPSE, SLUGGISH_HINT, SLUGGISH_TEXT } from "../../config";
import { baselessLevel, milestoneBoosters, sluggish } from "../../game/rules";
import { fromInt, toHtml } from "../../math/ordinal";
import { bindHtml, h, put, setClass, setHtmlOf, setShown } from "../dom";
import { challengeProse, fmt, prose } from "../format";
import { texHtml } from "../tex";
import { type View, section } from "../kit";
import { baselessUnlocked } from "../status";

const BEST_EXPONENT_TERMS = 3;

const baseOrdHtml = (x: number): string => texHtml(toHtml(fromInt(x, BASELESS.base)));
const BASELESS_HINT = `Best ordinal in Challenge 4 at base ${BASELESS.base}. Each milestone also gives Boosters, as Sluggish Milestones do.`;
const bestHtml = (x: number): string => (x > 0 ? `best in ${challengeProse("Challenge 4")} ${texHtml(toHtml(fromInt(x, BASELESS.base), 1, BEST_EXPONENT_TERMS))}` : `in ${challengeProse("Challenge 4")}`);
const boostersHtml = (n: number): string => `+${fmt(n)} Booster${n === 1 ? "" : "s"}`;

function boostsName(n: number): string {
  if (n >= COLLAPSE.sluggish[0]) return "Any Collapse";
  return n === 1 ? "≤ 1 Factor Boost" : `≤ ${n} Factor Boosts`;
}

/** Appends milestone rows: a bold requirement, its effect, and an optional hover. */
function milestoneRows(parent: HTMLElement, names: readonly string[], texts: readonly string[], hints: readonly string[] = []): HTMLElement[] {
  return texts.map((text, k) => {
    const row = h("div", "slug");
    if (hints[k]) row.title = hints[k];
    const name = h("b");
    name.innerHTML = names[k];
    const effect = h("span");
    bindHtml(effect, () => prose(text));
    put(row, name, effect);
    parent.append(row);
    return row;
  });
}

/** Creates the milestone view: Sluggish Milestones, then Baseless Milestones once revealed. */
export function milestonesView(): View {
  const root = h("div");
  const slow = section(root, "Sluggish Milestones");
  slow.value.title = "Boosters from reached milestones. Each gives 1, or your Omega Challenge completions if higher.";
  const slowRows = milestoneRows(slow.box, SLUGGISH_TEXT.map((_, k) => boostsName(COLLAPSE.sluggish[k])), SLUGGISH_TEXT, SLUGGISH_HINT);
  const base = section(root, "Baseless Milestones", undefined, BASELESS_HINT);
  const baseRows = milestoneRows(base.box, BASELESS.thresholds.map(baseOrdHtml), BASELESS_TEXT);

  return {
    root,
    update: (s) => {
      const reached = sluggish(s);
      setHtmlOf(slow.value, milestoneBoosters(s), boostersHtml);
      for (let k = 0; k < slowRows.length; k++) setClass(slowRows[k], "won", k < reached);
      const open = baselessUnlocked(s);
      setShown(base.box, open);
      if (!open) return;
      setHtmlOf(base.value, s.baseless.mostChal4, bestHtml);
      const level = baselessLevel(s);
      for (let k = 0; k < baseRows.length; k++) setClass(baseRows[k], "won", k < level);
    },
  };
}
