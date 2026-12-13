import type Decimal from "break_eternity.js";
import { INCREMENTY, INCREMENTY_UPGRADES, OMEGA } from "../../config";
import { canManifold, incrementyAvailable } from "../../game/actions";
import { baselessLevel, double, dynamicCap, dynamicRise, eightIncrementyMult, hasAleph, hasFunction, incrementyCost, incrementyExtended, incrementyMult, incrementyRate, manifoldEffect, manifoldGoal, milestone, omegaReward, treeIncrementyLog } from "../../game/rules";
import type { State } from "../../game/state";
import { BHO, psiHtml } from "../../math/psi";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, fmt, gainHtml, incrementyCost as priceHtml, liveTimesHtml, prose, shortText, timesHtml } from "../format";
import { texHtml } from "../tex";
import { hint } from "../keys";
import { type View, amountRate, glyphed, grid, line, liveTip, setLevel, setUpgrade, tags, upgrade } from "../kit";

const BASIC_UPGRADES = 3;

const multText = (x: number): string => `Tier 2 ${liveTimesHtml(x)}`;
const effectText = (x: number): string => `Dynamic Factor and cap ${liveTimesHtml(x)}`;
const goalHtml = (x: number): string => `+1 · ≥ Tier 2 ${timesHtml(x)}`;
const rateHtml = (x: Decimal): string => (x.sign > 0 ? gainHtml(x) : `${gainHtml(x)} below ${texHtml(psiHtml(INCREMENTY.startOrd))}`);
const singHtml = (m: number): string => (m > 0 ? `−${fmt(m)} in the Singularity` : `+${fmt(-m)} from the Singularity`);

const production = (x: number): string => prose(`Incrementy production ×${shortText(x)}`);
const rise = (x: number): string => prose(`Dynamic Factor rises ×${shortText(x)}`);
const markup = (x: number): string => prose(`Markup OP ×${shortText(x)} · Tier 2 +1e15/s`);

function rateTip(s: State): string {
  const power = omegaReward(s, 6);
  const step = OMEGA.halfTickMs / 1000;
  const base = power === 1 ? "$B$" : `$(${step} B)^{${shortText(power)}} / ${step}$`;
  const factors: string[] = [];
  if (s.iups[1]) factors.push(`Doublers $\\times ${shortText(double(s))}^{${s.iups[1]}}$`);
  if (s.iups[7]) factors.push(`Dynamic Factor cap ×${shortText(dynamicCap(s))}`);
  if (hasAleph(s, 5)) factors.push(`ℵ₂ ×${shortText(s.collapse.mult[2])}`);
  const eight = milestone(s, 1.5) ? eightIncrementyMult(s) : 1;
  if (eight !== 1) factors.push(`Challenge 8 ×${shortText(eight)}`);
  const tree = treeIncrementyLog(s);
  if (tree) factors.push(`Tree ×${shortText(10 ** tree)}`);
  const beyond = s.ord >= BHO ? " Each BHO beyond the first triples $B$." : "";
  const bonuses = factors.length ? `\nActive bonuses multiply together (${factors.join(", ")}).` : "";
  return `At ψ(Ω) and above, divide the ordinal magnitude by ${shortText(INCREMENTY.startOrd)} to get $B$.${beyond} Base production is ${base} per game second.${bonuses}`;
}

function upgradeTip(s: State, i: number): string {
  const n = s.iups[i];
  const scale = i === 1 && s.omega.active === 4 ? 2 : 1;
  const cost = i < BASIC_UPGRADES ? `\nEach level multiplies the next requirement by $10^{${scale * Math.log10(INCREMENTY_UPGRADES[i].cost)}}$.${baselessLevel(s) >= 4 ? " Purchases preserve Incrementy." : ""}` : "";
  switch (i) {
    case 0: return `The exponent on $\\log_{10}(\\text{Incrementy}+10)$ is $${INCREMENTY.powerStep}^{${n}}=$ ${shortText(INCREMENTY.powerStep ** n)}.${cost}`;
    case 1: return `All levels together multiply production by $${shortText(double(s))}^{${n}}=$ ${shortText(double(s) ** n)}.${cost}`;
    case 2: return `These levels multiply Tier 2 speed by $${INCREMENTY.multBase}^{${n}}=$ ${shortText(INCREMENTY.multBase ** n)}.${cost}`;
    case 5: return `For $n$ Manifolds, the next Tier 2 requirement becomes $${INCREMENTY.multBase} \\times ${INCREMENTY.manifoldScaleReduced}^{n+1}$.`;
    case 6: return `The current growth rate is ${shortText(dynamicRise(s))}/s before any drain or squaring.${hasFunction(s, 32) ? " Function 32 applies this bonus twice." : ""}`;
    case 7: return `The cap gives ×${shortText(dynamicCap(s))} even while the Dynamic Factor is below it.`;
    case 8: return `The flat Tier 2 bonus applies after all multipliers.${hasFunction(s, 32) ? " Function 32 applies only the OP bonus twice." : ""}`;
    default: return `The combined Manifold bonus to the Dynamic Factor and its cap is ×${shortText(manifoldEffect(s))}.`;
  }
}

export function incrementyView(game: Game): View {
  const root = h("div");
  const maxAll = button("Buy max", () => game.maxIncrementy(), "primary", `Press ${hint("incrementy")} to buy one level of each affordable upgrade in row order, repeating until none are affordable.`);
  const [amount, rate] = amountRate(glyphed(line(root, "Incrementy", maxAll), ICON.incrementy));
  liveTip(rate, rateTip);
  const [multTag] = tags(root, 1);
  const cells = grid(root, 3);
  cells.classList.add("incrementy-grid");
  liveTip(multTag, (s) => `For $I$ Incrementy, the multiplier is $${INCREMENTY.multBase}^{${s.iups[2] + 1}} \\times (\\log_{10}(I+10))^{${INCREMENTY.powerStep}^{${s.iups[0]}}}$. The cap is ×${shortText(INCREMENTY.multCap)}.`);
  const ups = INCREMENTY_UPGRADES.map((spec, i) => {
    const u = upgrade(cells, spec.text, () => game.buyIncrementy(i));
    liveTip(u.el, (s) => upgradeTip(s, i));
    return { repeat: !!spec.repeat, ...u };
  });
  const manifoldBox = h("div", "sec");
  root.append(manifoldBox);
  const manifoldButton = button("", () => game.manifold(), "gold");
  const [manifolds, inSingularity] = amountRate(glyphed(line(manifoldBox, "Manifolds", manifoldButton), ICON.manifolds));
  const [effectTag] = tags(manifoldBox, 1);
  liveTip(manifoldButton, (s) => {
    const scale = s.iups[5] ? INCREMENTY.manifoldScaleReduced : INCREMENTY.manifoldScale;
    return `Each Manifold multiplies the next Tier 2 requirement by $${scale}$. ${baselessLevel(s) >= 4 ? "Purchases preserve Incrementy." : "Buying one resets Incrementy to zero."}`;
  });
  liveTip(effectTag, (s) => `For $n$ free Manifolds, the multiplier is $(1+n)^{${hasFunction(s, 62) ? 2 : INCREMENTY.manifoldPower}}${s.iups[3] ? " \\times 3" : ""}${s.iups[4] ? " \\times 1.26" : ""}$. It also scales the growth rate.`);

  const updateCells = (s: State): boolean => {
    const extended = incrementyExtended(s);
    const repeats = hasFunction(s, 32) ? 2 : 1;
    setHtmlOf(ups[1].el.firstElementChild!, double(s), production);
    setHtmlOf(ups[6].el.firstElementChild!, INCREMENTY.dynamicSpeedup ** repeats, rise);
    setHtmlOf(ups[8].el.firstElementChild!, double(s) ** repeats, markup);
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
      setHtmlOf(rate, incrementyRate(s), rateHtml);
      setHtmlOf(multTag, incrementyMult(s), multText);
      setOff(maxAll, !updateCells(s));
      setShown(manifoldBox, incrementyExtended(s));
      setHtmlOf(manifolds, s.manifolds, fmt);
      setShown(inSingularity, s.sing.m !== 0);
      if (s.sing.m !== 0) setHtmlOf(inSingularity, s.sing.m, singHtml);
      setHtmlOf(effectTag, manifoldEffect(s), effectText);
      setHtmlOf(manifoldButton, manifoldGoal(s), goalHtml);
      setOff(manifoldButton, !canManifold(s));
    },
  };
}
