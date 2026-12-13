import { BASELESS, FUNCTIONS, type FunctionSpec, OMEGA, SINGULARITY, VERSE } from "../../config";
import { omegaOpen } from "../../game/omega";
import { unspentAlephMult } from "../../game/collapse";
import { baselessLevel, boostMult, dynamicCap, functionCount, hasFunction, inVerse, manifoldEffect, shiftCostAt, singLevel } from "../../game/rules";
import { canBuyFunction, darkLevelCost, freeFunction, functionOpen, functionVisible, functionsUnlocked, omegaLevelCost } from "../../game/singularity";
import type { State } from "../../game/state";
import { autoPaused, autoSpeed, automationMult, doublerFactor, doublerSpeedFactor, isVerseFunction, multiplierFactor, orblessFactor, orbSpeed, shiftBoost, verseFunctions, verseLevel, verseSpent } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown, setTitle } from "../dom";
import { ICON, boldHtml, fnCost, hugeTimesHtml, liveTimesHtml, shortHtml, shortText } from "../format";
import { type Upgrade, type View, effectLine, glyphed, line, liveTip, lock, setUpgrade, upgrade } from "../kit";
import { refundUnlocked } from "../status";

const wholeTimesHtml = (x: OmegaNum): string => `×${shortHtml(x)}`;
const FUNCTIONS_NEED = `Reach Singularity level ${SINGULARITY.functionsAt}`;

function balance(s: State): string {
  if (inVerse(s)) return `${shortText(verseLevel(s))} levels − ${shortText(verseSpent(s))} spent = ${shortText(verseFunctions(s))} unspent Functions.`;
  return `${singLevel(s)} levels + ${s.manifolds - s.sing.m} free Manifolds − ${s.sing.spent} spent = ${functionCount(s)} unspent Functions.`;
}

function detail(s: State, id: number): string {
  switch (id) {
    case 21: return `The next level costs $10^{20} \\times ${SINGULARITY.omegaBaseReduced}^{${s.sing.nw}}$ ℵω, or ${shortText(omegaLevelCost(s, true))} ℵω.`;
    case 22: return `Free Manifolds give ×${shortText(manifoldEffect(s))}.`;
    case 23: return `The next level requires $10^6 \\times ${SINGULARITY.darkBaseReduced}^{${s.sing.dm}}$, or ${shortText(darkLevelCost(s, true))} Dark Manifolds.`;
    case 31: return `The current count is ${shortText(s.dark.manifolds)}.`;
    case 32: return `The current cap gives ×${shortText(dynamicCap(s))}.`;
    case 41: return `${s.sing.dm + s.sing.nw} levels qualify. The best Incrementy is ${shortText(s.bestIncrementy)}.`;
    case 52: return `Current bonuses are ${s.collapse.mult.map((n, i) => `ℵ${"₀₁₂"[i]} ×${shortText(n)}`).join(", ")}.`;
    case 62: return `The full multiplier with this Function is ×${shortText(manifoldEffect(s, true))}.`;
    case 63: return `The current divisor is ${shortText(s.collapse.mult[0])}.`;
    case 71: return `The current balance gives ×${shortText(unspentAlephMult(s))}.`;
    case 72: return s.omega.active ? "Omega Challenges disable this bonus." : `At level ${singLevel(s)}, each boost grants ${shortText(boostMult(s, true))} Factor Boosts.`;
    case 73: return `The reduced cost is ${shortText(shiftCostAt(s, 3, true))} OP.`;
    case 91:
    case 92:
    case 93: {
      if (autoPaused(s)) return "Autobuyers pause at $10\\uparrow\\uparrow10$ Incrementy.";
      if (!hasFunction(s, id)) return "This also enables manual purchases.";
      const i = VERSE.autoFunctions.indexOf(id);
      return s.verse.auto[i] ? `The autobuyer attempts ${shortText(autoSpeed(s, i))} purchases per second.` : "Automatic purchases are off.";
    }
    case 103:
    case 113:
    case 114:
    case 115: return id === 114 && !hasFunction(s, 113) ? "Function 113 is inactive." : `The current shared multiplier is ×${shortText(automationMult(s))}.`;
    case 111: return `The current balance gives ×${shortText(doublerSpeedFactor(s))}.`;
    case 112: return hasFunction(s, 111) ? `At the current balance, the squared bonus is ×${shortText(doublerSpeedFactor(s, true))}.` : "Function 111 is inactive.";
    case 131: return `The charge multiplier is ×${shortText(orblessFactor(s))}.`;
    case 132: return `The current growth multiplier is ×${shortText(orbSpeed(s))}.`;
    default: return "";
  }
}

function functionTip(s: State, f: FunctionSpec): string {
  const prerequisite = freeFunction(s, f.id) || f.id === VERSE.firstFunction ? "" : `This purchase requires Function ${f.after.join(" or ")}.`;
  const aleph = f.id === 52 || f.id === 71;
  if (aleph && s.omega.active === 5) return `Omega Challenge 5 fixes all three multipliers at ×${shortText(OMEGA.alephStuck)} until exit.`;
  let effect = f.tip;
  if (aleph && omegaOpen(s, 5)) effect += " The Omega Challenge 5 exponent applies afterward.";
  if ((f.id === 91 || f.id === 92) && hasFunction(s, f.id + 10)) effect += ` Function ${f.id + 10} increases this factor.`;
  if (f.id === 111 && hasFunction(s, 112)) effect += " Function 112 squares the speed bonus.";
  if (f.id === 113 && hasFunction(s, 114)) effect += ` Function 114 raises it to ×${VERSE.autoBoosts[113] * VERSE.autoBoosts[114]}.`;
  return [effect, detail(s, f.id), prerequisite].filter(Boolean).join("\n");
}

/** Returns why the Functions sub-tab is shut, or "" once it opens. */
export const functionsLock = (s: State): string => (functionsUnlocked(s) ? "" : FUNCTIONS_NEED);

/** Live effects shown on Functions, by id. */
const EFFECTS: Partial<Record<number, (s: State, el: HTMLElement) => void>> = {
  101: (s, el) => setHtmlOf(el, doublerFactor(s), wholeTimesHtml),
  102: (s, el) => setHtmlOf(el, multiplierFactor(s), hugeTimesHtml),
  141: (s, el) => setHtmlOf(el, shiftBoost(s), liveTimesHtml),
};

function priceHtml(f: FunctionSpec, verse: boolean): string {
  if (f.achievements !== undefined) return `≥ ${f.achievements} achievements`;
  if (f.completions !== undefined) return `≥ ${ICON.check}${f.completions}`;
  if (f.fbps !== undefined) return `≥ ${shortHtml(f.fbps)} Factor Boosts/s`;
  if (f.fractalShifts !== undefined) return `≥ ${f.fractalShifts} Fractal Shifts`;
  if (f.verseUpgrade !== undefined) return `Needs Incrementyverse Upgrade ${f.verseUpgrade}`;
  const need = f.functions !== undefined ? `<span class="chal-ref">≥ ${verse ? fnCost(f.functions) : "Level " + f.functions}</span>` : "";
  if (f.cost === 0 && !f.big) return need || "Free";
  const price = `<span class="chal-ref">${fnCost(f.big ? new OmegaNum(f.big) : f.cost)}</span>`;
  return need ? `${price} · ${need}` : price;
}

const wraps = (f: FunctionSpec): boolean => f.achievements !== undefined || f.fractalShifts !== undefined || f.verseUpgrade !== undefined || f.functions !== undefined || f.fbps !== undefined;

interface Branch {
  el: HTMLElement;
  cells: { id: number; u: Upgrade; live: (s: State) => void }[];
}

/** Creates the Singularity Functions view: count, Refund Points, and the function tree. */
export function functionsView(game: Game, confirm: Confirm): View {
  const root = h("div", "functions");
  const respec = confirm.button("", { name: "Refund", act: () => game.respecFunctions(), enabled: (s) => s.baseless.points >= BASELESS.respecCost });
  const buyMax = button("", () => game.buyMaxFunctions(), "primary");
  respec.el.innerHTML = `Refund all · ${ICON.refund}${BASELESS.respecCost}`;
  buyMax.innerHTML = `Buy max · ${ICON.refund}${BASELESS.buyMaxCost}`;
  const count = glyphed(line(root, "Unspent Functions"), ICON.functions);
  const points = glyphed(line(root, "Refund Points"), ICON.refund);
  liveTip(count.el, balance);
  liveTip(points.el, (s) => inVerse(s) ? "Gain one Refund Point per second." : `Gain one Refund Point per Collapse${baselessLevel(s) ? " and one per second" : ""}.`);
  liveTip(respec.el, (s) => `The refund returns ${shortText(inVerse(s) ? verseSpent(s) : s.sing.spent)} spent Functions.${!inVerse(s) && baselessLevel(s) >= 3 ? " Free Functions stay active." : ""}`);
  setTitle(buyMax, "Purchases proceed in row order. The full fee applies even if no Function is affordable.");
  const control = put(h("div", "row"), respec.el, buyMax);
  root.append(control);
  const tree = h("div", "tree");
  const branches: Branch[] = [];
  let tier = -1;
  for (const f of FUNCTIONS) {
    if (Math.floor(f.id / 10) !== tier) {
      tier = Math.floor(f.id / 10);
      branches.push({ el: tree.appendChild(h("div")), cells: [] });
    }
    const branch = branches[branches.length - 1];
    const u = upgrade(branch.el, `#${f.id} · ${f.text}`, () => game.buyFunction(f.id));
    liveTip(u.el, (s) => functionTip(s, f), (s) => isVerseFunction(f.id) === inVerse(s) && functionVisible(s, f.id) && functionOpen(s, f));
    if (wraps(f)) u.cost.classList.add("wrap");
    if (f.locked) lock(u);
    const effect = EFFECTS[f.id];
    const now = effect ? effectLine(u) : null;
    const price = (mode: number): string => mode < 0 ? "Free" : priceHtml(f, mode === 1);
    branch.cells.push({ id: f.id, u, live: (s) => {
      if (!f.locked) setHtmlOf(u.cost, freeFunction(s, f.id) ? -1 : Number(inVerse(s)), price);
      if (!effect || !now) return;
      setShown(now, inVerse(s));
      if (inVerse(s)) effect(s, now);
    } });
  }
  root.append(tree);

  return {
    root,
    update: (s) => {
      const verse = inVerse(s);
      setHtmlOf(count.value, verse ? verseFunctions(s) : functionCount(s), boldHtml);
      const refunds = refundUnlocked(s);
      setShown(points.el, refunds);
      setShown(control, refunds);
      setHtmlOf(points.value, s.baseless.points, boldHtml);
      respec.update(s);
      setOff(buyMax, s.baseless.points < BASELESS.buyMaxCost);
      for (const branch of branches) {
        let any = false;
        for (const { id, u, live } of branch.cells) {
          const shown = functionVisible(s, id);
          any ||= shown;
          setShown(u.el, shown);
          if (!shown) continue;
          setUpgrade(u, canBuyFunction(s, id), hasFunction(s, id));
          live(s);
        }
        setShown(branch.el, any);
      }
    },
  };
}

