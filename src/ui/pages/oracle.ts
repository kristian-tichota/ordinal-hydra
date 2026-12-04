import { ORACLE } from "../../config";
import { alignCost, alignMult, alignUnlocked, canBuyOracleAlign, canBuyOracleCompress, canBuyOracleFreq, canBuyOracleRing, canFoldOracle, carryBase, compressCost, compressUnlocked, cycleRate, focusUnlocked, focusZone, foldCost, foldMult, freqCost, maxCompress, nextRingCost, oracleBase, oracleProgress, outerPeriod, ringSpeed, witnessPerCollapse, witnessRate } from "../../game/oracle";
import type { Oracle } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setHtml, setHtmlOf, setOff, setShown, setText } from "../dom";
import { ICON, duration, fmt, gainHtml, times } from "../format";
import { amountRate, faint, glyphed, line, section, setPicked } from "../kit";
import type { Page } from "../tabs";

function carryText(o: Oracle): string {
  const parts: number[] = [];
  for (let k = 2; k <= o.rings; k++) parts.push(carryBase(o, k));
  return parts.join(" · ");
}

function focusText(o: Oracle): string {
  const zone = focusZone(o);
  if (zone === "inner") return `Inner ring Ω₁ · ${times(ORACLE.innerFocusSpeed, 1)} speed · ${times(ORACLE.innerFocusCycles, 1)} Cycles`;
  if (zone === "outer") return `Outer ring Ω${o.rings} · ${times(ORACLE.outerFocusWitness, 1)} Witnesses per collapse`;
  if (zone === "mid") return `Intermediate ring Ω${o.focus} · ${times(ORACLE.midFocusSpeed, 1)} outer speed · ${times(ORACLE.midFocusAlign, 1)} Alignment`;
  return "Select a ring to assign Oracle Focus.";
}

function periodText(sec: number): string {
  return sec < 10 ? `${sec.toFixed(2)} s` : duration(sec);
}

/** Creates the Oracle meta-stage page for Stage 1 (Ω₃ to Ω_ω). */
export function oraclePage(game: Game, confirm: Confirm): Page {
  const root = h("div", "page oracle-page");

  const res = section(root, "Oracle Machine");
  const [cyclesAmt, cyclesRate] = amountRate(glyphed(line(res.box, "Cycles"), ICON.cycles));
  const [witAmt, witRate] = amountRate(glyphed(line(res.box, "Witnesses"), ICON.witnesses));
  const periodLine = faint(line(res.box, "Collapse Period"));
  const boundLine = faint(line(res.box, "Proof Bound"));
  const bar = h("div", "bar");
  const barFill = bar.appendChild(h("i"));
  res.box.append(bar);

  const tuning = section(root, "Ring Tuning");
  const freqBtn = button("", () => game.buyOracleFreq());
  const freqRow = line(tuning.box, "Base Frequency", freqBtn);
  const compBtn = button("", () => game.buyOracleCompress());
  const compRow = line(tuning.box, "Meridian Compression", compBtn);
  const alignBtn = button("", () => game.buyOracleAlign());
  const alignRow = line(tuning.box, "Alignment Amplifier", alignBtn);

  const focusSec = section(root, "Oracle Focus");
  const focusPicks = h("div", "picks");
  const ringBtns: HTMLButtonElement[] = [];
  for (let k = 1; k <= ORACLE.maxRings; k++) {
    const b = button(`Ω${k}`, () => game.setOracleFocus(k));
    ringBtns.push(b);
    focusPicks.append(b);
  }
  const focusNote = h("div", "note faint");
  put(focusSec.box, focusPicks, focusNote);

  const struct = section(root, "Structure");
  const ringBtn = button("", () => game.buyOracleRing(), "primary");
  const ringRow = line(struct.box, "Next Ring", ringBtn);
  const foldBtn = confirm.button("Limit Fold → Ωω", {
    name: "Limit Fold",
    act: () => game.foldOracle(),
    enabled: canFoldOracle,
    cls: "gold",
    resets: "finite rings, Cycles, Witnesses, and ring tuning",
  });
  const foldRow = line(struct.box, "Limit Fold", foldBtn.el);
  const foldedNote = h("div", "note faint");
  struct.box.append(foldedNote);

  let lastFill = -1;

  return {
    root,
    update: (s) => {
      const o = s.oracle;
      setHtml(res.value, o.folded ? `Ω<sub>ω</sub> · Base ${oracleBase(o)} · ×${fmt(foldMult(o))}` : `Ω<sub>${o.rings}</sub> · Base ${oracleBase(o)}`);
      setHtmlOf(cyclesAmt, o.cycles, fmt);
      setHtmlOf(cyclesRate, cycleRate(o), gainHtml);
      setHtmlOf(witAmt, o.witnesses, fmt);
      setHtmlOf(witRate, witnessRate(o), gainHtml);

      const per = outerPeriod(o);
      setHtml(periodLine.value, `${periodText(per)} · +${fmt(witnessPerCollapse(o))} ${ICON.witnesses}`);

      const prog = oracleProgress(o);
      setHtml(boundLine.value, o.folded ? `Ω<sub>ω</sub> (Fold ${o.folds})` : `${Math.round(prog * 100)}% → ψ(ε<sub>Ω<sub>${o.rings}</sub>+1</sub>)`);
      const fillPct = Math.round(prog * 1000) / 10;
      if (fillPct !== lastFill) {
        lastFill = fillPct;
        barFill.style.width = `${fillPct}%`;
      }

      setHtml(freqRow.value, `${ringSpeed(o, 1).toFixed(2)} rev/s`);
      setHtml(freqBtn, `${ICON.cycles}${fmt(freqCost(o))}`);
      setOff(freqBtn, !canBuyOracleFreq(s));

      const showComp = compressUnlocked(o);
      setShown(compRow.el, showComp);
      if (showComp) {
        const capped = o.compress >= maxCompress(o);
        setText(compRow.value, `${carryText(o)} · base ${oracleBase(o)}`);
        setHtml(compBtn, capped ? "Min" : `${ICON.cycles}${fmt(compressCost(o))}`);
        setOff(compBtn, !canBuyOracleCompress(s));
      }

      const showAlign = alignUnlocked(o);
      setShown(alignRow.el, showAlign);
      if (showAlign) {
        setHtml(alignRow.value, times(alignMult(o), 2));
        setHtml(alignBtn, `${ICON.cycles}${fmt(alignCost(o))}`);
        setOff(alignBtn, !canBuyOracleAlign(s));
      }

      const showFocus = focusUnlocked(o);
      setShown(focusSec.box, showFocus);
      if (showFocus) {
        for (let i = 0; i < ringBtns.length; i++) {
          const k = i + 1;
          setShown(ringBtns[i], k <= o.rings);
          setPicked(ringBtns[i], o.focus === k);
        }
        setText(focusNote, focusText(o));
      }

      const canAddRing = o.rings < ORACLE.maxRings;
      setShown(ringRow.el, canAddRing);
      if (canAddRing) {
        const nextPeriod = per * ORACLE.baseCarry;
        setHtml(ringRow.label, `Construct Ω<sub>${o.rings + 1}</sub>`);
        setHtml(ringRow.value, `period → ${periodText(nextPeriod)}`);
        setHtml(ringBtn, `${ICON.witnesses}${fmt(nextRingCost(o))}`);
        setOff(ringBtn, !canBuyOracleRing(s));
      }

      const showFold = o.rings >= ORACLE.maxRings;
      setShown(foldRow.el, showFold);
      if (showFold) {
        setHtml(foldRow.value, `${ICON.witnesses}${fmt(foldCost(o))} · ${times(ORACLE.foldBonus, 1)} permanent`);
        foldBtn.update(s);
      }

      setShown(foldedNote, o.folded);
      if (o.folded) {
        setText(foldedNote, `Stage 1 complete at Ωω (${o.folds} fold${o.folds === 1 ? "" : "s"}).`);
      }
    },
  };
}
