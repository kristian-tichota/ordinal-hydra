import { ORACLE, ORACLE_UPGRADES, REPLAYS } from "../../config";
import * as oracle from "../../game/oracle";
import { replayBoost } from "../../game/rules";
import { toHtml } from "../../math/ordinal";
import type { Oracle, State } from "../../game/state";
import { type X, labelHtml, omega as omegaLabel } from "../../math/extended";
import type { Confirm, Guarded } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText } from "../dom";
import { ICON, fmt, gainHtml } from "../format";
import { type Upgrade, amountRate, glyphed, grid, line, section, setToggle, setUpgrade, toggle, upgrade } from "../kit";
import type { Page } from "../tabs";

const RATE_KEEP = 0.85;
const omega = (v: X): string => (labelHtml(v) === "1" ? "Ω" : `Ω<sub>${labelHtml(v)}</sub>`);
const cyclesCost = (x: number): string => `${ICON.cycles}${fmt(x)}`;
const RUN = "Cycles, Frequency, and the subscript";
const BOOST_RULE = "×2 per tape ceiling this run climbs, rising smoothly.";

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

/** The label tape drawn cell by cell: the run's tape inked, its climb filling the cells; a cell sets the tape to that length. */
class TapeCells {
  readonly el = h("div", "tape-cells");
  private readonly cells: Guarded[];
  private readonly fills: number[];

  constructor(game: Game, confirm: Confirm) {
    this.cells = Array.from({ length: ORACLE.endTape }, (_, i) => {
      const n = i + 1;
      const cell = confirm.button("", { name: `A tape of ${n} cells`, act: () => game.setOracleTape(n), enabled: (s) => oracle.canRetape(s.oracle, n), resets: RUN, cls: "tape-cell", hint: `${n} cells` });
      cell.el.setAttribute("aria-label", `${n} cells`);
      this.el.append(cell.el);
      return cell;
    });
    this.fills = this.cells.map(() => -1);
  }

  update(s: State): void {
    const o = s.oracle;
    const climb = oracle.climbOf(o);
    for (let i = 0; i < this.cells.length; i++) {
      const n = i + 1;
      const cell = this.cells[i];
      cell.update(s);
      setClass(cell.el, "on", n <= o.tape);
      const fill = o.closed || n <= 2 ? 1 : Math.round(Math.min(1, Math.max(0, climb - (n - 3))) * 100) / 100;
      if (fill === this.fills[i]) continue;
      this.fills[i] = fill;
      cell.el.style.setProperty("--fill", String(fill));
    }
  }
}

/** Creates the ITTM tab: Cycles, Frequency, the reset buttons, and the label tape. */
export function oraclePage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");
  const machine = section(root, "ITTM");
  const [cyclesAmt, cyclesRate] = amountRate(glyphed(line(machine.box, "Cycles"), ICON.cycles));
  const cycleMeter = new Meter();
  const freqBtn = button("", () => game.buyOracleFreq(0));
  const autoBtn = toggle(() => game.toggleOracleAuto());
  const clockRow = line(machine.box, "Frequency", freqBtn, autoBtn);
  const limitBtn = confirm.button("Limit", { name: "Limit", act: () => game.oracleLimit(), enabled: (s) => oracle.canLimit(s.oracle), cls: "gold", resets: "Cycles, Frequency, and Ω₄ to Ω₆" });
  const limitRow = line(machine.box, "", limitBtn.el);
  const haltBtn = confirm.button("Halt", { name: "Halt", act: () => game.oracleHalt(), enabled: (s) => oracle.canHalt(s.oracle), cls: "gold", resets: RUN });
  const haltRow = line(machine.box, "Halt", haltBtn.el);
  const closeBtn = confirm.button("Close", { name: "Close", act: () => game.oracleClose(), enabled: (s) => oracle.canClose(s.oracle), cls: "gold", resets: "the stage: the tape closes into Ω_Ω" });
  const closeRow = line(machine.box, "", closeBtn.el);

  const tapeSec = section(root, "Label Tape");
  const alphaRow = line(tapeSec.box, "Subscript");
  const strip = new MilestoneStrip();
  tapeSec.box.append(strip.el);
  const tapeRow = line(tapeSec.box, "Tape");
  const cells = new TapeCells(game, confirm);
  tapeSec.box.append(cells.el);

  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      cycleMeter.sample(o.cycles, performance.now());
      setHtml(machine.value, `${omega(oracle.topLabel(o))}${o.closed ? " · closed" : ""}`);
      setHtmlOf(cyclesAmt, o.cycles, fmt);
      setHtmlOf(cyclesRate, cycleMeter.rate, gainHtml);
      setHtml(clockRow.value, `${fmt(oracle.ringSpeed(o, 0))} steps/s`);
      setHtmlOf(freqBtn, oracle.freqCost(o, 0), cyclesCost);
      setOff(freqBtn, !oracle.canBuyFreq(o, 0));
      setShown(autoBtn, o.limit);
      setToggle(autoBtn, o.auto);

      const next = oracle.nextLabel(o);
      const limitOpen = !o.limit && next === null;
      setShown(limitRow.el, !o.limit);
      if (!o.limit) {
        setHtml(limitRow.label, limitOpen ? `Limit → ${omega(omegaLabel)}` : `Next ring ${next ? omega(next) : ""}`);
        setShown(limitBtn.el, limitOpen);
        setText(limitRow.value, limitOpen && !oracle.atEnd(o) ? "when Ω₆ completes its dial" : "");
        limitBtn.update(s);
      }
      setShown(haltRow.el, o.limit && !o.closed);
      if (o.limit) {
        setHtml(haltRow.value, `needs ${omega(oracle.haltNeed(o))} · +${oracle.haltGain(o)}${ICON.states}`);
        haltBtn.update(s);
      }
      const closeOpen = o.limit && !o.closed && o.tape === ORACLE.endTape;
      setShown(closeRow.el, closeOpen);
      if (closeOpen) {
        setHtml(closeRow.label, `Close → ${omega(ORACLE.closedLabel)}`);
        setText(closeRow.value, oracle.canClose(o) ? "" : "at the ceiling");
        closeBtn.update(s);
      }

      setShown(tapeSec.box, o.limit);
      if (!o.limit) return;
      setHtml(alphaRow.value, o.closed ? omega(ORACLE.closedLabel) : `${labelHtml(o.alpha)}${next ? ` → ${labelHtml(next)}` : ""}`);
      strip.update(o);
      setText(tapeRow.value, `${o.tape} cells`);
      cells.update(s);
    },
  };
}

/** Creates the Upgrades tab: States, the replay upgrades, and the refund. */
export function upgradesPage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");
  const refund = confirm.button("Refund", { name: "Refund", act: () => game.refundOracle(), enabled: (s) => oracle.canRefund(s.oracle), resets: RUN });
  const sec = section(root, "Upgrades", refund.el);
  const statesRow = glyphed(line(sec.box, "States"), ICON.states);
  const list = grid(sec.box, 2);
  const ups: Upgrade[] = ORACLE_UPGRADES.map((u, i) => upgrade(list, u.text, () => game.buyOracleUpgrade(i), () => `${ICON.states}${u.cost}`));
  return {
    root,
    update: (s: State) => {
      const o = s.oracle;
      refund.update(s);
      setHtmlOf(statesRow.value, o.states, fmt);
      for (let i = 0; i < ups.length; i++) setUpgrade(ups[i], oracle.canBuyUpgrade(o, i), o.owned[i]);
    },
  };
}

/** Creates the Replays tab: each replay's rule, goal, and reward, with entry and exit. */
export function replaysPage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");
  const sec = section(root, "Replays");
  const boost = h("span", "grow");
  sec.box.append(put(h("div", "row stack"), put(h("div", "grow"), put(h("div", "stack-head"), h("span", "name", "Tier 1 in replays"), boost), h("div", "note", BOOST_RULE))));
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
      setHtml(boost, `×${fmt(replayBoost(s))}`);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const r = i + 1;
        const spec = REPLAYS[i];
        const goal = oracle.replayGoal(s, r);
        const n = o.replays[i] ?? 0;
        setClass(row.el, "active", o.replay === r);
        for (let j = 0; j < row.dots.length; j++) setClass(row.dots[j], "won", j < n);
        setHtml(row.goal, goal === null ? "" : `→ ${toHtml(goal)}`);
        setText(row.gain, goal === null ? "" : `Ω₁ speed ×${spec.speed[n]}`);
        setShown(row.enter.el, o.replay !== r && goal !== null);
        row.enter.update(s);
        setShown(row.exit, o.replay === r);
      }
    },
  };
}
