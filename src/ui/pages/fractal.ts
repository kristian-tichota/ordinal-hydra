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
import { ICON, boldHtml, duration, fmt, gainHtml, incrementyCost, shortText, times } from "../format";
import { type View, amountRate, faint, grid, line, liveTip, section, setLevel, setToggle, tags, toggle, upgrade } from "../kit";

const SHIFT_UPGRADE = 5;
const FRACTAL_UPGRADE = 6;
const PERMILLE = 1000;
const TOWER_THRESHOLD = OmegaNum.fromArray([Math.log10(Number.MAX_SAFE_INTEGER), VERSE.fractalRepeats]);

const levelText = (level: number): string => `Level ${level}`;
const baseHtml = (b: number): string => `Base ${fmt(b)}`;
const arrows = (n: number, tex = false): string => {
  if (n <= 3) return (tex ? "{\\uparrow}" : "↑").repeat(n);
  return tex ? `\\{${n}\\}` : `{${n}}`;
};
const multHtml = (x: number): string => `Multiplier ${times(x, 2)}`;
const penaltyText = (x: number): string => `÷${fmt(x)}`;
const SLOW_TEXT = `Diminishing returns past ${VERSE.ownCap} copies`;
const SLOW_HINT = `Above the limit, $x$ copies charge at the rate of $${VERSE.ownCap}(x/${VERSE.ownCap})^{${VERSE.ownPower}}$ copies.`;
const growthText = (x: number): string => (x > 0 && x < 0.001 ? x.toExponential(2) : x.toFixed(3));
const halfTime = (speed: number): string => {
  const seconds = Math.LN2 / speed;
  return seconds < 10 ? `${Number(seconds.toPrecision(3))} s` : duration(seconds);
};
const EFFECTS = [
  "The total charge factor is $2^n$",
  `The total growth factor is $1 + ${VERSE.orbGrowth}n$`,
  `The multiplier base is $${VERSE.orbBase} + ${VERSE.orbStep}n$`,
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
  const discount = s.verse.feups[3];
  const effect = resets ? `${EFFECTS[i]}, now ${shortText(fractalUpgradeEffect(s, i))}.`
    : `The total discount is ${discount} arrow${discount === 1 ? "" : "s"}.`;
  const cost = `At level $n$, the next arrow count is $${base}+${step === 1 ? "" : step}n${resets && discount ? `-${discount}` : ""}=${k}$.`;
  let need = "";
  if (k >= 2) {
    const t = topArrow(s.verse.incrementy);
    const current = t === k - 1 ? ` The current count is ${shortText(topCount(s.verse.incrementy))}.` : "";
    need = ` This requires ${VERSE.fractalRepeats} repeats of $10${arrows(k - 1, true)}$ or a higher operator.${current}`;
  }
  return `${effect}\n${cost}${need}\nPurchases preserve Incrementy. A Fractal Shift ${resets ? "resets" : "preserves"} these levels.`;
}

function shiftTip(s: State): string {
  const next = s.verse.shifts + 1;
  const wait = shiftsToOrb(s.verse.shifts);
  const orb = wait === 1 ? "This shift grants one Energy Orb." : `The next Energy Orb requires ${wait} more shifts.`;
  const resets = hasVerseUpgrade(s, FRACTAL_UPGRADE) ? "Functions, engines and Fractal Upgrades 1–3" : "Functions and engines";
  return `The engine limit rises to level ${next + 1} and the base falls to ${shortText(fractalBase(s) - 1)}. ${orb}\nThe engine cost factor becomes $${next}\\uparrow\\uparrow 3$, or ${shortText(machineCostFactor(next))}.\nThe shift resets the ordinal, Incrementy, Manifolds, basic upgrades, ${resets}.`;
}

function chargeTip(s: State, i: number): string {
  const m = s.verse.engine[i];
  if (!m) return "";
  const charge = `Charge is ${shortText(m.charge)} of ${shortText(machineGoal(m.level))}.`;
  const copies = m.own.gt(VERSE.ownCap) ? ` The effective copy count is ${shortText(effectiveCopies(m.own))}.` : "";
  const rate = `Each effective copy supplies ${shortText(machineMult(s, m.level))} charge/s.${copies}`;
  return `${charge} ${rate}\nEach full charge after the first in a tick changes Incrementy $I$ to $10${arrows(m.level, true)}I$.\nAfter firing, each basic upgrade with base cost $b$ reaches level $\\lfloor\\log_b I\\rfloor$.`;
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
  liveTip(row.label, (s) => {
    const higher = i + 1 < s.verse.engine.length ? " If a higher engine fires, this level gains one copy per Incrementy, once per tick." : "";
    return `A level $n$ engine fires at $10^n$ charge.${higher}`;
  });
  liveTip(buy, (s) => {
    const m = s.verse.engine[i];
    if (!m) return "";
    const unlock = i === s.verse.engine.length - 1 && s.verse.shifts >= m.level ? ` This purchase unlocks level ${m.level + 1}.` : "";
    const factor = s.verse.shifts ? `\\times(${s.verse.shifts}\\uparrow\\uparrow 3)` : "";
    return `Every copy costs the same amount, $f_{${m.level + 1}}(${fractalBase(s)})${factor}$ Incrementy.${unlock}`;
  });
  parent.append(box);
  return { box, row, own, speed, fill, buy, filled: NaN };
}

export function engineView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const [base, slow] = tags(root, 2);
  slow.textContent = SLOW_TEXT;
  liveTip(slow, () => SLOW_HINT);
  liveTip(base, (s) => {
    const cost = "At base $b$, the starting price for level $n$ is $f_{n+1}(b)$.";
    if (!hasVerseUpgrade(s, SHIFT_UPGRADE)) return cost;
    return `${cost} Each Fractal Shift lowers $b$ by one. After $s$ shifts, prices also include a factor of $s\\uparrow\\uparrow 3$, now ${shortText(machineCostFactor(s.verse.shifts))}.`;
  });
  const machines = Array.from({ length: VERSE.machines }, (_, i) => machineRow(root, game, i));
  const shift = { box: root.appendChild(h("div", "sec")) };
  const shiftButton = confirm.button("", { name: "Fractal Shift", act: () => game.fractalShift(), enabled: canFractalShift, cls: "gold" });
  const shifts = line(shift.box, "Fractal Shifts", shiftButton.el);
  liveTip(shiftButton.el, shiftTip);
  liveTip(shifts.value, (s) => `Engines can reach level ${s.verse.shifts + 1}. After $s$ shifts, the next requires $10\\{s+2\\}${VERSE.shiftHeight}$ Incrementy. The braces give the number of arrows.`);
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
  liveTip(count.el, () => "With $s$ Fractal Shifts, the orb count is $\\lfloor 2\\sqrt{s+0.26}-1\\rfloor$. Each active target receives the full bonus.");
  const [effect, mult] = tags(root, 2);
  liveTip(effect, (s) => {
    const speed = orbSpeed(s);
    const boosts = [];
    if (s.verse.feups[1]) boosts.push(`Fractal Upgrade 2 ×${shortText(fractalUpgradeEffect(s, 1))}`);
    if (hasFunction(s, 132)) boosts.push(`Function 132 ×${VERSE.orbFunction}`);
    const sources = boosts.length ? ` Growth includes ${boosts.join(" and ")}.` : "";
    return `Effectiveness $E$ grows at $r(1-E)$ per game second. Active penalties multiply.${sources}\nAt the current rate $r$ of ${shortText(speed)}, the gap to 100% halves every ${halfTime(speed)}.`;
  });
  liveTip(mult, (s) => {
    const base = fractalUpgradeEffect(s, 2);
    const n = orbCount(s.verse.shifts);
    return `At effectiveness $E$ between 0 and 1, each active target gains a factor of $${Number(base.toFixed(1))}^{${n === 1 ? "" : n}E}$. At 100% the factor reaches ${shortText(base ** n)}.`;
  });
  const targets = ORB_TARGETS.map((spec, i) => {
    const sw = toggle(() => game.toggleOrb(i));
    const row = faint(line(root, spec.text, sw));
    setText(row.value, penaltyText(spec.penalty));
    liveTip(row.el, (s) => {
      const speed = orbSpeed(s) * (s.verse.orbs[i] ? spec.penalty : 1 / spec.penalty);
      return `Active targets share the same effectiveness. Switching this target ${s.verse.orbs[i] ? "off" : "on"} resets it to 0%. It then takes ${halfTime(speed)} of game time to reach 50%.`;
    });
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
