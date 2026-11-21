import type Decimal from "break_eternity.js";
import { baselessLevel, boostMult, singLevel } from "../../game/rules";
import { type Lever, canRaise, darkHeld, singularityCost } from "../../game/singularity";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown, setTextOf, setValue } from "../dom";
import { amountHtml, omegaHtml, shortHtml } from "../format";
import { type View, line, tags } from "../kit";

const MANIFOLD_LEVER = "m";
const SLIDER_LEVEL = 2;

const thresholdHtml = (x: Decimal): string => `≥ ${shortHtml(x)}`;
const boostsText = (n: number): string => `Factor Boosts ×${n}`;
const capText = (level: number): string => `BHO ×${level}`;

const LEVERS: readonly { lever: Lever; name: string; held: (s: State) => number | Decimal; cost: (x: Decimal) => string }[] = [
  { lever: "dm", name: "Dark Manifolds", held: (s) => Math.max(0, darkHeld(s)), cost: thresholdHtml },
  { lever: "m", name: "Manifolds", held: (s) => s.manifolds, cost: thresholdHtml },
  { lever: "nw", name: "ℵω", held: (s) => s.collapse.omega, cost: omegaHtml },
];

interface Slider {
  row: HTMLElement;
  update(s: State): void;
}

/** Appends a range input over the reachable Singularity levels, moving Manifolds in or out. */
function levelSlider(root: HTMLElement, game: Game): Slider {
  const row = h("div", "row");
  const input = h("input", "level");
  input.type = "range";
  input.min = "1";
  input.step = "1";
  input.addEventListener("input", () => {
    const s = game.s;
    game.setManifoldLevel(input.valueAsNumber - 1 - s.sing.dm - s.sing.nw);
  });
  row.append(input);
  root.append(row);
  let top = NaN;
  return {
    row,
    update: (s) => {
      const most = 1 + s.sing.dm + s.sing.nw + s.manifolds;
      if (most !== top) {
        top = most;
        input.max = String(most);
      }
      setValue(input, singLevel(s));
    },
  };
}

/** Creates the Singularity view: level, effects, and held amounts against each raise cost. */
export function singularityView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const toOne = confirm.button("Min", "", "Min", () => game.singularityToOne(), (s) => singLevel(s) >= 2);
  const maximize = button("Max", () => game.maximizeSingularity());
  const level = line(root, "Level", toOne.el, maximize);
  const slider = levelSlider(root, game);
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
      const tools = baselessLevel(s) >= SLIDER_LEVEL;
      setHtmlOf(level.value, l, amountHtml);
      setShown(toOne.el, tools);
      setShown(maximize, tools);
      setShown(slider.row, tools);
      if (tools) slider.update(s);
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
