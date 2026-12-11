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
import { hugeText } from "../../math/hyper";
import { button, h, setHtmlOf, setOff, setShown, setText, setTextOf, setTitle } from "../dom";
import { ICON, boldHtml, fmt, gainHtml, incrementyCost, times } from "../format";
import { type View, amountRate, faint, grid, line, section, setLevel, setToggle, tags, toggle, upgrade } from "../kit";

const SHIFT_UPGRADE = 5;
const FRACTAL_UPGRADE = 6;
const PERMILLE = 1000;

const levelText = (level: number): string => `Level ${level}`;
const baseHtml = (b: number): string => `Base ${fmt(b)}`;
const arrows = (n: number): string => (n <= 3 ? "↑".repeat(n) : `{${n}}`);
const thresholdHtml = (n: number): string => `≥ ${ICON.incrementy}10${arrows(n)}10`;
const multHtml = (x: number): string => `Multiplier ${times(x, 2)}`;
const penaltyText = (x: number): string => `÷${fmt(x)}`;
const SLOW_TEXT = `Slower past ${VERSE.ownCap} copies`;
const SLOW_HINT = `x copies count as ${VERSE.ownCap}(x/${VERSE.ownCap})^${VERSE.ownPower}`;
const speedHint = (x: number): string => `Growth speed ×${x.toFixed(4)}`;

/** Names the Fractal Shifts until the next Energy Orb. */
function nextOrbText(shifts: number): string {
  const n = Math.floor((orbCount(shifts) / 2 + 1) ** 2) - shifts;
  return `+1 in ${n} Fractal Shift${n === 1 ? "" : "s"}`;
}

/** Appends a machine row: its level, amount, production, price, and charge bar. */
function machineRow(parent: HTMLElement, buy: HTMLButtonElement) {
  const box = h("div", "machine");
  const row = line(box, "", buy);
  const [own, speed] = amountRate(row);
  const bar = box.appendChild(h("div", "bar"));
  const fill = bar.appendChild(h("i"));
  parent.append(box);
  return { box, row, own, speed, bar, fill, buy, filled: NaN };
}

/** Creates the Fractal Engine view: machines, Fractal Shift, and Fractal Upgrades. */
export function engineView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const [base, slow] = tags(root, 2);
  slow.textContent = SLOW_TEXT;
  slow.title = SLOW_HINT;
  const machines = Array.from({ length: VERSE.machines }, (_, i) => machineRow(root, button("", () => game.buyMachine(i))));
  const shift = { box: root.appendChild(h("div", "sec")) };
  const shiftButton = confirm.button("", { name: "Fractal Shift", act: () => game.fractalShift(), enabled: canFractalShift, cls: "gold" });
  const shifts = line(shift.box, "Fractal Shifts", shiftButton.el);
  const upgrades = section(root, "Fractal Upgrades");
  const cells = grid(upgrades.box, 2);
  const ups = FRACTAL_UPGRADES.map((spec, i) => upgrade(cells, spec.text, () => game.buyFractalUpgrade(i)));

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
        const charge = `Charge ${hugeText(live.charge)} / ${hugeText(goal)}`;
        setTitle(m.bar, charge);
        setTitle(m.speed, charge);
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

/** Creates the Energy Orbs view: count, effectiveness, multiplier, and boosted targets. */
export function orbsView(game: Game): View {
  const root = h("div", "orb-rows");
  const [orbs, nextOrb] = amountRate(line(root, "Energy Orbs"));
  const [effect, mult] = tags(root, 2);
  let speed = NaN;
  const targets = ORB_TARGETS.map((spec, i) => {
    const sw = toggle(() => game.toggleOrb(i));
    setText(faint(line(root, spec.text, sw)).value, penaltyText(spec.penalty));
    return sw;
  });

  return {
    root,
    update: (s) => {
      const e = orbEffect(s);
      const v = orbSpeed(s);
      setHtmlOf(orbs, orbCount(s.verse.shifts), fmt);
      setTextOf(nextOrb, s.verse.shifts, nextOrbText);
      setText(effect, `Effectiveness ${(e * 100).toFixed(3)}% · +${((1 - e) * 100 * v).toFixed(3)}%/s`);
      if (v !== speed) {
        speed = v;
        setTitle(effect, speedHint(v));
      }
      setHtmlOf(mult, orbMult(s), multHtml);
      for (let i = 0; i < targets.length; i++) setToggle(targets[i], s.verse.orbs[i]);
    },
  };
}
