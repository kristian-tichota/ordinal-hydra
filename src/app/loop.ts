import type { Application, Ticker } from "pixi.js";
import { VIEW } from "../config";
import { canComplete } from "../game/actions";
import { arenaOpen, wornMask } from "../game/arena";
import { type CyclicFrame, adaptiveSteps, cyclicSequence, denseLadder, oracleBase, oracleTerm, outerPeriod, transitionDuration } from "../game/oracle";
import { base, inOracle, inVerse, psiMode } from "../game/rules";
import { type State, save } from "../game/state";
import { offline, play } from "../game/tick";
import { type B, cmp } from "../math/buchholz";
import { psiTree, termTree, verseTerm } from "../math/psi";
import { awayText, holdings } from "../ui/status";
import { challengeIntensity } from "../view/challenge";
import type { Fx } from "../view/fx";
import type { HydraView } from "../view/hydra";
import { EXCITED, HAPPY } from "../view/mood";
import { type Manual, Pace, RESET, STEADY, TOUCHED } from "../view/pace";
import type { PerfGraph } from "../view/perf";
import { TreeBuf, buildNumber, buildPsi } from "../view/tree";
import type { Controller } from "./controller";
import type { Pointer } from "./input";

const SIM_MS = 1000 / VIEW.simHz;
const HUD_MS = 1000 / VIEW.hudHz;
const SAVE_MS = 10000;
const OFFLINE_MS = 1000;
const MAX_SIM_STEPS = 6;

const MAIN = 0;
const DUEL = 1;
const PUZZLE = 2;
const GARDEN = 3;
const DUMMY = 4;

interface Scene {
  view: HydraView;
  fx: Fx;
  perf: PerfGraph;
  pointer: Pointer;
}

/** Runs the fixed-rate simulation, hydra rebuilds, interface updates, and autosave every frame; returns the pace. */
export function startLoop(app: Application, game: Controller, scene: Scene): Pace {
  const loop = new Loop(app, game, scene);
  // Workaround: Pixi's ticker stops for good once a listener throws, so frames catch and render here.
  app.ticker.remove(app.render, app);
  app.ticker.add((ticker: Ticker) => loop.frame(ticker));
  return loop.pace;
}

/** One frame of the game: simulation, the stage shown, the interface, autosave, and render. */
class Loop {
  readonly pace = new Pace();
  private readonly buf = new TreeBuf();
  private readonly view: HydraView;
  private readonly fx: Fx;
  private readonly perf: PerfGraph;
  private readonly pointer: Pointer;
  private wall = Date.now();
  private simCarry = 0;
  private hudCarry = HUD_MS;
  private saveCarry = 0;
  private time = 0;
  private viewTime = 0;
  private stale = true;
  private simState: State;
  private simOrd = -1;
  private simOver = -1;
  private failed = false;
  private verseNext: B | null = null;
  private verseShown: B | null = null;
  private verseAt = -Infinity;
  private oracleShown: B | null = null;
  private oracleLabelBase = 10;
  private oracleAnim: {
    mode: "expand" | "cyclic";
    ring: number;
    elapsed: number;
    duration: number;
    steps: readonly number[];
    cyclic: readonly CyclicFrame[];
    shownIdx: number;
    compressed: boolean;
  } | null = null;

  constructor(
    private readonly app: Application,
    private readonly game: Controller,
    { view, fx, perf, pointer }: Scene,
  ) {
    this.view = view;
    this.fx = fx;
    this.perf = perf;
    this.pointer = pointer;
    this.simState = game.s;
  }

  frame(ticker: Ticker): void {
    const started = performance.now();
    const now = Date.now();
    const acted = this.manual();
    try {
      this.simulate(now);
    } catch (e) {
      this.fail(e);
    }
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    this.time += dt;
    const s = this.game.s;
    this.simState = s;
    this.simOrd = s.ord;
    this.simOver = s.over;
    try {
      this.stage(dt, acted);
    } catch (e) {
      this.fail(e);
    }
    this.hudCarry += ticker.deltaMS;
    if (this.hudCarry >= HUD_MS) {
      this.hudCarry = 0;
      try {
        this.refreshHud(now);
      } catch (e) {
        this.fail(e);
      }
    }
    this.saveCarry += ticker.deltaMS;
    if (this.saveCarry >= SAVE_MS) {
      this.saveCarry = 0;
      save(this.game.s);
    }
    this.perf.record(ticker.deltaMS, performance.now() - started);
    try {
      this.app.render();
    } catch (e) {
      this.fail(e);
    }
  }

  private simulate(now: number): void {
    const s = this.game.s;
    const elapsed = now - this.wall;
    this.wall = now;
    if (this.game.duelShow.active || this.game.speed === 0) return;
    if (elapsed > OFFLINE_MS) {
      s.lastTick = now - elapsed;
      const before = holdings(s);
      const away = offline(s, now);
      if (away > 0) this.game.ui.toast(awayText(away, before, s));
      this.game.dirty = true;
      return;
    }
    this.simCarry += elapsed;
    for (let steps = 0; this.simCarry >= SIM_MS && steps < MAX_SIM_STEPS; steps++) {
      play(s, SIM_MS * this.game.speed);
      this.simCarry -= SIM_MS;
    }
    if (this.simCarry >= SIM_MS) this.simCarry = 0;
  }

  /** Classifies a change of the ordinal made outside the simulation. */
  private manual(): Manual {
    const s = this.game.s;
    if (s !== this.simState || s.ord < this.simOrd) return RESET;
    return s.ord !== this.simOrd || s.over !== this.simOver ? TOUCHED : STEADY;
  }

  /** Returns the stage this frame shows: puzzle, duel, Playground, dummy, or main hydra. */
  private scene(): number {
    const game = this.game;
    return game.puzzleShow.active ? PUZZLE : game.duelShow.active ? DUEL : game.gardenShow.open ? GARDEN : game.dummyShow.open ? DUMMY : MAIN;
  }

  /** Paces the shown ordinal, rebuilds the main hydra, and steps the stage on show. */
  private stage(dt: number, acted: Manual): void {
    const { game, pace, view, pointer } = this;
    const s = game.s;
    const psi = psiMode(s);
    const inOr = inOracle(s);
    const labelBase = inOr ? oracleBase(s.oracle) : 10;
    if (labelBase !== this.oracleLabelBase) {
      this.oracleLabelBase = labelBase;
      view.setLabelBase(labelBase);
    }
    if (!inOr && this.oracleAnim) {
      this.oracleAnim = null;
      game.oracleDisplayTerm = null;
    }
    if (inOr && game.pendingOracleTransition) {
      const req = game.pendingOracleTransition;
      game.pendingOracleTransition = null;
      this.beginOracleAnim(req.mode, req.ring, req.mode === "cyclic" ? 8 : outerPeriod(s.oracle));
    }
    const changed = inOr ? this.oracleDue(s) : inVerse(s) ? this.verseDue() : pace.step(s.ord, s.over, psi ? 3 : base(s), psi, dt, acted);
    this.stale ||= changed;
    const scene = this.scene();
    const showOracle = scene === MAIN && inOr;
    game.gardenShow.setShown(scene === GARDEN);
    game.dummyShow.setShown(scene === DUMMY);
    game.oracleShow.setShown(showOracle);
    if (showOracle) game.oracleShow.stepPan(dt);
    const hydraVisible = !showOracle || game.oracleShow.hydraVisible;
    view.world.visible = (scene === MAIN && hydraVisible) || scene === DUEL;
    this.fx.layer.visible = hydraVisible;
    const shift = showOracle ? game.oracleShow.hydraShiftX : 0;
    view.world.position.x = shift;
    this.fx.layer.position.x = shift;
    if (showOracle && this.oracleAnim) {
      this.stepOracleAnim(s, dt);
    }
    if (scene === MAIN && !this.oracleAnim && (game.dirty || this.stale)) {
      this.rebuild();
      game.dirty = false;
      this.stale = false;
    }
    game.duelShow.update(dt);
    if (scene === PUZZLE) game.puzzleShow.update(dt, this.time, pointer.x, pointer.y);
    else if (scene === GARDEN) game.gardenShow.update(dt, this.time, pointer.x, pointer.y);
    else if (scene === DUMMY) game.dummyShow.update(dt, pointer.x, pointer.y);
    else if (!game.duelShow.held) view.update(dt, (this.viewTime += dt), pointer.x - shift, pointer.y);
    if (showOracle) {
      const root = view.rootScreen();
      game.oracleShow.update(s.oracle, dt, game.speed, pointer.x, pointer.y, root.x, root.y, () => {
        if (!this.oracleAnim) {
          this.beginOracleAnim("expand", s.oracle.rings, outerPeriod(s.oracle));
        } else {
          view.feel(HAPPY, 0.55, root.x, root.y, 0.9);
        }
      });
    }
    this.fx.update(dt);
  }

  private beginOracleAnim(mode: "expand" | "cyclic", ring: number, periodSec: number): void {
    const duration = transitionDuration(periodSec, mode);
    const steps = mode === "expand" ? adaptiveSteps(periodSec, "expand") : [];
    const cyclic = mode === "cyclic" ? cyclicSequence(ring, periodSec) : [];
    const first = mode === "cyclic" ? cyclic[0].term : denseLadder(ring)[steps[0]];
    this.oracleAnim = { mode, ring, elapsed: 0, duration, steps, cyclic, shownIdx: 0, compressed: false };
    this.applyOracleTerm(first);
  }

  private applyOracleTerm(term: B): void {
    this.oracleShown = term;
    this.game.oracleDisplayTerm = term;
    buildPsi(this.buf, termTree(term));
    this.view.apply(this.buf, true);
  }

  private burstInward(stride: number, size: number): void {
    const root = this.view.rootScreen();
    this.view.collectHeads();
    for (let i = 0; i < this.view.popCount; i += stride) {
      this.fx.pop(this.view.popX[i], this.view.popY[i], size, this.view.popTint[i], root.x, root.y, 1);
    }
  }

  private stepOracleAnim(s: State, dt: number): void {
    const anim = this.oracleAnim;
    if (!anim) return;
    anim.elapsed += dt;
    const total = anim.duration;
    if (anim.mode === "cyclic") {
      const waveEnd = total * 0.88;
      if (anim.elapsed < waveEnd) {
        const idx = Math.min(anim.cyclic.length - 1, Math.floor((anim.elapsed / waveEnd) * anim.cyclic.length));
        if (idx > anim.shownIdx) {
          anim.shownIdx = idx;
          const frame = anim.cyclic[idx];
          if (frame.fold) this.burstInward(2, 10);
          this.applyOracleTerm(frame.term);
        }
        return;
      }
    } else {
      const expandEnd = total * 0.72;
      const holdEnd = total * 0.88;
      if (anim.elapsed < expandEnd) {
        const idx = Math.min(anim.steps.length - 1, Math.floor((anim.elapsed / expandEnd) * anim.steps.length));
        if (idx > anim.shownIdx) {
          anim.shownIdx = idx;
          this.applyOracleTerm(denseLadder(anim.ring)[anim.steps[idx]]);
          if (idx === anim.steps.length - 1) {
            const root = this.view.rootScreen();
            this.view.feel(EXCITED, 0.7, root.x, root.y - 36, 0.8);
          }
        }
        return;
      }
      if (anim.elapsed < holdEnd) {
        if (anim.shownIdx < anim.steps.length - 1) {
          anim.shownIdx = anim.steps.length - 1;
          this.applyOracleTerm(denseLadder(anim.ring)[anim.steps[anim.shownIdx]]);
        }
        return;
      }
    }

    if (!anim.compressed) {
      anim.compressed = true;
      this.burstInward(1, 14);
      const settled = oracleTerm(s.oracle);
      this.oracleShown = settled;
      this.game.oracleDisplayTerm = null;
      buildPsi(this.buf, termTree(settled));
      this.view.apply(this.buf, true);
      const root = this.view.rootScreen();
      this.view.feel(HAPPY, 0.65, root.x, root.y, 1.0);
      this.oracleAnim = null;
      this.game.dirty = false;
      this.stale = false;
    }
  }

  private oracleDue(s: State): boolean {
    if (this.oracleAnim) return false;
    const next = oracleTerm(s.oracle);
    if (this.oracleShown && cmp(next, this.oracleShown) === 0) return false;
    this.oracleShown = next;
    return true;
  }

  /** Takes the next Incrementyverse term once the rebuild gap has passed. */
  private verseDue(): boolean {
    if (!this.verseNext || this.time - this.verseAt < VIEW.verseGap) return false;
    this.verseShown = this.verseNext;
    this.verseNext = null;
    this.verseAt = this.time;
    return true;
  }

  private rebuild(): void {
    const { pace, buf } = this;
    const s = this.game.s;
    if (inOracle(s)) buildPsi(buf, termTree(this.oracleShown ?? oracleTerm(s.oracle)));
    else if (inVerse(s)) buildPsi(buf, termTree(this.verseShown ?? verseTerm(s.verse.ord)));
    else if (pace.psi) buildPsi(buf, psiTree(pace.ord, pace.floor));
    else buildNumber(buf, pace.ord, pace.over, pace.base, pace.lump);
    this.view.apply(buf, true);
  }

  private refreshHud(now: number): void {
    const { game, view } = this;
    const s = game.s;
    if (inVerse(s)) {
      const t = verseTerm(s.verse.ord);
      if (!this.verseShown || cmp(t, this.verseNext ?? this.verseShown) !== 0) this.verseNext = t;
    }
    game.ui.update();
    if (game.gardenShow.open) game.gardenShow.sync(s);
    if (game.dummyShow.open) game.dummyShow.sync(s);
    game.fit();
    const c = inOracle(s) ? 0 : s.challenge;
    view.setChallenge(c, !inOracle(s) && canComplete(s), challengeIntensity(s));
    view.setStrain(!inOracle(s) && (c > 0 || s.omega.active > 0));
    view.setCharms(!inOracle(s) && arenaOpen(s) ? wornMask(s) : 0);
    s.lastTick = now;
  }

  /** Reports the first error of any frame once and lets the frame go on. */
  private fail(e: unknown): void {
    if (!this.failed) reportError(e);
    this.failed = true;
  }
}
