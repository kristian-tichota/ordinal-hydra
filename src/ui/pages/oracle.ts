import { COLUMNS, INSTRUCTIONS, INSTRUCTION_COSTS, ORACLE, REPLAYS } from "../../config";
import * as oracle from "../../game/oracle";
import type { Oracle, State } from "../../game/state";
import { type X, html, labelHtml, omega as omegaLabel } from "../../math/extended";
import { ceiling } from "../../math/tape";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText } from "../dom";
import { ICON, fmt, gainHtml, opCost } from "../format";
import { type Upgrade, amountRate, faint, glyphed, grid, line, section, setToggle, setUpgrade, toggle, upgrade } from "../kit";
import type { Page } from "../tabs";

const RATE_KEEP = 0.85;
const omega = (v: X): string => (labelHtml(v) === "1" ? "Ω" : `Ω<sub>${labelHtml(v)}</sub>`);
const cyclesCost = (x: number): string => `${ICON.cycles}${fmt(x)}`;
const RUN = "Cycles, Frequency, and the rings past Ωω";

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
}

/** The milestone strip: every milestone of the tape, passed ones inked, the next one marked. */
class MilestoneStrip {
  readonly el = h("div", "mile-strip");
  private tape = -1;
  private marks: HTMLElement[] = [];
  private passed = -2;

  update(o: Oracle): void {
    if (o.tape !== this.tape) {
      this.tape = o.tape;
      this.el.replaceChildren();
      this.marks = oracle.milestones(o.tape).map((m) => {
        const el = this.el.appendChild(h("span", "mile"));
        el.innerHTML = m.html;
        return el;
      });
      this.passed = -2;
    }
    const at = o.closed ? this.marks.length - 1 : oracle.milestoneAt(o.tape, o.alpha);
    if (at === this.passed) return;
    this.passed = at;
    for (let i = 0; i < this.marks.length; i++) {
      setClass(this.marks[i], "passed", i <= at);
      setClass(this.marks[i], "next", i === at + 1);
    }
    const focus = this.marks[Math.min(this.marks.length - 1, at + 1)];
    if (focus) this.el.scrollTo({ left: focus.offsetLeft - (this.el.clientWidth - focus.offsetWidth) / 2, behavior: "smooth" });
  }
}

/** Creates the Oracle tab: the clock, the rings, the label tape, and the Program. */
export function oraclePage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");

  const machine = section(root, "Oracle Machine");
  const [cyclesAmt, cyclesRate] = amountRate(glyphed(line(machine.box, "Cycles"), ICON.cycles));
  const cycleMeter = new Meter();
  const freqBtn = button("", () => game.buyOracleFreq(0));
  const autoBtn = toggle(() => game.toggleOracleAuto());
  const clockRow = line(machine.box, "Ω₁ Frequency", freqBtn, autoBtn);

  const ringsSec = section(root, "Rings");
  const rings: RingRow[] = [];
  const ringBox = ringsSec.box.appendChild(h("div"));
  const nextRow = faint(line(ringsSec.box, "Next ring"));

  const tapeSec = section(root, "Label Tape");
  const alphaRow = line(tapeSec.box, "Subscript");
  const tapeNext = faint(line(tapeSec.box, "Next"));
  const strip = new MilestoneStrip();
  tapeSec.box.append(strip.el);
  const shorter = confirm.button("−", { name: "Shorter tape", act: () => game.setOracleTape(-1), enabled: (s) => oracle.canRetape(s.oracle, s.oracle.tape - 1), resets: RUN });
  const longer = confirm.button("+", { name: "Longer tape", act: () => game.setOracleTape(1), enabled: (s) => oracle.canRetape(s.oracle, s.oracle.tape + 1), resets: RUN });
  const tapeRow = line(tapeSec.box, "Tape", shorter.el, longer.el);
  const ceilRow = faint(line(tapeSec.box, "Ceiling"));

  const structure = section(root, "Structure");
  const limitBtn = confirm.button("Limit", { name: "Limit", act: () => game.oracleLimit(), enabled: (s) => oracle.canLimit(s.oracle), cls: "gold", resets: "Cycles, Frequency, and Ω₄ to Ω₆" });
  const limitRow = line(structure.box, "", limitBtn.el);
  const haltBtn = confirm.button("Halt", { name: "Halt", act: () => game.oracleHalt(), enabled: (s) => oracle.canHalt(s.oracle), cls: "gold", resets: RUN });
  const haltRow = line(structure.box, "Halt", haltBtn.el);
  const closeBtn = confirm.button("Close", { name: "Close", act: () => game.oracleClose(), enabled: (s) => oracle.canClose(s.oracle), cls: "gold", resets: "the stage: the tape closes into Ω_Ω" });
  const closeRow = line(structure.box, "", closeBtn.el);

  const rewriteBtn = confirm.button("Rewrite", { name: "Rewrite", act: () => game.rewrite(), enabled: (s) => oracle.canRewrite(s.oracle), resets: `the Program, ${RUN}` });
  const program = section(root, "Program", rewriteBtn.el);
  const statesRow = glyphed(line(program.box, "States"), ICON.states);
  const cells = grid(program.box, COLUMNS.length);
  for (const name of COLUMNS) cells.appendChild(h("div", "col-head", name));
  const instr: Upgrade[][] = COLUMNS.map(() => []);
  for (let r = 0; r < INSTRUCTION_COSTS.length; r++) {
    for (let c = 0; c < COLUMNS.length; c++) {
      const spec = INSTRUCTIONS[c][r];
      if (spec) instr[c][r] = upgrade(cells, `${spec.name} · ${spec.text}`, () => game.buyInstruction(c), () => `${ICON.states}${INSTRUCTION_COSTS[r]}`);
      else cells.appendChild(h("div"));
    }
  }

  const syncRings = (o: Oracle): void => {
    while (rings.length < o.labels.length) {
      const l = line(ringBox, "");
      rings.push({ el: l.el, label: l.label, value: l.value });
    }
    const ds = oracle.dialsOf(o);
    const fx = oracle.effects(o);
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const shown = i < o.labels.length;
      setShown(r.el, shown);
      if (!shown) continue;
      setHtml(r.label, omega(oracle.ringLabel(o, i)));
      const u = oracle.usableOf(o, ds, i);
      const at = o.pos[i] < 0 ? 0 : u.rank[o.pos[i]];
      const speed = oracle.ringSpeed(o, i, fx);
      setHtml(r.value, `entry ${at}/${u.size}${speed > 0 ? ` · ${fmt(speed)}/s` : ""}`);
    }
  };

  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      cycleMeter.sample(o.cycles, performance.now());
      setHtml(machine.value, `${omega(oracle.topLabel(o))}${o.closed ? " · closed" : ""}`);
      setHtmlOf(cyclesAmt, o.cycles, fmt);
      setHtmlOf(cyclesRate, cycleMeter.rate, gainHtml);
      setHtml(clockRow.value, `${fmt(oracle.ringSpeed(o, 0))} entries/s · level ${o.freq[0]}`);
      setHtmlOf(freqBtn, oracle.freqCost(o, 0), cyclesCost);
      setOff(freqBtn, !oracle.canBuyFreq(o, 0));
      setShown(autoBtn, o.limit);
      setToggle(autoBtn, o.auto);
      syncRings(o);

      const next = oracle.nextLabel(o);
      setShown(nextRow.el, !o.limit && next !== null);
      if (!o.limit && next !== null) setHtml(nextRow.value, `${omega(next)} when ${omega(oracle.topLabel(o))} completes its dial`);
      setShown(tapeSec.box, o.limit);
      if (o.limit) {
        setText(tapeSec.value, o.closed ? "closed" : o.fromStart ? "run from ω" : "");
        setHtml(alphaRow.value, labelHtml(o.alpha));
        setShown(tapeNext.el, !o.closed);
        setHtml(tapeNext.value, next === null ? "—" : labelHtml(next));
        strip.update(o);
        setText(tapeRow.value, `${o.tape} cells${o.tape === ORACLE.endTape ? " · end tape" : ""}`);
        setHtml(ceilRow.value, o.closed ? omega(ORACLE.closedLabel) : html(ceiling(o.tape)));
        shorter.update(s);
        longer.update(s);
      }
      const limitOpen = !o.limit && next === null;
      setShown(limitRow.el, limitOpen);
      if (limitOpen) {
        setHtml(limitRow.label, `Limit → ${omega(omegaLabel)}`);
        setText(limitRow.value, oracle.atEnd(o) ? "" : "when Ω₆ completes its dial");
        limitBtn.update(s);
      }
      const closeOpen = o.limit && !o.closed && o.tape === ORACLE.endTape;
      setShown(closeRow.el, closeOpen);
      if (closeOpen) {
        setHtml(closeRow.label, `Close → ${omega(ORACLE.closedLabel)}`);
        setText(closeRow.value, oracle.canClose(o) ? "" : "when a run from ω reaches the ceiling");
        closeBtn.update(s);
      }
      setShown(structure.box, limitOpen || (o.limit && !o.closed));
      setShown(haltRow.el, o.limit && !o.closed);
      if (o.limit) {
        setHtml(haltRow.value, `needs ${omega(oracle.haltNeed(o))} · +${oracle.haltGain(o)}${ICON.states}`);
        haltBtn.update(s);
      }

      setShown(program.box, o.limit && !o.closed);
      if (!o.limit || o.closed) return;
      rewriteBtn.update(s);
      setHtml(program.value, `${fmt(oracle.spentStates(o))} written`);
      setHtmlOf(statesRow.value, o.states, fmt);
      for (let c = 0; c < COLUMNS.length; c++) {
        for (let r = 0; r < instr[c].length; r++) setUpgrade(instr[c][r], r === o.program[c] && oracle.canBuyInstruction(o, c), r < o.program[c]);
      }
    },
  };
}

/** Creates the Replays tab: each replay's rule, goal, and reward, with entry and exit. */
export function replaysPage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");
  const sec = section(root, "Replays");
  const list = sec.box.appendChild(h("div", "chal-list"));
  const rows = REPLAYS.map((spec, i) => {
    const r = i + 1;
    const el = list.appendChild(h("div", "chal"));
    const id = h("span", "chal-id", spec.name);
    const done = h("span", "chal-done pips");
    const dots = spec.goals.map(() => done.appendChild(h("i")));
    const gain = h("span", "chal-gain");
    const goal = h("span", "chal-goal");
    const enter = confirm.button("Enter", { name: spec.name, act: () => game.enterReplay(r), enabled: (s) => oracle.canEnterReplay(s, r), resets: "" });
    const exit = button("Exit", () => game.exitReplay());
    put(el, id, done, gain, goal, enter.el, exit);
    el.appendChild(h("div", "chal-rules", spec.rule));
    return { el, dots, gain, goal, enter, exit };
  });
  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      const live = o.replay > 0 ? oracle.replayGoal(s, o.replay) : null;
      setHtml(sec.value, live === null ? "" : `${opCost(s.op)} / ${opCost(live)}`);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const r = i + 1;
        const spec = REPLAYS[i];
        const goal = oracle.replayGoal(s, r);
        const n = o.replays[i] ?? 0;
        setClass(row.el, "active", o.replay === r);
        for (let j = 0; j < row.dots.length; j++) setClass(row.dots[j], "won", j < n);
        setHtml(row.goal, goal === null ? "" : `→ ${opCost(goal)}`);
        setText(row.gain, goal === null ? "" : `Ω₁ speed ×${spec.speed[n]}`);
        setShown(row.enter.el, o.replay !== r && goal !== null);
        row.enter.update(s);
        setShown(row.exit, o.replay === r);
      }
    },
  };
}
