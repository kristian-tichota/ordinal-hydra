import type Decimal from "break_eternity.js";
import { INCREMENTY_UPGRADES } from "../../config";
import { canManifold, incrementyAvailable } from "../../game/actions";
import { has, incrementyCost, incrementyMult, incrementyRate, manifoldEffect, manifoldGoal } from "../../game/rules";
import type { State } from "../../game/state";
import { numText } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, boldHtml, fmt, prose } from "../format";
import { type View, line, tags } from "../kit";

const BASIC_UPGRADES = 3;
const EXTEND_UPGRADE = 12;

const multText = (x: number): string => `Tier 2 ×${numText(x)}`;
const costHtml = (x: Decimal): string => ICON.incrementy + fmt(x);
const effectText = (x: number): string => `Dynamic Factor ×${numText(x)}`;
const goalText = (x: number): string => `×${numText(x)}`;

/** Creates the Incrementy view: amount, its upgrades, and Manifolds. */
export function incrementyView(game: Game): View {
  const root = h("div");
  const maxAll = button("Max", () => game.maxIncrementy(), "green", "I");
  const amount = line(root, "Incrementy", maxAll);
  const [multTag] = tags(root, 1).items;
  const grid = h("div", "grid3");
  const cells = INCREMENTY_UPGRADES.map((spec, i) => {
    const b = button("", () => game.buyIncrementy(i), "up");
    const text = h("span");
    text.innerHTML = prose(spec.text);
    const cost = h("b");
    const level = h("span", "lv");
    put(b, text, cost, level);
    grid.append(b);
    return { b, cost, level };
  });
  root.append(grid);
  const manifoldBox = h("div", "sec");
  const manifoldButton = button("", () => game.manifold(), "gold");
  const manifolds = line(manifoldBox, "Manifolds", manifoldButton);
  const [effectTag] = tags(manifoldBox, 1).items;
  root.append(manifoldBox);

  const updateCells = (s: State): boolean => {
    const extended = has(s, EXTEND_UPGRADE);
    let any = false;
    for (let i = 0; i < cells.length; i++) {
      const { b, cost, level } = cells[i];
      const repeat = !!INCREMENTY_UPGRADES[i].repeat;
      const bought = s.iups[i];
      const open = incrementyAvailable(s, i);
      any ||= open;
      setShown(b, i < BASIC_UPGRADES || extended);
      setClass(b, "bought", !repeat && bought > 0);
      setHtmlOf(cost, incrementyCost(s, i), costHtml);
      setShown(level, repeat && bought > 0);
      setTextOf(level, bought, String);
      setOff(b, !open);
    }
    return any;
  };

  return {
    root,
    update: (s) => {
      setHtml(amount.value, `<b>${fmt(s.incrementy)}</b><span class="faint"> · +${fmt(incrementyRate(s))}/s</span>`);
      setTextOf(multTag, incrementyMult(s), multText);
      setOff(maxAll, !updateCells(s));
      setShown(manifoldBox, has(s, EXTEND_UPGRADE));
      setHtmlOf(manifolds.value, s.manifolds, boldHtml);
      setTextOf(effectTag, manifoldEffect(s), effectText);
      setTextOf(manifoldButton, manifoldGoal(s), goalText);
      setOff(manifoldButton, !canManifold(s));
    },
  };
}
