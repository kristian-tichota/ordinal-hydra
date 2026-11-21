import type Decimal from "break_eternity.js";
import { boostMult, singLevel } from "../../game/rules";
import { type Lever, canRaise, darkHeld, singularityCost } from "../../game/singularity";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setTextOf } from "../dom";
import { amountHtml, omegaHtml, shortHtml } from "../format";
import { type View, line, tags } from "../kit";

const MANIFOLD_LEVER = "m";

const thresholdHtml = (x: Decimal): string => `≥ ${shortHtml(x)}`;
const boostsText = (n: number): string => `Factor Boosts ×${n}`;
const capText = (level: number): string => `BHO ×${level}`;

const LEVERS: readonly { lever: Lever; name: string; held: (s: State) => number | Decimal; cost: (x: Decimal) => string }[] = [
  { lever: "dm", name: "Dark Manifolds", held: (s) => Math.max(0, darkHeld(s)), cost: thresholdHtml },
  { lever: "m", name: "Manifolds", held: (s) => s.manifolds, cost: thresholdHtml },
  { lever: "nw", name: "ℵω", held: (s) => s.collapse.omega, cost: omegaHtml },
];

/** Creates the Singularity view: level, effects, and held amounts against each raise cost. */
export function singularityView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const level = line(root, "Level");
  const [boostsTag, capTag] = tags(root, 2).items;
  const lower = confirm.button("Downgrade", "", "Downgrade", () => game.lowerSingularity(), (s) => singLevel(s) >= 2);
  const levers = LEVERS.map((spec) => {
    const raise = button("", () => game.raiseSingularity(spec.lever), "gold");
    const actions = spec.lever === MANIFOLD_LEVER ? [lower.el, raise] : [raise];
    return { spec, raise, row: line(root, spec.name, ...actions) };
  });

  return {
    root,
    update: (s) => {
      const l = singLevel(s);
      setHtmlOf(level.value, l, amountHtml);
      setTextOf(boostsTag, boostMult(s), boostsText);
      setTextOf(capTag, l, capText);
      for (const { spec, raise, row } of levers) {
        setHtmlOf(row.value, spec.held(s), amountHtml);
        setHtmlOf(raise, singularityCost(s, spec.lever), spec.cost);
        setOff(raise, !canRaise(s, spec.lever));
      }
    },
  };
}
