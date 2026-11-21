import { FRACTAL_UPGRADES, ORB_TARGETS, VERSE } from "../../config";
import type { State } from "../../game/state";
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
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { boldHtml, fmt, gainHtml, incrementyCost, times } from "../format";
import { type View, amountRate, grid, line, section, setLevel, setToggle, tags, toggle, upgrade } from "../kit";

const SHIFT_UPGRADE = 5;
const FRACTAL_UPGRADE = 6;
const PERMILLE = 1000;

const levelText = (level: number): string => `Level ${level}`;
const baseHtml = (b: number): string => `Base ${fmt(b)}`;
const arrows = (n: number): string => (n <= 3 ? "↑".repeat(n) : `{${n}}`);
const thresholdText = (n: number): string => `≥ 10${arrows(n)}10`;
const percentText = (x: number): string => `${(x * 100).toFixed(1)}%`;
const multHtml = (x: number): string => times(x, 2);
const growthText = (x: number): string => `+${x.toFixed(3)}%/s`;
const penaltyText = (x: number): string => `÷${x}`;

/** Appends a machine row: its level, amount, production, price, and charge bar. */
function machineRow(parent: HTMLElement, buy: HTMLButtonElement) {
  const box = h("div", "machine");
  const row = line(box, "", buy);
  const [own, speed] = amountRate(row);
  const fill = box.appendChild(h("div", "bar")).appendChild(h("i"));
  parent.append(box);
  return { box, row, own, speed, fill, buy, filled: NaN };
}

/** Creates the Fractal Engine view: machines, Fractal Shift, and Fractal Upgrades. */
export function engineView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const [base] = tags(root, 1);
  const machines = Array.from({ length: VERSE.machines }, (_, i) => machineRow(root, button("", () => game.buyMachine(i))));
  const shift = section(root, "Fractal Shift");
  const shiftButton = confirm.button("", { name: "Fractal Shift", act: () => game.fractalShift(), enabled: canFractalShift, cls: "gold" });
  const shifts = line(shift.box, "Fractal Shifts", shiftButton.el);
  const upgrades = section(root, "Fractal Upgrades");
  const cells = grid(upgrades.box, 2);
  const ups = FRACTAL_UPGRADES.map((spec, i) => upgrade(cells, spec.text, () => game.buyFractalUpgrade(i)));

  const updateMachines = (s: State): void => {
    const engine = s.verse.engine;
    for (let i = 0; i < machines.length; i++) {
      const m = machines[i];
      const live = engine[i];
      setShown(m.box, !!live);
      if (!live) continue;
      setTextOf(m.row.label, live.level, levelText);
      setHtmlOf(m.own, live.own, fmt);
      setHtmlOf(m.speed, machineSpeed(s, i), gainHtml);
      setHtmlOf(m.buy, machineCost(s, i), incrementyCost);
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
      setHtmlOf(base, fractalBase(s), baseHtml);
      updateMachines(s);
      setShown(shift.box, hasVerseUpgrade(s, SHIFT_UPGRADE));
      setHtmlOf(shifts.value, s.verse.shifts, boldHtml);
      setHtmlOf(shiftButton.el, fractalShiftCost(s), incrementyCost);
      shiftButton.update(s);
      setShown(upgrades.box, hasVerseUpgrade(s, FRACTAL_UPGRADE));
      for (let i = 0; i < ups.length; i++) {
        setTextOf(ups[i].cost, fractalUpgradeCost(s, i), thresholdText);
        setLevel(ups[i], s.verse.feups[i]);
        setOff(ups[i].el, !canBuyFractalUpgrade(s, i));
      }
    },
  };
}

/** Creates the Energy Orbs view: count, effectiveness, multiplier, and boosted targets. */
export function orbsView(game: Game): View {
  const root = h("div");
  const orbs = line(root, "Energy Orbs");
  const [effect, mult, growth] = tags(root, 3);
  const targets = ORB_TARGETS.map((spec, i) => {
    const sw = toggle(() => game.toggleOrb(i));
    const row = line(root, spec.text, sw);
    setText(row.value, penaltyText(spec.penalty));
    row.value.classList.add("faint");
    return sw;
  });

  return {
    root,
    update: (s) => {
      const e = orbEffect(s);
      setHtmlOf(orbs.value, orbCount(s.verse.shifts), boldHtml);
      setTextOf(effect, e, percentText);
      setHtmlOf(mult, orbMult(s), multHtml);
      setTextOf(growth, (1 - e) * 100 * orbSpeed(s), growthText);
      for (let i = 0; i < targets.length; i++) setToggle(targets[i], s.verse.orbs[i]);
    },
  };
}
