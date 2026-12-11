import { INCREMENTY_UPGRADES } from "../../config";
import { canManifold, incrementyAvailable } from "../../game/actions";
import { incrementyCost, incrementyExtended, incrementyMult, incrementyRate, manifoldEffect, manifoldGoal } from "../../game/rules";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, fmt, gainHtml, incrementyCost as priceHtml, liveTimesHtml, timesHtml } from "../format";
import { hint } from "../keys";
import { type View, amountRate, glyphed, grid, line, setLevel, setUpgrade, tags, upgrade } from "../kit";

const BASIC_UPGRADES = 3;

const multText = (x: number): string => `Tier 2 ${liveTimesHtml(x)}`;
const effectText = (x: number): string => `Dynamic Factor and cap ${liveTimesHtml(x)}`;
const goalHtml = (x: number): string => `≥ Tier 2 ${timesHtml(x)}`;

/** Creates the Incrementy view: amount, its upgrades, and Manifolds. */
export function incrementyView(game: Game): View {
  const root = h("div");
  const maxAll = button("Max", () => game.maxIncrementy(), "primary", hint("incrementy"));
  const [amount, rate] = amountRate(glyphed(line(root, "Incrementy", maxAll), ICON.incrementy));
  const [multTag] = tags(root, 1);
  const cells = grid(root, 3);
  const ups = INCREMENTY_UPGRADES.map((spec, i) => ({ repeat: !!spec.repeat, ...upgrade(cells, spec.text, () => game.buyIncrementy(i)) }));
  const manifoldBox = h("div", "sec");
  root.append(manifoldBox);
  const manifoldButton = button("", () => game.manifold(), "gold");
  const manifolds = glyphed(line(manifoldBox, "Manifolds", manifoldButton), ICON.manifolds);
  const [effectTag] = tags(manifoldBox, 1);

  const updateCells = (s: State): boolean => {
    const extended = incrementyExtended(s);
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
      setShown(manifoldBox, incrementyExtended(s));
      setHtmlOf(manifolds.value, s.manifolds, boldHtml);
      setHtmlOf(effectTag, manifoldEffect(s), effectText);
      setHtmlOf(manifoldButton, manifoldGoal(s), goalHtml);
      setOff(manifoldButton, !canManifold(s));
    },
  };
}
