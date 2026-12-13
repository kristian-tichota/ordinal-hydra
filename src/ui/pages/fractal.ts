import { FRACTAL_UPGRADES, ORB_TARGETS, VERSE } from "../../config";
import { hasFunction } from "../../game/rules";
import type { State } from "../../game/state";
import {
  canBuyFractalUpgrade,
  canBuyMachine,
  canFractalShift,
  effectiveCopies,
  fractalBase,
  fractalShiftCost,
  fractalUpgradeCost,
  fractalUpgradeEffect,
  hasVerseUpgrade,
  machineCost,
  machineCostFactor,
  machineGoal,
  machineMult,
  machineSpeed,
  orbCount,
  orbEffect,
  orbMult,
  orbSpeed,
} from "../../game/verse";
import { OmegaNum, topArrow, topCount } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, boldHtml, fmt, gainHtml, incrementyCost, shortText, times } from "../format";
import { type View, amountRate, faint, grid, line, liveTip, section, setLevel, setToggle, tags, toggle, upgrade } from "../kit";

const SHIFT_UPGRADE = 5;
const FRACTAL_UPGRADE = 6;
const PERMILLE = 1000;
const TOWER_THRESHOLD = OmegaNum.fromArray([Math.log10(Number.MAX_SAFE_INTEGER), VERSE.fractalRepeats]);

const levelText = (level: number): string => `Level ${level}`;
const baseHtml = (b: number): string => `Base ${fmt(b)}`;
const arrows = (n: number): string => (n <= 3 ? "↑".repeat(n) : `{${n}}`);
const multHtml = (x: number): string => `Multiplier ${times(x, 2)}`;
const penaltyText = (x: number): string => `÷${fmt(x)}`;
const SLOW_TEXT = `Diminishing returns past ${VERSE.ownCap} copies`;
const SLOW_HINT = `Above ${VERSE.ownCap}, x copies count as ${VERSE.ownCap} × (x/${VERSE.ownCap})^${VERSE.ownPower}.`;
const growthText = (x: number): string => (x > 0 && x < 0.001 ? x.toExponential(2) : x.toFixed(3));
const precise = (x: number): string => Number(x.toPrecision(5)).toString();
const EFFECTS = [
  "Charge multiplier = 2^level",
  `Orb growth multiplier = 1 + ${VERSE.orbGrowth} × level`,
  `Orb base = ${VERSE.orbBase} + ${VERSE.orbStep} × level`,
  "Arrow discount on upgrades 1–3 = level",
];

function thresholdHtml(k: number): string {
  if (k <= 0) return "Free";
  const cost = k === 1 ? VERSE.fractalRepeats : k === 2 ? fmt(TOWER_THRESHOLD) : `10${arrows(k)}${VERSE.fractalRepeats + 2}`;
  return `≥ ${ICON.incrementy}${cost}`;
}

function shiftsToOrb(shifts: number): number {
  return Math.floor((orbCount(shifts) / 2 + 1) ** 2) - shifts;
}

function nextOrbText(shifts: number): string {
  const n = shiftsToOrb(shifts);
  return `+1 in ${n} Fractal Shift${n === 1 ? "" : "s"}`;
}

function upgradeTip(s: State, i: number): string {
  const { base, step } = FRACTAL_UPGRADES[i];
  const k = fractalUpgradeCost(s, i);
  const resets = i < 3;
  const cost = `Arrows = ${base} + ${step} × level${resets ? " − discount" : ""} = ${k}.`;
  let need = k <= 0 ? "No Incrementy is required." : `Requires ${VERSE.fractalRepeats} Incrementy.`;
  if (k >= 2) {
    const t = topArrow(s.verse.incrementy);
    const current = t === k - 1 ? ` Current repeats = ${shortText(topCount(s.verse.incrementy))}.` : "";
    need = `Requires ${VERSE.fractalRepeats} repeats of 10${arrows(k - 1)} or a higher operator.${current}`;
  }
  return `${EFFECTS[i]} = ${shortText(fractalUpgradeEffect(s, i))}.\n${cost} ${need}\nIncrementy is kept. A Fractal Shift ${resets ? "resets" : "keeps"} this upgrade.`;
}

function shiftTip(s: State): string {
  const next = s.verse.shifts + 1;
  const wait = shiftsToOrb(s.verse.shifts);
  const orb = wait === 1 ? "Gain one Energy Orb." : `The next Energy Orb requires ${wait} more shifts.`;
  const resets = hasVerseUpgrade(s, FRACTAL_UPGRADE) ? "Functions, engines and Fractal Upgrades 1–3" : "Functions and engines";
  return `The next shift allows engine level ${next + 1} at base ${shortText(fractalBase(s) - 1)}. ${orb}\nEngine cost factor = ${next}↑↑3 = ${shortText(machineCostFactor(next))}.\nThe shift resets Incrementy, the ordinal, Manifolds, Incrementy upgrades, ${resets}.`;
}

function chargeTip(s: State, i: number): string {
  const m = s.verse.engine[i];
  if (!m) return "";
  const charge = `${shortText(m.charge)} / ${shortText(machineGoal(m.level))} charge`;
  const rate = `${shortText(effectiveCopies(m.own))} effective copies × ${shortText(machineMult(s, m.level))} = ${shortText(machineSpeed(s, i))} charge/s.`;
  return `${charge}\n${rate}\nThe first full charge per tick sets each basic upgrade to ⌊log(Incrementy) / log(base cost)⌋. Each extra charge applies I → 10${arrows(m.level)}I to Incrementy.`;
}

function machineRow(parent: HTMLElement, game: Game, i: number) {
  const box = h("div", "machine");
  const buy = button("", () => game.buyMachine(i));
  const row = line(box, "", buy);
  const [own, speed] = amountRate(row);
  const bar = box.appendChild(h("div", "bar"));
  const fill = bar.appendChild(h("i"));
  liveTip(row.value, (s) => chargeTip(s, i));
  liveTip(bar, (s) => chargeTip(s, i));
  liveTip(row.label, (s) => `An engine fires at 10^level charge. When any higher engine fires, this engine gains one copy per Incrementy. ${SLOW_HINT}\nThe current engine level limit is ${s.verse.shifts + 1}.`);
  liveTip(buy, (s) => {
    const m = s.verse.engine[i];
    if (!m) return "";
    const unlock = i === s.verse.engine.length - 1 && s.verse.shifts >= m.level ? ` This unlocks level ${m.level + 1}.` : "";
    return `Buy one level ${m.level} engine.${unlock}\nCost = f_${m.level + 1}(${shortText(fractalBase(s))}) × (${s.verse.shifts}↑↑3) = ${shortText(machineCost(s, i))} Incrementy.`;
  });
  parent.append(box);
  return { box, row, own, speed, fill, buy, filled: NaN };
}

export function engineView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const [base, slow] = tags(root, 2);
  slow.textContent = SLOW_TEXT;
  liveTip(slow, () => SLOW_HINT);
  liveTip(base, (s) => !hasVerseUpgrade(s, SHIFT_UPGRADE) ? `Engine base = ${shortText(fractalBase(s))}.` : `Engine base = ${shortText(VERSE.fractalBase)} − ${s.verse.shifts} Fractal Shifts.\nEngine costs multiply by shifts ↑↑ 3 = ${shortText(machineCostFactor(s.verse.shifts))}.`);
  const machines = Array.from({ length: VERSE.machines }, (_, i) => machineRow(root, game, i));
  const shift = { box: root.appendChild(h("div", "sec")) };
  const shiftButton = confirm.button("", { name: "Fractal Shift", act: () => game.fractalShift(), enabled: canFractalShift, cls: "gold" });
  const shifts = line(shift.box, "Fractal Shifts", shiftButton.el);
  liveTip(shiftButton.el, shiftTip);
  liveTip(shifts.value, (s) => `The maximum engine level is ${s.verse.shifts + 1}.${s.verse.shifts ? ` Energy Orbs: ${orbCount(s.verse.shifts)}.` : ""}\nThe next shift requires 10{shifts + 2}${VERSE.shiftHeight} = ${shortText(fractalShiftCost(s))} Incrementy.`);
  const upgrades = section(root, "Fractal Upgrades");
  const cells = grid(upgrades.box, 2);
  const ups = FRACTAL_UPGRADES.map((spec, i) => {
    const u = upgrade(cells, spec.text, () => game.buyFractalUpgrade(i));
    liveTip(u.el, (s) => upgradeTip(s, i));
    return u;
  });

  const updateMachines = (s: State): void => {
    const engine = s.verse.engine;
    let capped = false;
    for (let i = 0; i < machines.length; i++) {
      const m = machines[i];
      const live = engine[i];
      setShown(m.box, !!live);
      if (!live) continue;
      capped ||= live.own.gte(VERSE.ownCap);
      setTextOf(m.row.label, live.level, levelText);
      setHtmlOf(m.own, live.own, fmt);
      setHtmlOf(m.speed, machineSpeed(s, i), gainHtml);
      setHtmlOf(m.buy, machineCost(s, i), incrementyCost);
      setOff(m.buy, !canBuyMachine(s, i));
      const goal = machineGoal(live.level);
      const fraction = Math.round(Math.min(1, live.charge.div(goal).toNumber()) * PERMILLE);
      if (fraction !== m.filled) {
        m.filled = fraction;
        m.fill.style.width = `${fraction / 10}%`;
      }
    }
    setShown(slow, capped);
  };

  return {
    root,
    update: (s) => {
      setHtmlOf(base, fractalBase(s), baseHtml);
      updateMachines(s);
      setShown(shift.box, hasVerseUpgrade(s, SHIFT_UPGRADE));
      setHtmlOf(shifts.value, s.verse.shifts, boldHtml);
      setHtmlOf(shiftButton.el, fractalShiftCost(s), incrementyCost);
      shiftButton.update(s);
      setShown(upgrades.box, hasVerseUpgrade(s, FRACTAL_UPGRADE));
      for (let i = 0; i < ups.length; i++) {
        setHtmlOf(ups[i].cost, fractalUpgradeCost(s, i), thresholdHtml);
        setLevel(ups[i], s.verse.feups[i]);
        setOff(ups[i].el, !canBuyFractalUpgrade(s, i));
      }
    },
  };
}

export function orbsView(game: Game): View {
  const root = h("div", "orb-rows");
  const count = line(root, "Energy Orbs");
  const [orbs, nextOrb] = amountRate(count);
  liveTip(count.el, (s) => `Energy Orbs = ⌊max(0, 2√(shifts + 0.26) − 1)⌋.\nAfter ${s.verse.shifts} Fractal Shift${s.verse.shifts === 1 ? "" : "s"}, the total is ${orbCount(s.verse.shifts)}.`);
  const [effect, mult] = tags(root, 2);
  liveTip(effect, (s) => {
    const growth = hasVerseUpgrade(s, FRACTAL_UPGRADE) ? "Fractal Upgrade 2" : "1";
    const boost = hasFunction(s, 132) ? " × Function 132 bonus" : "";
    return `Effectiveness = 1 − exp(−accumulated growth). The gain per second is (1 − effectiveness) × speed.\nSpeed = ${growth}${boost} ÷ all active penalties = ${precise(orbSpeed(s))}.`;
  });
  liveTip(mult, (s) => `Each active target gains base^(orbs × effectiveness).\n${shortText(fractalUpgradeEffect(s, 2))}^(${orbCount(s.verse.shifts)} × ${precise(orbEffect(s))}) = ${precise(orbMult(s))}.`);
  const targets = ORB_TARGETS.map((spec, i) => {
    const sw = toggle(() => game.toggleOrb(i));
    const row = faint(line(root, spec.text, sw));
    setText(row.value, penaltyText(spec.penalty));
    liveTip(row.el, (s) => `Enabling this target applies the orb multiplier and divides growth speed by ${shortText(spec.penalty)}. The current bonus is ×${precise(s.verse.orbs[i] ? orbMult(s) : 1)}.\nChanging any target resets effectiveness to 0% for all targets.`);
    return sw;
  });

  return {
    root,
    update: (s) => {
      const e = orbEffect(s);
      const v = orbSpeed(s);
      setHtmlOf(orbs, orbCount(s.verse.shifts), fmt);
      setTextOf(nextOrb, s.verse.shifts, nextOrbText);
      setText(effect, `Effectiveness ${growthText(e * 100)}% · +${growthText((1 - e) * 100 * v)}%/s`);
      setHtmlOf(mult, orbMult(s), multHtml);
      for (let i = 0; i < targets.length; i++) setToggle(targets[i], s.verse.orbs[i]);
    },
  };
}
