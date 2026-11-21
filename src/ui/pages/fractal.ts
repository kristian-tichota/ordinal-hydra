import { FRACTAL_UPGRADES, ORB_TARGETS, VERSE } from "../../config";
import {
  canBuyFractalUpgrade,
  canBuyMachine,
  canFractalShift,
  fractalBase,
  fractalShiftCost,
  fractalUpgradeCost,
  hasVerseUpgrade,
  machineCost,
  machineGoal,
  machineSpeed,
  orbCount,
  orbEffect,
  orbMult,
  orbSpeed,
} from "../../game/verse";
import type { State } from "../../game/state";
import type { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, amountHtml, boldHtml, fmt, prose, shortHtml } from "../format";
import { type Line, type View, line, section, setToggle, tags } from "../kit";

const SHIFT_UPGRADE = 5;
const FRACTAL_UPGRADE = 6;
const PERMILLE = 1000;

const costHtml = (x: OmegaNum): string => ICON.incrementy + shortHtml(x);
const speedHtml = (x: OmegaNum): string => `<span class="faint"> · +${fmt(x)}/s</span>`;
const levelText = (level: number): string => `Level ${level}`;
const baseText = (b: number): string => `Base ${fmt(b)}`;
const arrows = (n: number): string => (n <= 3 ? "↑".repeat(n) : `{${n}}`);
const thresholdText = (n: number): string => `≥ 10${arrows(n)}10`;
const percentText = (x: number): string => `${(x * 100).toFixed(1)}%`;
const multText = (x: number): string => `×${x.toFixed(2)}`;
const growthText = (x: number): string => `+${x.toFixed(3)}%/s`;
const penaltyText = (x: number): string => `÷${x}`;

interface MachineRow {
  box: HTMLElement;
  row: Line;
  own: HTMLElement;
  speed: HTMLElement;
  fill: HTMLElement;
  buy: HTMLButtonElement;
  filled: number;
}

/** Creates the Fractal Engine view: machines, Fractal Shift, and Fractal Upgrades. */
export function engineView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const [base] = tags(root, 1).items;
  const machines: MachineRow[] = Array.from({ length: VERSE.machines }, (_, i) => {
    const box = h("div", "machine");
    const buy = button("", () => game.buyMachine(i));
    const row = line(box, "", buy);
    const own = h("span");
    const speed = h("span");
    put(row.value, own, speed);
    const bar = h("div", "bar");
    const fill = bar.appendChild(h("i"));
    box.append(bar);
    root.append(box);
    return { box, row, own, speed, fill, buy, filled: NaN };
  });

  const shift = section(root, "Fractal Shift");
  const shiftButton = confirm.button("", "gold", "Fractal Shift", () => game.fractalShift(), canFractalShift);
  const shifts = line(shift.box, "Fractal Shifts", shiftButton.el);

  const upgrades = section(root, "Fractal Upgrades");
  const grid = h("div", "grid2");
  const cells = FRACTAL_UPGRADES.map((spec, i) => {
    const b = button("", () => game.buyFractalUpgrade(i), "up");
    const text = h("span");
    text.innerHTML = prose(spec.text);
    const cost = h("b");
    const level = h("span", "lv");
    put(b, text, cost, level);
    grid.append(b);
    return { b, cost, level };
  });
  upgrades.box.append(grid);

  const updateMachines = (s: State): void => {
    const engine = s.verse.engine;
    for (let i = 0; i < machines.length; i++) {
      const m = machines[i];
      const live = engine[i];
      setShown(m.box, !!live);
      if (!live) continue;
      setTextOf(m.row.label, live.level, levelText);
      setHtmlOf(m.own, live.own, amountHtml);
      setHtmlOf(m.speed, machineSpeed(s, i), speedHtml);
      setHtmlOf(m.buy, machineCost(s, i), costHtml);
      setOff(m.buy, !canBuyMachine(s, i));
      const fraction = Math.round(Math.min(1, live.charge.div(machineGoal(live.level)).toNumber()) * PERMILLE);
      if (fraction !== m.filled) {
        m.filled = fraction;
        m.fill.style.width = `${fraction / 10}%`;
      }
    }
  };

  return {
    root,
    update: (s) => {
      setTextOf(base, fractalBase(s), baseText);
      updateMachines(s);
      setShown(shift.box, hasVerseUpgrade(s, SHIFT_UPGRADE));
      setHtmlOf(shifts.value, s.verse.shifts, boldHtml);
      setHtmlOf(shiftButton.el, fractalShiftCost(s), costHtml);
      setShown(upgrades.box, hasVerseUpgrade(s, FRACTAL_UPGRADE));
      for (let i = 0; i < cells.length; i++) {
        const { b, cost, level } = cells[i];
        setTextOf(cost, fractalUpgradeCost(s, i), thresholdText);
        setShown(level, s.verse.feups[i] > 0);
        setTextOf(level, s.verse.feups[i], String);
        setOff(b, !canBuyFractalUpgrade(s, i));
      }
    },
  };
}

/** Creates the Energy Orbs view: count, effectiveness, multiplier, and boosted targets. */
export function orbsView(game: Game): View {
  const root = h("div");
  const orbs = line(root, "Energy Orbs");
  const [effect, mult, growth] = tags(root, 3).items;
  const targets = ORB_TARGETS.map((spec, i) => {
    const toggle = button("", () => game.toggleOrb(i), "toggle");
    const row = line(root, spec.text, toggle);
    setText(row.value, penaltyText(spec.penalty));
    row.value.classList.add("faint");
    return toggle;
  });

  return {
    root,
    update: (s) => {
      const e = orbEffect(s);
      setHtmlOf(orbs.value, orbCount(s.verse.shifts), boldHtml);
      setTextOf(effect, e, percentText);
      setTextOf(mult, orbMult(s), multText);
      setTextOf(growth, (1 - e) * 100 * orbSpeed(s), growthText);
      for (let i = 0; i < targets.length; i++) setToggle(targets[i], s.verse.orbs[i]);
    },
  };
}
