import type { Application, Ticker } from "pixi.js";
import { type CyclicFrame, type TransitionMode, adaptiveSteps, cyclicSequence, denseLadder, transitionDuration } from "../game/oracle";
import * as Bu from "../math/buchholz";
import { termTree } from "../math/psi";
import { button, h, put, setHtml, setText } from "../ui/dom";
import { setPicked } from "../ui/kit";
import { Fx } from "./fx";
import { HydraView } from "./hydra";
import { EXCITED, HAPPY } from "./mood";
import type { Textures } from "./textures";
import { TreeBuf, buildPsi } from "./tree";

const TRANSITIONS = [3, 4, 5, 6, 7] as const;
const BASES = [10, 6, 4, 3] as const;
const PERIODS: readonly { label: string; sec: number }[] = [
  { label: "8 s · Slow", sec: 8 },
  { label: "3 s · Medium", sec: 3 },
  { label: "1.2 s · Fast", sec: 1.2 },
  { label: "0.45 s · Rapid", sec: 0.45 },
];

interface Metrics {
  nodes: number;
  heads: number;
  depth: number;
  spines: number;
}

function measure(buf: TreeBuf): Metrics {
  let heads = 0;
  let depth = 0;
  let spines = 0;
  for (let i = 1; i < buf.count; i++) {
    if (buf.kids[i] === 0) heads++;
    if (buf.depth[i] > depth) depth = buf.depth[i];
    if (buf.parent[i] === 0) spines++;
  }
  return { nodes: buf.count, heads, depth, spines };
}

interface Pane {
  readonly mode: TransitionMode;
  readonly view: HydraView;
  readonly fx: Fx;
  readonly buf: TreeBuf;
  readonly expr: HTMLElement;
  readonly meta: HTMLElement;
  active: boolean;
  elapsed: number;
  duration: number;
  steps: readonly number[];
  cyclic: readonly CyclicFrame[];
  shownIdx: number;
  compressed: boolean;
  ring: number;
}

function applyTerm(pane: Pane, term: Bu.B, animate: boolean, labelBase: number): Metrics {
  pane.view.setLabelBase(labelBase);
  buildPsi(pane.buf, termTree(term));
  pane.view.apply(pane.buf, animate);
  setHtml(pane.expr, `H<sub>${Bu.termHtml(term, 2)}</sub>(${labelBase})`);
  return measure(pane.buf);
}

/** Boots the real-renderer side-by-side comparison stage for Ω_n → Ω_{n+1} transitions. */
export function startCompare(app: Application, tex: Textures, initialDark: boolean): void {
  let dark = initialDark;
  let fromRing = 4;
  let labelBase: number = BASES[0];
  let periodSec = PERIODS[0].sec;
  let auto = true;
  let autoCarry = 0.6;
  let manualStep = -1;
  let simTime = 0;

  const makePane = (mode: TransitionMode, title: string): { pane: Pane; header: HTMLElement } => {
    const view = new HydraView(tex);
    const fx = new Fx(tex);
    app.stage.addChild(view.world, fx.layer);
    const header = h("div", "cmp-pane-head");
    const kicker = h("div", "cmp-kicker", title);
    const expr = h("div", "cmp-expr");
    const meta = h("div", "cmp-meta faint");
    put(header, kicker, expr, meta);
    return {
      header,
      pane: { mode, view, fx, buf: new TreeBuf(), expr, meta, active: false, elapsed: 0, duration: 1, steps: [], cyclic: [], shownIdx: -1, compressed: false, ring: fromRing },
    };
  };

  const left = makePane("expand", "1. Expansion and Compression");
  const mid = makePane("snapshots", "2. Adaptive Intermediate Snapshots");
  const right = makePane("cyclic", "3. Cyclic Growth");
  const panes = [left.pane, mid.pane, right.pane];

  const appRoot = document.getElementById("app")!;
  appRoot.className = "compare-root";

  const bar = h("header", "cmp-bar");
  const topRow = h("div", "cmp-row");
  const titleEl = h("strong", "cmp-title", "Hydra Transition Comparison");
  const triggerBtn = button("Trigger (Space)", () => startTransition(), "primary");
  const autoBtn = button("Auto: On", () => {
    auto = !auto;
    manualStep = -1;
    syncPills();
    autoBtn.textContent = auto ? "Auto: On" : "Auto: Off";
  });
  const themeBtn = button("", () => setTheme(!dark));
  const oracleBtn = button("Open Oracle (Ω₃)", () => {
    location.search = "?debug&oracle";
  });
  put(topRow, titleEl, put(h("div", "cmp-actions"), triggerBtn, autoBtn, themeBtn, oracleBtn));

  const ctrlRow = h("div", "cmp-row cmp-controls");
  const transPicks = h("div", "picks");
  const transBtns = TRANSITIONS.map((n) => {
    const b = button(`Ω${n} → Ω${n + 1}`, () => {
      fromRing = n;
      manualStep = -1;
      syncPills();
      startTransition();
    });
    transPicks.append(b);
    return b;
  });

  const periodPicks = h("div", "picks");
  const periodBtns = PERIODS.map((p) => {
    const b = button(p.label, () => {
      periodSec = p.sec;
      manualStep = -1;
      autoCarry = 0;
      syncPills();
      startTransition();
    });
    periodPicks.append(b);
    return b;
  });

  const stepPicks = h("div", "picks");
  const stepBtns: HTMLButtonElement[] = [];
  for (let i = 0; i <= 9; i++) {
    const label = i === 0 ? "Ωn" : i === 9 ? "Ωn+1" : String(i);
    const b = button(label, () => {
      auto = false;
      autoBtn.textContent = "Auto: Off";
      manualStep = i;
      syncPills();
      showManualStep(i);
    });
    stepPicks.append(b);
    stepBtns.push(b);
  }

  const basePicks = h("div", "picks");
  const baseBtns = BASES.map((bVal) => {
    const b = button(String(bVal), () => {
      labelBase = bVal;
      syncPills();
      if (manualStep >= 0) showManualStep(manualStep);
      else startTransition();
    });
    basePicks.append(b);
    return b;
  });

  put(
    ctrlRow,
    put(h("div", "cmp-group"), h("span", "cmp-label", "Transition"), transPicks),
    put(h("div", "cmp-group"), h("span", "cmp-label", "Label Base"), basePicks),
    put(h("div", "cmp-group"), h("span", "cmp-label", "Ring Period"), periodPicks),
    put(h("div", "cmp-group"), h("span", "cmp-label", "Inspect Step"), stepPicks),
  );
  put(bar, topRow, ctrlRow);

  const headsOverlay = h("div", "cmp-overlay");
  put(headsOverlay, left.header, mid.header, right.header);
  const divider1 = h("div", "cmp-divider");
  const divider2 = h("div", "cmp-divider cmp-divider-2");
  put(appRoot, bar, headsOverlay, divider1, divider2);

  function setTheme(next: boolean): void {
    dark = next;
    document.documentElement.dataset["theme"] = dark ? "dark" : "light";
    themeBtn.textContent = dark ? "Light" : "Dark";
    for (const p of panes) p.view.setTheme(dark);
  }

  function syncPills(): void {
    TRANSITIONS.forEach((n, i) => setPicked(transBtns[i], fromRing === n));
    BASES.forEach((bVal, i) => setPicked(baseBtns[i], labelBase === bVal));
    PERIODS.forEach((p, i) => setPicked(periodBtns[i], periodSec === p.sec));
    stepBtns.forEach((b, i) => setPicked(b, manualStep === i));
  }

  function fit(): void {
    const barBottom = bar.getBoundingClientRect().bottom;
    const top = Math.max(barBottom + 64, 156);
    const hAvail = Math.max(180, window.innerHeight - top);
    const third = window.innerWidth / 3;
    left.pane.view.setViewport(0, top, third, hAvail);
    mid.pane.view.setViewport(third, top, third, hAvail);
    right.pane.view.setViewport(third * 2, top, third, hAvail);
    divider1.style.top = `${barBottom}px`;
    divider2.style.top = `${barBottom}px`;
    headsOverlay.style.top = `${barBottom + 8}px`;
  }

  function showManualStep(step: number): void {
    const ladder = denseLadder(fromRing);
    const term = step === 9 ? Bu.psi(0, Bu.big(fromRing + 1)) : ladder[Math.min(ladder.length - 1, step)];
    for (const pane of panes) {
      pane.active = false;
      const m = applyTerm(pane, term, true, labelBase);
      setText(
        pane.meta,
        step === 9
          ? `Compact target ψ(Ω${fromRing + 1}) · ${m.nodes} nodes · ${m.heads} head · depth ${m.depth}`
          : `Step ${step}/8 · ${m.spines} spines · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`,
      );
    }
  }

  function startTransition(): void {
    manualStep = -1;
    syncPills();
    autoCarry = 0;
    const ladder = denseLadder(fromRing);
    for (const pane of panes) {
      pane.ring = fromRing;
      pane.steps = adaptiveSteps(periodSec, pane.mode);
      pane.cyclic = pane.mode === "cyclic" ? cyclicSequence(fromRing, periodSec) : [];
      pane.duration = transitionDuration(periodSec, pane.mode);
      pane.elapsed = 0;
      pane.shownIdx = -1;
      pane.compressed = false;
      pane.active = true;
      const first = pane.mode === "cyclic" ? pane.cyclic[0].term : ladder[pane.steps[0]];
      const m = applyTerm(pane, first, pane.mode !== "snapshots", labelBase);
      pane.shownIdx = 0;
      if (pane.mode === "cyclic") {
        setText(pane.meta, `Wave 1 · 1/${pane.cyclic.length} (${pane.duration.toFixed(2)} s) · ${m.nodes} nodes · ${m.heads} heads`);
      } else {
        setText(
          pane.meta,
          pane.mode === "expand"
            ? `Expanding 1/${pane.steps.length} (${pane.duration.toFixed(2)} s) · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`
            : `Snapshot 1/${pane.steps.length} (${pane.duration.toFixed(2)} s) · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`,
        );
      }
    }
  }

  function stepPane(pane: Pane, dt: number): void {
    if (!pane.active) return;
    pane.elapsed += dt;
    const ladder = denseLadder(pane.ring);
    const total = pane.duration;

    if (pane.mode === "expand") {
      const expandEnd = total * 0.72;
      const holdEnd = total * 0.88;
      if (pane.elapsed < expandEnd) {
        const idx = Math.min(pane.steps.length - 1, Math.floor((pane.elapsed / expandEnd) * pane.steps.length));
        if (idx > pane.shownIdx) {
          pane.shownIdx = idx;
          const m = applyTerm(pane, ladder[pane.steps[idx]], true, labelBase);
          if (idx === pane.steps.length - 1) {
            const root = pane.view.rootScreen();
            pane.view.feel(EXCITED, 0.75, root.x, root.y - 40, 0.8);
          }
          setText(pane.meta, `Expanding ${idx + 1}/${pane.steps.length} · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`);
        }
      } else if (pane.elapsed < holdEnd) {
        if (pane.shownIdx < pane.steps.length - 1) {
          pane.shownIdx = pane.steps.length - 1;
          const m = applyTerm(pane, ladder[pane.steps[pane.shownIdx]], true, labelBase);
          setText(pane.meta, `Peak dense · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`);
        }
      } else if (!pane.compressed) {
        pane.compressed = true;
        const root = pane.view.rootScreen();
        pane.view.collectHeads();
        for (let i = 0; i < pane.view.popCount; i++) {
          pane.fx.pop(pane.view.popX[i], pane.view.popY[i], 14, pane.view.popTint[i], root.x, root.y, 1);
        }
        const m = applyTerm(pane, Bu.psi(0, Bu.big(pane.ring + 1)), true, labelBase);
        pane.view.feel(HAPPY, 0.7, root.x, root.y, 1.0);
        setText(pane.meta, `Compressed → ψ(Ω${pane.ring + 1}) · ${m.nodes} nodes · ${m.heads} head · ${pane.steps.length} dense stages`);
        pane.active = false;
      }
      return;
    }

    if (pane.mode === "cyclic") {
      const waveEnd = total * 0.88;
      if (pane.elapsed < waveEnd) {
        const idx = Math.min(pane.cyclic.length - 1, Math.floor((pane.elapsed / waveEnd) * pane.cyclic.length));
        if (idx > pane.shownIdx) {
          pane.shownIdx = idx;
          const frame = pane.cyclic[idx];
          if (frame.fold) {
            const root = pane.view.rootScreen();
            pane.view.collectHeads();
            for (let i = 0; i < pane.view.popCount; i += 2) {
              pane.fx.pop(pane.view.popX[i], pane.view.popY[i], 10, pane.view.popTint[i], root.x, root.y, 1);
            }
          }
          const m = applyTerm(pane, frame.term, true, labelBase);
          setText(pane.meta, `${frame.fold ? `Sub-fold ${frame.wave}` : `Wave ${frame.wave}`} · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`);
        }
      } else if (!pane.compressed) {
        pane.compressed = true;
        const root = pane.view.rootScreen();
        pane.view.collectHeads();
        for (let i = 0; i < pane.view.popCount; i++) {
          pane.fx.pop(pane.view.popX[i], pane.view.popY[i], 14, pane.view.popTint[i], root.x, root.y, 1);
        }
        const m = applyTerm(pane, Bu.psi(0, Bu.big(pane.ring + 1)), true, labelBase);
        pane.view.feel(HAPPY, 0.7, root.x, root.y, 1.0);
        const waves = pane.cyclic[pane.cyclic.length - 1]?.wave ?? 1;
        setText(pane.meta, `Collapsed → ψ(Ω${pane.ring + 1}) · ${waves} wave${waves === 1 ? "" : "s"} · ${m.nodes} nodes`);
        pane.active = false;
      }
      return;
    }

    const snapEnd = total * 0.86;
    if (pane.elapsed < snapEnd) {
      const idx = Math.min(pane.steps.length - 1, Math.floor((pane.elapsed / snapEnd) * pane.steps.length));
      if (idx > pane.shownIdx) {
        pane.shownIdx = idx;
        const m = applyTerm(pane, ladder[pane.steps[idx]], false, labelBase);
        setText(pane.meta, `Snapshot ${idx + 1}/${pane.steps.length} · ${m.nodes} nodes · ${m.heads} heads · depth ${m.depth}`);
      }
    } else if (!pane.compressed) {
      pane.compressed = true;
      const root = pane.view.rootScreen();
      const m = applyTerm(pane, Bu.psi(0, Bu.big(pane.ring + 1)), true, labelBase);
      pane.view.feel(HAPPY, 0.65, root.x, root.y, 0.9);
      setText(pane.meta, `Settled → ψ(Ω${pane.ring + 1}) · ${m.nodes} nodes · ${m.heads} head · ${pane.steps.length} snapshots`);
      pane.active = false;
    }
  }

  let pointerX = window.innerWidth * 0.5;
  let pointerY = window.innerHeight * 0.5;
  window.addEventListener("pointermove", (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
  });
  window.addEventListener("resize", fit);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      startTransition();
    } else if (e.key === "t" || e.key === "T") {
      setTheme(!dark);
    }
  });

  setTheme(dark);
  syncPills();
  fit();
  showManualStep(0);

  app.ticker.add((ticker: Ticker) => {
    const dt = Math.min(0.05, ticker.deltaMS / 1000);
    simTime += dt;
    if (auto) {
      autoCarry += dt;
      if (autoCarry >= periodSec) startTransition();
    }
    for (const pane of panes) {
      stepPane(pane, dt);
      pane.view.update(dt, simTime, pointerX, pointerY);
      pane.fx.update(dt);
    }
  });

  Object.assign(window, { compare: { startTransition, showManualStep, setPeriod: (s: number) => { periodSec = s; syncPills(); startTransition(); }, setRing: (n: number) => { fromRing = n; syncPills(); startTransition(); }, setTheme } });
}
