import { BASELESS, FUNCTIONS, type FunctionSpec, OMEGA, SINGULARITY, VERSE } from "../../config";
import { omegaOpen } from "../../game/omega";
import { unspentAlephMult } from "../../game/collapse";
import { baselessLevel, boostMult, completionSum, dynamicCap, functionCount, hasFunction, inVerse, manifoldEffect, shiftCostAt, singLevel } from "../../game/rules";
import { canBuyFunction, darkLevelCost, freeFunction, functionOpen, functionVisible, functionsUnlocked, omegaLevelCost } from "../../game/singularity";
import type { State } from "../../game/state";
import { autoPaused, autoSpeed, automationMult, doublerFactor, doublerSpeedFactor, isVerseFunction, multiplierFactor, orblessFactor, orbSpeed, shiftBoost, verseFunctions, verseLevel, verseSpent } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown } from "../dom";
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
    case 11: return `Total Dark Manifolds ${shortText(s.dark.manifolds)}.`;
    case 21: return `At n = ${s.sing.nw}, the cost is ${shortText(omegaLevelCost(s, true))} ℵω.`;
    case 22: return `Growth multiplier ×${shortText(manifoldEffect(s))}`;
    case 23: return `At n = ${s.sing.dm}, the requirement is ${shortText(darkLevelCost(s, true))}.`;
    case 31: return `The next Dark Manifold needs ${s.dark.max ? "≥" : ">"} 2^${shortText(s.dark.manifolds + Number(s.dark.max))} decrementy.`;
    case 32: return `Growth multiplier ×${shortText(dynamicCap(s))}`;
    case 41: return `${s.records.achievements.length} achievements · ${s.sing.dm + s.sing.nw} qualifying levels`;
    case 51: return `${completionSum(s)} Challenge completions · ${baselessLevel(s)} milestones`;
    case 52: return `Current multipliers ${s.collapse.mult.map((n) => "×" + shortText(n)).join(" · ")}`;
    case 62: return `With this Function, the full multiplier is ×${shortText(manifoldEffect(s, true))}.`;
    case 63: return `Current divisor ÷${shortText(s.collapse.mult[0])}`;
    case 71: return s.omega.active === 5 ? `Omega Challenge 5 fixes all three multipliers at ×${shortText(OMEGA.alephStuck)}.` : `${completionSum(s)} Challenge completions · ×${shortText(unspentAlephMult(s))} for ${functionCount(s)} unspent Functions`;
    case 72: return s.omega.active ? "Omega Challenges fix the bonus at ×1." : `At level ${singLevel(s)}, each boost grants ${shortText(boostMult(s, true))} Factor Boosts.`;
    case 73: return `Reduced cost ${shortText(shiftCostAt(s, 3, true))} OP · best ${shortText(s.collapse.bestFbps)} Factor Boosts/s`;
    case 91:
    case 92:
    case 93: return autoPaused(s) ? "Autobuyers pause at 10↑↑10 Incrementy." : `Current rate ${shortText(autoSpeed(s, VERSE.autoFunctions.indexOf(id)))} purchases/s`;
    case 101: return `Bonus per level ×${shortText(doublerFactor(s))}`;
    case 102: return `Bonus per level ×${shortText(multiplierFactor(s))}`;
    case 103:
    case 113:
    case 115: return `Current shared speed multiplier ×${shortText(automationMult(s))}`;
    case 111: return `Speed bonus ×${shortText(doublerSpeedFactor(s))}`;
    case 112: return hasFunction(s, 111) ? `Squared bonus ×${shortText(doublerSpeedFactor(s, true))}` : "Function 111 is inactive.";
    case 114: return hasFunction(s, 113) ? `Current shared speed multiplier ×${shortText(automationMult(s))}` : "Function 113 is inactive.";
    case 131: return `Charge rate ×${shortText(orblessFactor(s))}`;
    case 132: return `Current growth rate ×${shortText(orbSpeed(s))}`;
    case 141: return `${s.verse.shifts} shifts · charge rate ×${shortText(shiftBoost(s))}`;
    default: return "";
  }
}

function functionTip(s: State, f: FunctionSpec): string {
  let head = `Function ${f.id}`;
  if (freeFunction(s, f.id)) head += " · Free";
  else if (f.id !== VERSE.firstFunction) head += ` · Requires ${f.after.join(" or ")}`;
  if (f.functions !== undefined) head += inVerse(s) ? ` · ${f.functions} unspent` : ` · Level ${f.functions}`;
  if ((f.id === 52 || f.id === 71) && omegaOpen(s, 5)) head += " · Before the Omega Challenge 5 reward";
  let effect = f.tip;
  if ((f.id === 91 || f.id === 92) && hasFunction(s, f.id + 10)) effect += ` Function ${f.id + 10} increases this factor.`;
  if (f.id === 111 && hasFunction(s, 112)) effect += " Function 112 squares this factor.";
  if (f.id === 113 && hasFunction(s, 114)) effect += ` Function 114 raises it to ×${VERSE.autoBoosts[113] * VERSE.autoBoosts[114]}.`;
  const live = detail(s, f.id);
  return `${head}\n${effect}${live ? "\n" + live : ""}`;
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
  liveTip(respec.el, (s) => `Refund all spent Functions for ${BASELESS.respecCost} Refund Point.${!inVerse(s) && baselessLevel(s) >= 3 ? " Free Functions stay active." : ""}`);
  buyMax.title = `Buy affordable Functions in row order. This spends ${BASELESS.buyMaxCost} Refund Points even if none are affordable.`;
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

