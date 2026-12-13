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
const LOWER_HINT = "The run continues. OP and the ordinal fall to the new cap if they exceed it.";

function levelHint(s: State): string {
  if (inVerse(s)) return `Level = ${VERSE.startLevels + 1} + ${shortText(s.verse.multifolds)} Incrementyverse Manifolds.`;
  if (s.omega.active === 6) return "Omega Challenge 6 keeps the Singularity at level 1. Extra levels convert to free Manifolds.";
  const { dm, nw, m } = s.sing;
  return `Level = 1 + ${dm} from Dark Manifolds + ${nw} from ℵω ${m < 0 ? "−" : "+"} ${Math.abs(m)} from Manifolds.`;
}

const LEVERS: readonly { lever: Lever; name: string; icon: string; held: (s: State) => number | Decimal; cost: (x: Decimal) => string; hint: (s: State) => string }[] = [
  {
    lever: "dm", name: "Dark Manifolds", icon: ICON.darkManifolds,
    held: (s) => Math.max(0, darkHeld(s)), cost: (x) => `+1 · ≥ ${ICON.darkManifolds}${shortHtml(x)}`,
    hint: (s) => `One level requires 10⁶ × ${hasFunction(s, 23) ? SINGULARITY.darkBaseReduced : SINGULARITY.darkBase}^${s.sing.dm} Dark Manifolds. ${hasFunction(s, 11) ? "Function 11 keeps them." : "These Dark Manifolds stop contributing to the Dynamic Factor cap."}`,
  },
  {
    lever: "m", name: "Free Manifolds", icon: ICON.manifolds,
    held: (s) => s.manifolds - s.sing.m, cost: () => `+1 · ${ICON.manifolds}1`,
    hint: (s) => `Trade one free Manifold for one level. Free Manifolds multiply the Dynamic Factor and its cap by ${shortText(manifoldEffect(s))}.${functionsUnlocked(s) ? " The Function count stays the same." : ""}`,
  },
  {
    lever: "nw", name: "ℵω", icon: ICON.alephOmega,
    held: (s) => s.collapse.omega, cost: (x) => `+1 · ${omegaCost(x)}`,
    hint: (s) => `Spend 10²⁰ × ${hasFunction(s, 21) ? SINGULARITY.omegaBaseReduced : SINGULARITY.omegaBase}^${s.sing.nw} ℵω to gain one level. Downgrading returns a Manifold.`,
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
  liveTip(input, () => `Trade one Manifold per level. Lowering the level frees Manifolds. ${LOWER_HINT}`);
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
  liveTip(toOne, (s) => `Return to level 1 and free one Manifold per level removed (${singLevel(s) - 1} now). ${LOWER_HINT}`);
  const maximize = button("Max", () => game.maximizeSingularity(), "", "Buy all affordable Dark Manifold and ℵω levels and use all free Manifolds.");
  const level = line(root, "Level", toOne, maximize);
  liveTip(level.el, levelHint);
  const slider = levelSlider(root, game);
  const [boostsTag, capTag, functionsTag] = tags(root, 3);
  functionsTag.textContent = `Functions at level ${SINGULARITY.functionsAt}`;
  liveTip(boostsTag, (s) => s.omega.active ? "Omega Challenges limit each boost to one Factor Boost." : `Factor Boosts per boost = ${hasFunction(s, 72) ? `round((2 × level − 1)^${SINGULARITY.boostPower})` : "2 × level − 1"}.`);
  liveTip(capTag, (s) => inVerse(s) ? "Level mark = 3^(level − 1) × BHO / 10²⁷⁰. The Incrementyverse ordinal can grow beyond this mark." : "From the 25th Factor Boost, the OP requirement equals this cap.");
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
