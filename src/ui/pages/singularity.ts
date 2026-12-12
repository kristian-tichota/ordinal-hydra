import type Decimal from "break_eternity.js";
import { VERSE } from "../../config";
import { baselessLevel, boostMult, inVerse, singLevel } from "../../game/rules";
import { type Lever, canRaise, darkHeld, singularityCost } from "../../game/singularity";
import type { State } from "../../game/state";
import { verseLevel } from "../../game/verse";
import { termHtml } from "../../math/buchholz";
import type { OmegaNum } from "../../math/hyper";
import { verseCapTerm } from "../../math/psi";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown, setTextOf, setTitle, setValue } from "../dom";
import { ICON, boldHtml, omegaCost, shortHtml } from "../format";
import { texHtml } from "../tex";
import { type View, glyphed, line, tags } from "../kit";

const MANIFOLD_LEVER = "m";
const SLIDER_LEVEL = 2;

const threshold =
  (icon: string) =>
  (x: Decimal): string =>
    x.lte(0) ? "Free" : `≥ ${icon}${shortHtml(x)}`;
const boostsText = (n: number): string => `Factor Boosts ×${n.toLocaleString("en-US")}`;
const capHtml = (level: number): string => `Cap ${texHtml(`BHO ×${level}`)}`;
const verseCapHtml = (level: OmegaNum): string => `Cap ${texHtml(termHtml(verseCapTerm(level)))}`;
const lowered = (s: State): boolean => singLevel(s) >= 2;
const VERSE_LEVEL_HINT = `Incrementyverse Manifolds plus ${VERSE.startLevels + 1}`;
const FREE_HINT = "Manifolds outside the level. They still count as Functions.";
const oneManifold = (): string => `${ICON.manifolds}1`;

const LEVERS: readonly { lever: Lever; name: string; icon: string; held: (s: State) => number | Decimal; cost: (x: Decimal) => string }[] = [
  { lever: "dm", name: "Dark Manifolds", icon: ICON.darkManifolds, held: (s) => Math.max(0, darkHeld(s)), cost: threshold(ICON.darkManifolds) },
  { lever: "m", name: "Manifolds", icon: ICON.manifolds, held: (s) => s.manifolds - s.sing.m, cost: oneManifold },
  { lever: "nw", name: "ℵω", icon: ICON.alephOmega, held: (s) => s.collapse.omega, cost: omegaCost },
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
  input.setAttribute("aria-label", "Level");
  input.addEventListener("input", () => {
    const s = game.s;
    game.setManifoldLevel(input.valueAsNumber - 1 - s.sing.dm - s.sing.nw);
  });
  row.append(input);
  root.append(row);
  let top = NaN;
  let level = NaN;
  return {
    row,
    update: (s) => {
      const most = 1 + s.sing.dm + s.sing.nw + s.manifolds;
      const now = singLevel(s);
      if (most === top && now === level) return;
      top = most;
      level = now;
      input.max = String(most);
      setValue(input, now);
      input.style.setProperty("--p", `${most > 1 ? ((now - 1) / (most - 1)) * 100 : 0}%`);
    },
  };
}

/** Creates the Singularity view: level, effects, and held amounts against each raise cost. */
export function singularityView(game: Game, confirm: Confirm): View {
  const root = h("div", "wide-names");
  const toOne = confirm.button("Min", { name: "Min", act: () => game.singularityToOne(), enabled: lowered });
  const maximize = button("Max", () => game.maximizeSingularity());
  const level = line(root, "Level", toOne.el, maximize);
  const slider = levelSlider(root, game);
  const [boostsTag, capTag] = tags(root, 2);
  const lower = confirm.button("Downgrade", { name: "Downgrade", act: () => game.lowerSingularity(), enabled: lowered });
  const levers = LEVERS.map((spec) => {
    const raise = button("", () => game.raiseSingularity(spec.lever), "gold");
    const actions = spec.lever === MANIFOLD_LEVER ? [lower.el, raise] : [raise];
    const row = glyphed(line(root, spec.name, ...actions), spec.icon);
    if (spec.lever === MANIFOLD_LEVER) row.label.title = FREE_HINT;
    return { spec, raise, row };
  });

  return {
    root,
    update: (s) => {
      const verse = inVerse(s);
      const tools = !verse && baselessLevel(s) >= SLIDER_LEVEL;
      setTitle(level.el, verse ? VERSE_LEVEL_HINT : "");
      setShown(toOne.el, tools);
      setShown(maximize, tools);
      setShown(slider.row, tools);
      setShown(boostsTag, !verse);
      for (const { row } of levers) setShown(row.el, !verse);
      if (verse) {
        const vl = verseLevel(s);
        setHtmlOf(level.value, vl, boldHtml);
        setHtmlOf(capTag, vl, verseCapHtml);
        return;
      }
      const l = singLevel(s);
      setHtmlOf(level.value, l, boldHtml);
      if (tools) slider.update(s);
      toOne.update(s);
      lower.update(s);
      setTextOf(boostsTag, boostMult(s), boostsText);
      setHtmlOf(capTag, l, capHtml);
      for (const { spec, raise, row } of levers) {
        setHtmlOf(row.value, spec.held(s), boldHtml);
        setHtmlOf(raise, singularityCost(s, spec.lever), spec.cost);
        setOff(raise, !canRaise(s, spec.lever));
      }
    },
  };
}
