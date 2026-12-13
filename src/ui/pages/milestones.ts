import { BASELESS, BASELESS_TEXT, COLLAPSE, SLUGGISH_HINT, SLUGGISH_TEXT } from "../../config";
import { baselessLevel, milestoneBoosters, omegaSum, sluggish } from "../../game/rules";
import { fromInt, toHtml } from "../../math/ordinal";
import { bindHtml, h, put, setClass, setHtmlOf, setShown } from "../dom";
import { challengeProse, fmt, prose, shortText } from "../format";
import { texHtml } from "../tex";
import { type View, liveTip, section } from "../kit";
import { baselessUnlocked } from "../status";

const BEST_EXPONENT_TERMS = 3;

const baseOrdHtml = (x: number): string => texHtml(toHtml(fromInt(x, BASELESS.base)));
const BASELESS_HINT = `Exceed each ordinal in Challenge 4 at base ${BASELESS.base}. The best ordinal persists across Collapses. Each milestone adds to the Booster total above.`;
const BASELESS_REWARDS = [
  "Refund Points accumulate with game time. Spending one refunds all Singularity Functions.",
  "The slider trades one free Manifold per level. Min returns to level 1. Max also buys levels with Dark Manifolds and ℵω.",
  `These Functions return automatically after refunds. Advanced Autoshift stops at ${BASELESS.advancedShifts} Factor Shifts in Challenge 8.`,
  "Incrementy and decrementy requirements still apply. Automatic purchases preserve both currencies.",
];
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
  liveTip(slow.value, (s) => `Milestone Boosters = round((Sluggish + Baseless) × max(1, Omega completions)).\nround((${sluggish(s)} + ${baselessLevel(s)}) × ${Math.max(1, omegaSum(s)).toFixed(6)}) = ${shortText(milestoneBoosters(s))}.`);
  const slowRows = milestoneRows(slow.box, SLUGGISH_TEXT.map((_, k) => boostsName(COLLAPSE.sluggish[k])), SLUGGISH_TEXT, SLUGGISH_HINT);
  const base = section(root, "Baseless Milestones", undefined, BASELESS_HINT);
  const baseRows = milestoneRows(base.box, BASELESS.thresholds.map(baseOrdHtml), BASELESS_TEXT, BASELESS_REWARDS);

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
