import { INCREMENTY_UPGRADES } from "../../config";
import { canManifold, incrementyAvailable } from "../../game/actions";
import { has, incrementyCost, incrementyMult, incrementyRate, manifoldEffect, manifoldGoal } from "../../game/rules";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { boldHtml, fmt, gainHtml, incrementyCost as priceHtml, times, timesHtml } from "../format";
import { hint } from "../keys";
import { type View, amountRate, grid, line, setLevel, setUpgrade, tags, upgrade } from "../kit";

const BASIC_UPGRADES = 3;
const EXTEND_UPGRADE = 12;

const multText = (x: number): string => `Tier 2 ${times(x)}`;
const effectText = (x: number): string => `Dynamic Factor ${times(x)}`;

/** Creates the Incrementy view: amount, its upgrades, and Manifolds. */
export function incrementyView(game: Game): View {
  const root = h("div");
  const maxAll = button("Max", () => game.maxIncrementy(), "green", hint("incrementy"));
  const [amount, rate] = amountRate(line(root, "Incrementy", maxAll));
  const [multTag] = tags(root, 1);
  const cells = grid(root, 3);
  const ups = INCREMENTY_UPGRADES.map((spec, i) => ({ repeat: !!spec.repeat, ...upgrade(cells, spec.text, () => game.buyIncrementy(i)) }));
  const manifoldBox = h("div", "sec");
  root.append(manifoldBox);
  const manifoldButton = button("", () => game.manifold(), "gold");
  const manifolds = line(manifoldBox, "Manifolds", manifoldButton);
  const [effectTag] = tags(manifoldBox, 1);

  const updateCells = (s: State): boolean => {
    const extended = has(s, EXTEND_UPGRADE);
    let any = false;
    for (let i = 0; i < ups.length; i++) {
      const u = ups[i];
      const bought = s.iups[i];
      const open = incrementyAvailable(s, i);
      any ||= open;
      setShown(u.el, i < BASIC_UPGRADES || extended);
      setUpgrade(u, open, !u.repeat && bought > 0);
      setHtmlOf(u.cost, incrementyCost(s, i), priceHtml);
      setLevel(u, u.repeat ? bought : 0);
    }
    return any;
  };

  return {
    root,
    update: (s) => {
      setHtmlOf(amount, s.incrementy, fmt);
      setHtmlOf(rate, incrementyRate(s), gainHtml);
      setHtmlOf(multTag, incrementyMult(s), multText);
      setOff(maxAll, !updateCells(s));
      setShown(manifoldBox, has(s, EXTEND_UPGRADE));
      setHtmlOf(manifolds.value, s.manifolds, boldHtml);
      setHtmlOf(effectTag, manifoldEffect(s), effectText);
      setHtmlOf(manifoldButton, manifoldGoal(s), timesHtml);
      setOff(manifoldButton, !canManifold(s));
    },
  };
}
