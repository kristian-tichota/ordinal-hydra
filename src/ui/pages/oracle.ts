import { COLUMNS, INSTRUCTIONS, INSTRUCTION_COSTS, ORACLE, ORACLE_CHALLENGES } from "../../config";
import * as oracle from "../../game/oracle";
import type { Oracle, State } from "../../game/state";
import { bigText, labelHtml } from "../../math/buchholz";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText } from "../dom";
import { ICON, fmt, gainHtml } from "../format";
import { type Upgrade, amountRate, faint, glyphed, grid, line, section, setToggle, setUpgrade, toggle, upgrade } from "../kit";
import type { Page } from "../tabs";

const RATE_KEEP = 0.85;
const omega = (v: number): string => (v === 1 ? "Ω" : `Ω<sub>${labelHtml(v)}</sub>`);
const costHtml = (icon: string) => (x: number): string => `${icon}${fmt(x)}`;
const cyclesCost = costHtml(ICON.cycles);
const witnessCost = costHtml(ICON.witnesses);
const RUN = "Cycles, Witnesses, Frequency, and the rings past Ωω";

/** Measures a growing amount's rate between interface updates. */
class Meter {
  private last = NaN;
  private at = 0;
  rate = 0;

  sample(x: number, now: number): void {
    const dt = (now - this.at) / 1000;
    if (Number.isFinite(this.last) && dt > 0 && x >= this.last) this.rate = this.rate * RATE_KEEP + ((x - this.last) / dt) * (1 - RATE_KEEP);
    else if (x < this.last) this.rate = 0;
    this.last = x;
    this.at = now;
  }
}

interface RingRow {
  el: HTMLElement;
  label: HTMLElement;
  value: HTMLElement;
  buy: HTMLButtonElement;
}

/** Creates the Oracle tab: the machine, its rings, the Program, and its Challenges. */
export function oraclePage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");

  const machine = section(root, "Oracle Machine");
  const [cyclesAmt, cyclesRate] = amountRate(glyphed(line(machine.box, "Cycles"), ICON.cycles));
  const [witAmt, witRate] = amountRate(glyphed(line(machine.box, "Witnesses"), ICON.witnesses));
  const cycleMeter = new Meter();
  const witMeter = new Meter();

  const autoBtn = toggle(() => game.toggleOracleAuto());
  const ringsSec = section(root, "Rings", button("Max", () => game.buyOracleFreqMax()));
  const autoRow = faint(line(ringsSec.box, "Frequency Autobuyer", autoBtn));
  const rings: RingRow[] = [];
  const ringBox = ringsSec.box.appendChild(h("div"));

  const structure = section(root, "Structure");
  const jumpBtn = button("", () => game.hyperjump(), "primary");
  const jumpAuto = toggle(() => game.toggleOracleJumpAuto());
  const jumpRow = line(structure.box, "Hyperjump", jumpBtn, jumpAuto);
  const limitBtn = confirm.button("Limit", { name: "Limit", act: () => game.oracleLimit(), enabled: (s) => oracle.canLimit(s.oracle), cls: "gold", resets: "Cycles, Witnesses, Frequency, and Ω₄ to Ω₆" });
  const limitRow = line(structure.box, "", limitBtn.el);
  limitRow.label.innerHTML = "Limit → Ω<sub>ω</sub>";
  const haltBtn = confirm.button("Halt", { name: "Halt", act: () => game.oracleHalt(), enabled: (s) => oracle.canHalt(s.oracle), cls: "gold", resets: RUN });
  const haltRow = line(structure.box, "Halt", haltBtn.el);

  const rewriteBtn = confirm.button("Rewrite", { name: "Rewrite", act: () => game.rewrite(), enabled: (s) => oracle.canRewrite(s.oracle), resets: `the Program, ${RUN}` });
  const program = section(root, "Program", rewriteBtn.el);
  const statesRow = glyphed(line(program.box, "States"), ICON.states);
  const cells = grid(program.box, COLUMNS.length);
  for (const name of COLUMNS) cells.appendChild(h("div", "col-head", name));
  const instr: Upgrade[][] = [];
  for (let r = 0; r < INSTRUCTION_COSTS.length; r++) {
    for (let c = 0; c < COLUMNS.length; c++) {
      const spec = INSTRUCTIONS[c][r];
      const cell = upgrade(cells, `${spec.name} · ${spec.text}`, () => game.buyInstruction(c), () => `${ICON.states}${INSTRUCTION_COSTS[r]}`);
      (instr[c] ??= [])[r] = cell;
    }
  }

  const chal = section(root, "Challenges");
  const chalList = chal.box.appendChild(h("div", "chal-list"));
  const chalRows = ORACLE_CHALLENGES.map((spec, i) => {
    const c = i + 1;
    const el = chalList.appendChild(h("div", "chal"));
    const id = h("span", "chal-id", spec.name);
    const done = h("span", "chal-done pips");
    const dots = spec.goals.map(() => done.appendChild(h("i")));
    const gain = h("span", "chal-gain", spec.reward);
    const goal = h("span", "chal-goal");
    const enter = confirm.button("Enter", { name: spec.name, act: () => game.enterOracleChallenge(c), enabled: (s) => oracle.canEnterChallenge(s.oracle, c), resets: RUN });
    const exit = button("Exit", () => game.exitOracleChallenge());
    put(el, id, done, gain, goal, enter.el, exit);
    el.appendChild(h("div", "chal-rules", spec.rule));
    return { el, dots, goal, enter, exit };
  });

  const ringName = (o: Oracle, i: number): string => omega(o.labels[i]);

  const syncRings = (o: Oracle): void => {
    while (rings.length < o.labels.length) {
      const i = rings.length;
      const buy = button("", () => game.buyOracleFreq(i));
      const l = line(ringBox, "", buy);
      rings.push({ el: l.el, label: l.label, value: l.value, buy });
    }
    const ds = oracle.dialsOf(o);
    const fx = oracle.effects(o);
    const top = oracle.topIndex(o);
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const shown = i < o.labels.length;
      setShown(r.el, shown);
      if (!shown) continue;
      setHtml(r.label, ringName(o, i));
      const u = oracle.usableOf(o, ds, i);
      const at = o.pos[i] < 0 ? 0 : u.rank[o.pos[i]];
      const speed = oracle.ringSpeed(o, i, fx);
      setHtml(r.value, `entry ${at}/${u.size} · ${fmt(speed)}/s${o.freq[i] > 0 ? ` · Frequency ${o.freq[i]}` : ""}${i === top && oracle.atEnd(o) ? " · halted" : ""}`);
      setHtmlOf(r.buy, oracle.freqCost(o, i, fx), cyclesCost);
      setOff(r.buy, !oracle.canBuyFreq(o, i));
    }
  };

  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      const now = performance.now();
      cycleMeter.sample(o.cycles, now);
      witMeter.sample(o.witnesses, now);
      const challenge = o.challenge > 0 ? ` · ${ORACLE_CHALLENGES[o.challenge - 1].name}` : "";
      setHtml(machine.value, `${omega(oracle.topLabel(o))}${challenge}`);
      setHtmlOf(cyclesAmt, o.cycles, fmt);
      setHtmlOf(cyclesRate, cycleMeter.rate, gainHtml);
      setHtmlOf(witAmt, o.witnesses, fmt);
      setHtmlOf(witRate, witMeter.rate, gainHtml);

      setShown(autoRow.el, o.limit);
      setToggle(autoBtn, o.auto);
      syncRings(o);

      const next = oracle.nextLabel(o);
      setShown(jumpRow.el, next !== null);
      if (next !== null) {
        setHtml(jumpRow.label, `Hyperjump → ${omega(next)}`);
        setHtmlOf(jumpBtn, oracle.jumpCost(o), witnessCost);
        setOff(jumpBtn, !oracle.canHyperjump(o));
      }
      setShown(jumpAuto, o.limit);
      setToggle(jumpAuto, o.jumpAuto);
      const limitOpen = !o.limit && next === null;
      setShown(limitRow.el, limitOpen);
      if (limitOpen) {
        setHtmlOf(limitRow.value, ORACLE.limitCost, witnessCost);
        limitBtn.update(s);
      }
      setShown(haltRow.el, o.limit && o.challenge === 0);
      if (o.limit) {
        setHtml(haltRow.value, `${omega(oracle.haltNeed(o))} on its last entry · +${oracle.haltGain(o)}${ICON.states}`);
        haltBtn.update(s);
      }

      setShown(program.box, o.limit);
      setShown(chal.box, o.limit);
      if (!o.limit) return;
      rewriteBtn.update(s);
      setHtml(program.value, `${fmt(oracle.spentStates(o))} written`);
      setHtmlOf(statesRow.value, o.states, fmt);
      const live = oracle.running(o);
      for (let c = 0; c < COLUMNS.length; c++) {
        for (let r = 0; r < INSTRUCTION_COSTS.length; r++) {
          const cell = instr[c][r];
          const bought = r < o.program[c];
          setUpgrade(cell, r === o.program[c] && oracle.canBuyInstruction(o, c), bought);
          setClass(cell.el, "idle", bought && r >= live[c]);
        }
      }
      for (let i = 0; i < chalRows.length; i++) {
        const row = chalRows[i];
        const c = i + 1;
        const goal = oracle.challengeGoal(o, c);
        setClass(row.el, "active", o.challenge === c);
        for (let j = 0; j < row.dots.length; j++) setClass(row.dots[j], "won", j < o.completions[i]);
        setText(row.goal, goal === null ? "" : `→ ${bigText(goal)}`);
        setShown(row.enter.el, o.challenge !== c);
        row.enter.update(s);
        setShown(row.exit, o.challenge === c);
      }
    },
  };
}
