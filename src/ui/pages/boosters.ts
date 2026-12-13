import { COLLAPSE, KEY_UPGRADES, PRESETS, PRESET_UPGRADES, SINGULARITY, UPGRADES, type UpgradeSpec } from "../../config";
import { canApplyPreset, canBoost, collapseKeeps, presetCost, presetNext, upgradeAvailable, upgradeOpen, upgradeVisible } from "../../game/actions";
import { omegaUnlocked } from "../../game/omega";
import { singularityUnlocked } from "../../game/singularity";
import { base, boostBulk, boostMult, boostStageCost, boosterFactor, boosters, double, firstCardinalGain, has, inVerse, incrementyUnlocked, milestone, milestoneBoosters, passiveOp, singLevel, spentBoosters, tier2Speed, totalBoosters, upgradeCost } from "../../game/rules";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, boosterCost, checkHtml, fmt, liveTimesHtml, prose, psiOpHtml, shortHtml, shortText } from "../format";
import { texHtml } from "../tex";
import { hint } from "../keys";
import { type Upgrade, type View, effectLine, glyphed, grid, line, liveTip, setPicked, setUpgrade, upgrade } from "../kit";
import { MET_HINT, boostStages, incrementyReady } from "../status";
import { tabbedPage } from "../subtabs";
import { resetBy } from "../steady";
import { type Page, TAB, type Tabs } from "../tabs";
import { incrementyView } from "./incrementy";
import { RESET } from "../../game/tree";

const countHtml = (n: number): string => `<b>${shortHtml(n)}</b>`;
const refundHtml = (spent: number): string => (spent > 0 ? `Refund · ${shortHtml(spent)}` : "Refund");

const triangle = (n: number): number => (n * (n + 1)) / 2;
const rateHtml = (x: number): string => `${shortHtml(x)}<wbr>/s`;

/** Returns the Factor Boost row: count, bulk stages met, next stage OP. */
function boostRowHtml(s: State): string {
  const met = boostStages(s);
  const next = boostStageCost(s, met);
  const done = met > 0 ? ` <span class="boost-met" data-tip="${MET_HINT}">${checkHtml(met)}</span>` : "";
  const cost = Number.isFinite(next) ? ` <span class="faint">${texHtml(`≥ ${psiOpHtml(next)}`)}</span>` : "";
  return `<b>${fmt(s.boosts)}</b>${done}${cost}`;
}

interface Effect {
  value: (s: State) => number;
  html: (x: number) => string;
}

/** Live effects shown on Booster upgrades, by upgrade number. */
const EFFECTS: Partial<Record<number, Effect>> = {
  2: { value: tier2Speed, html: rateHtml },
  3: { value: tier2Speed, html: rateHtml },
  6: { value: boosterFactor, html: liveTimesHtml },
};

/** Returns what the next boost grants: Factor Boosts past Singularity 1, else Boosters. */
function boostGain(s: State): number {
  const bulk = boostBulk(s);
  if (singLevel(s) > 1) return Math.max(bulk, 1) * boostMult(s);
  return bulk > 0 ? triangle(s.boosts + bulk) - triangle(s.boosts) : s.boosts + 1;
}

const factorText = (x: number): string => prose(`${UPGRADES[0].text} ×${shortText(x)}`);

function unlockHint(s: State, u: number): string {
  if (u === KEY_UPGRADES.collapse) {
    if (s.collapse.unlocked) return "Later Collapses award Cardinals based on Factor Boosts and elapsed time.";
    return `With $B$ Factor Boosts, the reward is $\\lfloor\\sqrt{\\max(${COLLAPSE.firstCardMin}, B-${COLLAPSE.cardOffset})}\\rfloor$ Cardinals. The current reward is ${shortText(firstCardinalGain(s))}.\nFactor Boosts, Challenge completions, Incrementy upgrades and Manifolds reset. Only right-column Booster upgrades remain.`;
  }
  const detail = u === KEY_UPGRADES.singularity ? ` Each level raises the OP and ordinal cap and increases Factor Boost gains. Functions unlock at level ${SINGULARITY.functionsAt}.`
    : u === KEY_UPGRADES.omega ? " Each reward depends on the highest Incrementy reached in that Challenge." : "";
  return `Spent Boosters count toward the requirement. The unlock is free and survives refunds.${detail}`;
}

function boosterHint(s: State): string {
  const formula = milestone(s, 12) ? `10 + \\max(B^{0.9}, ${COLLAPSE.boosterRoot}\\sqrt B)` : "10 + B^{0.9}";
  return `For $B$ unspent Boosters, the multiplier is $${formula}$. The minimum is $10$, even after spending the last Booster.`;
}

function priceHtml(spec: UpgradeSpec): string {
  if (!spec.free) return boosterCost(spec.cost);
  return `≥ ${shortHtml(spec.cost)}${spec.completions ? ` · <span class="chal-ref">${ICON.check}${spec.completions}</span>` : ""}`;
}

export interface BoostersPage extends Page {
  readonly press: { boost(): void; refund(): void };
}

const PRESET_NAMES = Array.from({ length: PRESETS.limit }, (_, i) => `Preset ${i + 1}`);

interface Presets {
  /** Returns the index of the preset under edit, or -1. */
  editing(): number;
  update(s: State): void;
}

/** Appends the preset row, whose buttons buy upgrades in order, and its name editor. */
function presetsView(game: Game, root: HTMLElement): Presets {
  let editing = -1;
  let count = 0;
  const addPreset = (): void => {
    const i = game.addPreset();
    if (i >= 0) editing = i;
  };
  const toggleEdit = (): void => {
    if (editing >= 0) editing = -1;
    else if (count > 0) editing = 0;
    else addPreset();
  };
  const deletePreset = (): void => {
    game.deletePreset(editing);
    editing = Math.min(editing, count - 2);
  };
  const edit = button("", toggleEdit, "small", "Set a name and a purchase order for each preset.");
  const chips = PRESET_NAMES.map((_, i) => {
    const el = button("", () => (editing >= 0 ? (editing = i) : game.applyPreset(i)));
    liveTip(el, () => editing >= 0 ? "Adding an upgrade also selects its prerequisites." : "Buy upgrades in order and skip unavailable ones.");
    return { el, name: el.appendChild(h("span")), cost: el.appendChild(h("small")) };
  });
  const add = button("+", addPreset, "", "Create an empty preset.");
  const picks = put(h("div", "picks"), ...chips.map((c) => c.el), add);
  put(line(root, "Presets", edit).value, picks);
  resetBy(picks, RESET.collapse, () => editing < 0);
  const input = h("input");
  input.type = "text";
  input.maxLength = PRESETS.nameLength;
  input.setAttribute("aria-label", "Preset name");
  input.addEventListener("input", () => game.renamePreset(editing, input.value));
  const nameRow = line(root, "Name", button("Delete", deletePreset, "small danger"));
  nameRow.value.append(input);
  const tip = root.appendChild(h("p", "note faint", "Click upgrades to set the buy order."));

  return {
    editing: () => editing,
    update: (s) => {
      count = s.presets.length;
      editing = Math.min(editing, count - 1);
      const on = editing >= 0;
      setText(edit, on ? "Done" : count > 0 ? "Edit" : "New");
      setShown(add, on && count < PRESETS.limit);
      setShown(nameRow.el, on);
      setShown(tip, on);
      for (let i = 0; i < chips.length; i++) {
        const c = chips[i];
        const p = s.presets[i];
        setShown(c.el, i < count);
        if (!p) continue;
        setText(c.name, p.name || PRESET_NAMES[i]);
        setHtmlOf(c.cost, presetCost(s, p.ups), boosterCost);
        setPicked(c.el, on ? i === editing : p.ups.length > 0 && presetNext(s, p.ups) === 0);
        setOff(c.el, !on && !canApplyPreset(s, p.ups));
      }
      if (!on) return;
      const name = s.presets[editing].name;
      if (document.activeElement !== input && input.value !== name) input.value = name;
      if (input.placeholder !== PRESET_NAMES[editing]) input.placeholder = PRESET_NAMES[editing];
    },
  };
}

function upgradesView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const presets = presetsView(game, root);
  const cells = grid(root, 4);
  cells.classList.add("booster-grid");
  const guard = confirm.button("", { name: UPGRADES[KEY_UPGRADES.collapse - 1].text, act: () => game.buyUpgrade(KEY_UPGRADES.collapse), enabled: (s) => upgradeAvailable(s, KEY_UPGRADES.collapse) });
  const ups = UPGRADES.map((spec, i): Upgrade & { discounted: boolean; effect: (Effect & { el: HTMLElement }) | undefined } => {
    const u = i + 1;
    const buy = (): void => {
      const i = presets.editing();
      if (i >= 0) game.pickPresetUpgrade(i, u);
      else game.buyUpgrade(u);
    };
    const cell = upgrade(cells, spec.text, u === KEY_UPGRADES.collapse ? guard.el : buy, () => priceHtml(spec));
    if (spec.locked) cell.el.classList.add("vacant");
    const open = (s: State): boolean => upgradeOpen(s, u);
    if (!collapseKeeps(u) && !spec.locked) resetBy(cell.el, RESET.collapse, (s) => presets.editing() < 0 && open(s));
    if (spec.free) {
      cell.cost.classList.add("wrap");
      liveTip(cell.el, (s) => unlockHint(s, u), open);
    }
    if (u === 1) liveTip(cell.el, (s) => {
      if (s.omega.active === 1) return "Omega Challenge 1 disables all Factor effects.";
      if (s.omega.active === 2) return "Omega Challenge 2 disables doubling.";
      const source = omegaUnlocked(s) ? " Each completion of Omega Challenge 2 adds one to the multiplier per Factor." : "";
      return `With $n$ unlocked Factors, the combined Tier 1 bonus is $${shortText(double(s))}^n$. At $n=${s.factors.length}$, the bonus is ×${shortText(double(s) ** s.factors.length)}.${source}`;
    }, open);
    if (u === 6) liveTip(cell.el, boosterHint, open);
    if (u === 19) liveTip(cell.el, (s) => `At the current base of ${base(s)}, total passive income is ${shortText(passiveOp(s))} OP per game second.`, open);
    if (u === 23) liveTip(cell.el, () => "This adjustment applies after all other base modifiers and preserves the ordinal.", open);
    const effect = EFFECTS[u];
    return { ...cell, discounted: u % 4 === 1 && !spec.locked && !spec.free, effect: effect && { ...effect, el: effectLine(cell) } };
  });

  let picking = false;
  return {
    root,
    update: (s) => {
      presets.update(s);
      setHtmlOf(ups[0].el.firstElementChild!, double(s), factorText);
      const editing = presets.editing();
      const order = editing >= 0 ? s.presets[editing].ups : null;
      for (let i = 0; i < ups.length; i++) {
        const cell = ups[i];
        const u = i + 1;
        if (picking && !order) {
          setClass(cell.el, "bought", has(s, u));
          setShown(cell.level, false);
        }
        const shown = upgradeVisible(s, u);
        setShown(cell.el, shown);
        if (!shown) continue;
        if (cell.discounted) setHtmlOf(cell.cost, upgradeCost(s, u), boosterCost);
        if (cell.effect) setHtmlOf(cell.effect.el, cell.effect.value(s), cell.effect.html);
        if (order) {
          const at = order.indexOf(u) + 1;
          setClass(cell.el, "bought", at > 0);
          setOff(cell.el, !PRESET_UPGRADES.has(u));
          setShown(cell.level, at > 0);
          if (at > 0) setTextOf(cell.level, at, String);
          continue;
        }
        setUpgrade(cell, upgradeAvailable(s, u), has(s, u));
      }
      picking = order !== null;
    },
  };
}

/** Creates the Boosters tab: Factor Boost, Refund, upgrades, Tier 2, and Incrementy. */
export function boostersPage(game: Game, confirm: Confirm, tabs: Tabs): BoostersPage {
  const boost = confirm.runButton("", { name: "Factor Boost", act: () => game.boost(), enabled: canBoost, cls: "gold", hint: hint("boost") });
  const refund = confirm.runButton("", { name: "Refund", act: () => game.refund(), enabled: (s) => !inVerse(s), hint: hint("refund") }, "upgrades, ");
  const page = tabbedPage(
    tabs,
    TAB.boosters,
    [
      { name: "Upgrades", view: upgradesView(game, confirm) },
      { name: "Incrementy", view: incrementyView(game), visible: incrementyUnlocked, cue: incrementyReady },
    ],
    (root) => {
      const count = glyphed(line(root, "Boosters", refund.el), ICON.boosters);
      const boostRow = line(root, "Factor Boost", boost.el);
      resetBy(count.el, RESET.collapse);
      resetBy(boostRow.el, RESET.collapse);
      liveTip(count.value, (s) => `Each Factor Boost grants one more Booster than the last. $B$ boosts grant $\\tfrac{B(B+1)}{2}$ Boosters.\nOf ${shortText(totalBoosters(s))} earned${s.collapse.unlocked ? `, including ${shortText(milestoneBoosters(s))} from milestones` : ""}, ${shortText(spentBoosters(s))} went to upgrades.`);
      liveTip(boostRow.value, (s) => `Each OP goal grants ${shortText(boostMult(s))} Factor Boost${boostMult(s) === 1 ? "" : "s"}.${s.settings.bulkBoost ? " One reset claims all eligible goals." : ""}${singularityUnlocked(s) ? " From the 25th boost, the OP requirement equals the Singularity cap." : ""}`);
      return (s) => {
        setHtmlOf(count.value, boosters(s), countHtml);
        setHtmlOf(refund.el, spentBoosters(s), refundHtml);
        refund.update(s);
        setHtml(boostRow.value, boostRowHtml(s));
        setHtml(boost.el, `+${singLevel(s) > 1 ? "" : ICON.boosters}${fmt(boostGain(s))}`);
        boost.update(s);
        setClass(boost.el, "spill", canBoost(s) && incrementyReady(s));
      };
    },
  );
  return { ...page, press: { boost: boost.press, refund: refund.press } };
}
