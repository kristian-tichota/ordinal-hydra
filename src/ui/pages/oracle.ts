import { COLUMNS, INSTRUCTIONS, INSTRUCTION_COSTS, ORACLE, ORACLE_CHALLENGES, ORACLE_RULES } from "../../config";
import * as oracle from "../../game/oracle";
import type { Oracle, State } from "../../game/state";
import { type X, cmp, html, labelHtml, omega as omegaLabel } from "../../math/extended";
import { ceiling, tape, tapeReady } from "../../math/tape";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText } from "../dom";
import { ICON, fmt, gainHtml } from "../format";
import { type Upgrade, amountRate, faint, glyphed, grid, line, section, setToggle, setUpgrade, toggle, upgrade } from "../kit";
import type { Page } from "../tabs";

const RATE_KEEP = 0.85;
const HALTED = ["", "halted: a ring stood on its banned place", "halted: Ω₁ is out of steps", "halted: no purchase before this subscript"];
const ENDED = "halted: the run ended";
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

/** Returns why the active run halted, in its Challenge's words. */
function haltText(o: Oracle): string {
  if (o.halted !== oracle.TIMED || o.challenge !== oracle.BEAVER) return HALTED[o.halted];
  return oracle.challengeGoal(o, oracle.BEAVER) === null ? ENDED : `${ENDED} before the goal`;
}

/** Returns Busy Beaver's readout: the clock, the goal passed, or a full tape's frozen clock. */
function beaverStatus(o: Oracle): string {
  if (oracle.stalled(o)) return "tape full: clock stopped";
  const goal = oracle.challengeGoal(o, oracle.BEAVER);
  const left = `${fmt(Math.ceil(o.clock))} s`;
  return goal !== null && cmp(oracle.topLabel(o), goal) >= 0 ? `past the goal: completes when the run ends in ${left}` : `run ends in ${left}`;
}

/** Names a Program by its instructions, W1M2 style. */
function programName(p: readonly number[], gap = ""): string {
  return p.map((d, c) => (d > 0 || gap ? `${COLUMNS[c][0]}${d}` : "")).join(gap) || "W0M0Q0";
}

/** Returns Challenge c's goal label at completion k: the goal and any Ω₁ step budget. */
function goalHtml(c: number, k: number, goal: X): string {
  const steps = oracle.fixedStepBudget(c, k);
  const within = Number.isFinite(steps) ? `within ${fmt(steps)} Ω₁ steps` : "";
  if (c === oracle.CHAITIN) return `→ ${ORACLE_RULES.chaitinGoal[k]} Programs${within && `<small>each ${within}</small>`}`;
  return `→ ${c === oracle.BEAVER ? "end at or past " : ""}${omega(goal)}${within && `<small>${within}</small>`}`;
}

/** Returns the active Challenge's live readout, or why its run halted. */
function runStatus(o: Oracle): string {
  const c = o.challenge;
  if (c === 0) return "";
  if (o.halted > 0) return haltText(o);
  if (c === oracle.HALTING) return `next subscript: ${oracle.unpaid(o) ? "halts" : "allowed"}`;
  if (c === oracle.RECURSION) return `next subscript: ${programName(oracle.liveProgram(o, o.runWrites + 1), " ")} · ${fmt(oracle.stepsLeft(o))} Ω₁ steps left`;
  if (c === oracle.BEAVER) return beaverStatus(o);
  if (c === oracle.KOLMOGOROV) return Number.isFinite(oracle.writeBudget(o)) ? `${o.runWrites}/${fmt(oracle.writeBudget(o))} subscripts` : `${fmt(oracle.stepsLeft(o))} Ω₁ steps left`;
  if (c === oracle.CHAITIN) {
    const code = oracle.programCode(o.program);
    const clash = oracle.clash(o);
    const verdict = clash < 0 ? "new" : clash === code ? "already collected" : `${oracle.inside(code, clash) ? "inside" : "holds"} ${programName(oracle.programOf(clash))}`;
    const steps = Number.isFinite(oracle.stepBudget(o)) ? ` · ${fmt(oracle.stepsLeft(o))} Ω₁ steps left` : "";
    const count = oracle.challengeGoal(o, c) === null ? "" : `${o.counted.length}/${oracle.chaitinGoal(o)} Programs · `;
    return `${count}this one: ${verdict}${steps}`;
  }
  return "";
}

/** Creates the Oracle tab: the clock, the rings, the Program, and the Challenges. */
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
  const markRow = faint(line(tapeSec.box, "Landmark"));
  const runRow = line(tapeSec.box, "Run");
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
  const instr: Upgrade[][] = [];
  for (let r = 0; r < INSTRUCTION_COSTS.length; r++) {
    for (let c = 0; c < COLUMNS.length; c++) {
      const spec = INSTRUCTIONS[c][r];
      (instr[c] ??= [])[r] = upgrade(cells, `${spec.name} · ${spec.text}`, () => game.buyInstruction(c), () => `${ICON.states}${INSTRUCTION_COSTS[r]}`);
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
      const ban = oracle.banned(o, i);
      setHtml(r.value, `entry ${at}/${u.size}${speed > 0 ? ` · ${fmt(speed)}/s` : ""}${ban >= 0 ? ` · banned ${ban}` : ""}`);
    }
  };

  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      cycleMeter.sample(o.cycles, performance.now());
      const challenge = o.closed ? " · closed" : o.challenge > 0 ? ` · ${ORACLE_CHALLENGES[o.challenge - 1].name}` : "";
      setHtml(machine.value, `${omega(oracle.topLabel(o))}${challenge}`);
      setHtmlOf(cyclesAmt, o.cycles, fmt);
      setHtmlOf(cyclesRate, cycleMeter.rate, gainHtml);
      const cap = oracle.effects(o).freqCap;
      setHtml(clockRow.value, `${fmt(oracle.ringSpeed(o, 0))} entries/s · level ${o.freq[0]}${Number.isFinite(cap) ? `/${cap}` : ""}`);
      setHtmlOf(freqBtn, oracle.freqCost(o, 0), cyclesCost);
      setOff(freqBtn, !oracle.canBuyFreq(o, 0));
      setShown(autoBtn, o.limit);
      setToggle(autoBtn, o.auto);
      syncRings(o);

      const next = !o.limit || tapeReady(o.tape) ? oracle.nextLabel(o) : null;
      setShown(nextRow.el, !o.limit && next !== null);
      if (!o.limit && next !== null) setHtml(nextRow.value, `${omega(next)} when ${omega(oracle.topLabel(o))} completes its dial`);
      const ready = o.limit && tapeReady(o.tape);
      setShown(tapeSec.box, ready);
      if (ready) {
        const list = tape(o.tape);
        setText(tapeSec.value, o.closed ? "closed" : `entry ${oracle.tapeRank(o) + 1}/${list.length}`);
        setHtml(alphaRow.value, labelHtml(o.alpha));
        setShown(tapeNext.el, !o.closed);
        setHtml(tapeNext.value, next === null ? "—" : labelHtml(next));
        const mark = oracle.landmarkAt(o.alpha);
        setShown(markRow.el, !o.closed);
        setHtml(markRow.value, `${mark.last ? oracle.landmarkHtml(mark.last) : "—"} → ${mark.next ? oracle.landmarkHtml(mark.next) : omega(ORACLE.closedLabel)}`);
        const status = runStatus(o);
        setShown(runRow.el, !o.closed && status !== "");
        setText(runRow.value, status);
        setText(tapeRow.value, `${o.tape} cells · ${list.length} entries · longest ${oracle.maxTape(o)}`);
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
      const closeOpen = o.limit && !o.closed && o.challenge === 0 && o.tape === ORACLE.maxTape;
      setShown(closeRow.el, closeOpen);
      if (closeOpen) {
        setHtml(closeRow.label, `Close → ${omega(ORACLE.closedLabel)}`);
        setHtml(closeRow.value, oracle.canClose(o) ? "" : `after every entry from ω · ${fmt(o.runWrites)}/${fmt(oracle.closeWrites())}`);
        closeBtn.update(s);
      }
      setShown(structure.box, limitOpen || (o.limit && !o.closed && o.challenge === 0));
      setShown(haltRow.el, o.limit && !o.closed && o.challenge === 0);
      if (o.limit) {
        setHtml(haltRow.value, `needs ${omega(oracle.haltNeed(o))} · +${oracle.haltGain(o)}${ICON.states}`);
        haltBtn.update(s);
      }

      setShown(program.box, o.limit && !o.closed);
      if (!o.limit || o.closed) return;
      rewriteBtn.update(s);
      setHtml(program.value, `${fmt(oracle.spentStates(o))} written`);
      setHtmlOf(statesRow.value, o.states, fmt);
      const live = oracle.liveProgram(o).slice();
      for (let c = 0; c < COLUMNS.length; c++) {
        for (let r = 0; r < INSTRUCTION_COSTS.length; r++) {
          const cell = instr[c][r];
          setUpgrade(cell, r === o.program[c] && oracle.canBuyInstruction(o, c), r < live[c]);
        }
      }
    },
  };
}

/** Creates the Oracle Challenges tab: each Challenge's rule, reward, and goal. */
export function machineChallengesPage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");
  const chal = section(root, "Challenges");
  const chalList = chal.box.appendChild(h("div", "chal-list"));
  const rows = ORACLE_CHALLENGES.map((spec, i) => {
    const c = i + 1;
    const el = chalList.appendChild(h("div", "chal"));
    const id = h("span", "chal-id", spec.name);
    const done = h("span", "chal-done pips");
    const dots = spec.goals.map(() => done.appendChild(h("i")));
    const gain = h("span", "chal-gain");
    const goal = h("span", "chal-goal");
    const enter = confirm.button("Enter", { name: spec.name, act: () => game.enterOracleChallenge(c), enabled: (s) => oracle.canEnterChallenge(s.oracle, c), resets: RUN });
    const exit = button("Exit", () => game.exitOracleChallenge());
    put(el, id, done, gain, goal, enter.el, exit);
    const rules = el.appendChild(h("div", "chal-rules"));
    return { el, dots, gain, goal, enter, exit, rules };
  });
  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      setHtml(chal.value, o.challenge > 0 ? `${omega(oracle.topLabel(o))} · ${ORACLE_CHALLENGES[o.challenge - 1].name}` : "");
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const c = i + 1;
        const goal = oracle.challengeGoal(o, c);
        setClass(row.el, "active", o.challenge === c);
        for (let j = 0; j < row.dots.length; j++) setClass(row.dots[j], "won", j < o.completions[i]);
        const spec = ORACLE_CHALLENGES[i];
        const at = Math.min(o.completions[i], spec.rules.length - 1);
        setHtml(row.goal, goal === null ? "" : goalHtml(c, at, goal));
        setText(row.gain, goal === null ? "" : spec.rewards[o.completions[i]].text);
        setText(row.rules, o.challenge === c && o.halted > 0 ? `${spec.rules[at]} · ${haltText(o)}` : spec.rules[at]);
        setShown(row.enter.el, o.challenge !== c);
        row.enter.update(s);
        setShown(row.exit, o.challenge === c);
      }
    },
  };
}
