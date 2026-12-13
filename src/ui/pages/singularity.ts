import type Decimal from "break_eternity.js";
import { SINGULARITY, VERSE } from "../../config";
import { baselessLevel, boostMult, hasFunction, inVerse, manifoldEffect, singLevel } from "../../game/rules";
import { type Lever, canRaise, darkHeld, functionsUnlocked, singularityCost } from "../../game/singularity";
import type { State } from "../../game/state";
import { verseLevel } from "../../game/verse";
import { termHtml } from "../../math/buchholz";
import type { OmegaNum } from "../../math/hyper";
import { verseCapTerm } from "../../math/psi";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown, setTextOf, setValue } from "../dom";
import { ICON, boldHtml, omegaCost, shortHtml, shortText } from "../format";
import { texHtml } from "../tex";
import { type View, glyphed, line, liveTip, tags } from "../kit";

const MANIFOLD_LEVER = "m";
const SLIDER_LEVEL = 2;

const boostsText = (n: number): string => `Factor Boosts ×${n.toLocaleString("en-US")}`;
const capHtml = (level: number): string => `OP and ordinal cap ${texHtml(`BHO ×${level}`)}`;
const verseCapHtml = (level: OmegaNum): string => `Level mark ${texHtml(termHtml(verseCapTerm(level)))}`;
const LOWER_HINT = "Lowering the cap removes excess OP and ordinal progress. The run continues.";

function levelHint(s: State): string {
  if (inVerse(s)) return `The starting level is ${VERSE.startLevels + 1}. Each Incrementyverse Manifold adds one level.`;
  if (s.omega.active === 6) return "Omega Challenge 6 keeps the Singularity at level 1. Extra levels convert to free Manifolds.";
  const { dm, nw, m } = s.sing;
  const normal = m < 0 ? `Downgrades returned ${-m} extra Manifold${m === -1 ? "" : "s"}.` : `${m} Manifold${m === 1 ? " is" : "s are"} committed.`;
  return `The starting level is 1. Dark Manifolds add ${dm} and ℵω adds ${nw}. ${normal}`;
}

const LEVERS: readonly { lever: Lever; name: string; icon: string; held: (s: State) => number | Decimal; cost: (x: Decimal) => string; hint: (s: State) => string }[] = [
  {
    lever: "dm", name: "Dark Manifolds", icon: ICON.darkManifolds,
    held: (s) => Math.max(0, darkHeld(s)), cost: (x) => `+1 · ≥ ${ICON.darkManifolds}${shortHtml(x)}`,
    hint: (s) => `After $n$ levels from Dark Manifolds, the next requires $10^6 \\times ${hasFunction(s, 23) ? SINGULARITY.darkBaseReduced : SINGULARITY.darkBase}^n$. ${hasFunction(s, 11) ? "Function 11 keeps all Dark Manifolds available." : "Spent Dark Manifolds stop contributing to the Dynamic Factor cap."}`,
  },
  {
    lever: "m", name: "Free Manifolds", icon: ICON.manifolds,
    held: (s) => s.manifolds - s.sing.m, cost: () => `+1 · ${ICON.manifolds}1`,
    hint: (s) => `Only free Manifolds contribute to the Dynamic Factor and its cap. Their combined multiplier is ×${shortText(manifoldEffect(s))}.${functionsUnlocked(s) ? " Trading a Manifold for a level leaves the Function count unchanged." : ""}`,
  },
  {
    lever: "nw", name: "ℵω", icon: ICON.alephOmega,
    held: (s) => s.collapse.omega, cost: (x) => `+1 · ${omegaCost(x)}`,
    hint: (s) => `After $n$ levels bought with ℵω, the next costs $10^{20} \\times ${hasFunction(s, 21) ? SINGULARITY.omegaBaseReduced : SINGULARITY.omegaBase}^n$. Downgrading returns a Manifold and leaves the ℵω cost unchanged.`,
  },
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
  liveTip(input, () => `Each level added uses one Manifold. Each level removed returns one. ${LOWER_HINT}`);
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

export function singularityView(game: Game): View {
  const root = h("div", "wide-names");
  const toOne = button("Min", () => game.singularityToOne());
  liveTip(toOne, (s) => `Returning to level 1 frees ${singLevel(s) - 1} Manifold${singLevel(s) === 2 ? "" : "s"}. ${LOWER_HINT}`);
  const maximize = button("Max", () => game.maximizeSingularity(), "", "Buy all affordable Dark Manifold and ℵω levels and use all free Manifolds.");
  const level = line(root, "Level", toOne, maximize);
  liveTip(level.el, levelHint);
  const slider = levelSlider(root, game);
  const [boostsTag, capTag, functionsTag] = tags(root, 3);
  functionsTag.textContent = `Functions at level ${SINGULARITY.functionsAt}`;
  liveTip(boostsTag, (s) => s.omega.active ? "Omega Challenges disable the level bonus until exit." : `At level $L$, each boost grants ${hasFunction(s, 72) ? `$(2L-1)^{${SINGULARITY.boostPower}}$ Factor Boosts, rounded to the nearest integer` : "$2L-1$ Factor Boosts"}.`);
  liveTip(capTag, (s) => inVerse(s) ? "At level $L$, the mark is $3^{L-1}\\times\\mathrm{BHO}/10^{270}$. The ordinal can grow beyond this mark." : "From the 25th Factor Boost onward, each boost requires enough OP to reach this cap.");
  const lower = button("Downgrade", () => game.lowerSingularity());
  liveTip(lower, (s) => singLevel(s) <= 1 ? "Level 1 is the minimum." : `Free one Manifold and drop to level ${singLevel(s) - 1}. ${LOWER_HINT}`);
  const levers = LEVERS.map((spec) => {
    const raise = button("", () => game.raiseSingularity(spec.lever), "gold");
    const actions = spec.lever === MANIFOLD_LEVER ? [lower, raise] : [raise];
    const row = glyphed(line(root, spec.name, ...actions), spec.icon);
    liveTip(row.el, spec.hint);
    return { spec, raise, row };
  });

  return {
    root,
    update: (s) => {
      const verse = inVerse(s);
      const tools = !verse && baselessLevel(s) >= SLIDER_LEVEL;
      setShown(toOne, tools);
      setShown(maximize, tools);
      setShown(slider.row, tools);
      setShown(boostsTag, !verse);
      setShown(functionsTag, !verse && !functionsUnlocked(s));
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
      setOff(toOne, l <= 1);
      setOff(lower, l <= 1);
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
