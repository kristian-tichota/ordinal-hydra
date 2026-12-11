import { Application, type Ticker } from "pixi.js";
import { ORACLE, VIEW } from "../config";
import { canComplete } from "../game/actions";
import { watchCleared } from "../game/cleared";
import { arenaOpen, wornMask } from "../game/arena";
import { oracleTerm } from "../game/oracle";
import { base, inOracle, inVerse, psiMode } from "../game/rules";
import { type State, save } from "../game/state";
import { offline, play } from "../game/tick";
import { type B, cmp } from "../math/buchholz";
import { type X, cmp as xcmp } from "../math/extended";
import { psiTree, termTree, verseTerm } from "../math/psi";
import { warmTapes } from "../math/tape";
import { awayText, holdings } from "../ui/status";
import { WholeFade } from "../view/anim";
import { challengeIntensity } from "../view/challenge";
import type { Fx } from "../view/fx";
import type { HydraView } from "../view/hydra";
import { HAPPY } from "../view/mood";
import { smooth } from "../view/num";
import { HELD, type Manual, Pace, RESET, STEADY, TOUCHED, rank } from "../view/pace";
import type { PerfGraph } from "../view/perf";
import { xTree } from "../view/floors";
import { TreeBuf, buildNumber, buildPsi } from "../view/tree";
import type { Controller } from "./controller";
import { type Foresight, foresee } from "./foresee";
import type { Pointer } from "./input";

const SIM_MS = 1000 / VIEW.simHz;
const HUD_MS = 1000 / VIEW.hudHz;
const SAVE_MS = 10000;
const OFFLINE_MS = 1000;
const MAX_SIM_STEPS = 6;
const ORACLE_GAP = 0.25;
const TAPE_MS = 4;
const ORACLE_LABEL_BASE = 64;
const ORACLE_LOOKS: readonly number[] = [0, 9, 2, 5, 7, 1, 6];
const RISE_S = 0.35;

const MAIN = 0;
const DUEL = 1;
const PUZZLE = 2;
const GARDEN = 3;
const DUMMY = 4;
const STORY = 5;

interface Scene {
  view: HydraView;
  fx: Fx;
  perf: PerfGraph;
  pointer: Pointer;
}

/** Creates the Pixi application on the stage; null, with a note, without WebGL. */
export async function createApp(): Promise<Application | null> {
  const app = new Application();
  const host = document.getElementById("stage")!;
  try {
    await app.init({
      resizeTo: window,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      backgroundAlpha: 0,
      powerPreference: "high-performance",
      preference: ["webgl"],
    });
  } catch {
    const note = document.createElement("p");
    note.className = "no-webgl";
    note.textContent = "Ordinal Hydra needs WebGL. Turn on hardware acceleration or WebGL in the browser settings, then reload.";
    host.append(note);
    return null;
  }
  host.appendChild(app.canvas);
  return app;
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
  private readonly buf = Object.assign(new TreeBuf(), { spread: true });
  /** What the last player change leads to, from a copy of the run played ahead. */
  private readonly sight: Foresight = { ord: 0, over: 0, base: 10, psi: false, period: Infinity, skip: 0 };
  /** Simulation steps left that a player change skips: the cycle in progress before it and a settling transient. */
  private skip = 0;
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
  private peakOrd = 0;
  private peakOver = 0;
  private peakBase = 10;
  private peakPsi = false;
  private peakRank = -Infinity;
  private failed = false;
  private verseNext: B | null = null;
  private verseShown: B | null = null;
  private verseAt = -Infinity;
  private oracleShown: X | null = null;
  private oracleAt = -Infinity;
  private oracleBase = false;
  private oracleWrites = -1;
  private readonly onOracleArrive = (): void => {
    this.view.feel(HAPPY, 0.55, this.view.rootX, this.view.rootY, 0.9);
    this.view.glanceNeighbor(2);
  };
  /** Seconds left of the main hydra fading in after a story interlude. */
  private rise = 0;
  private readonly rising: WholeFade;
  /** Whether the main hydra still fades out under a starting interlude. */
  private sinking = false;
  private lastScene = -1;

  constructor(
    private readonly app: Application,
    private readonly game: Controller,
    { view, fx, perf, pointer }: Scene,
  ) {
    this.view = view;
    this.rising = new WholeFade(view.world);
    this.fx = fx;
    this.perf = perf;
    this.pointer = pointer;
    this.simState = game.s;
  }

  frame(ticker: Ticker): void {
    const started = performance.now();
    const now = Date.now();
    const acted = this.manual();
    this.peakRank = -Infinity;
    watchCleared(this.game.s).skip();
    try {
      this.simulate(now);
      if (this.game.s.oracle.active) warmTapes(ORACLE.maxTape, TAPE_MS);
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
    const cleared = watchCleared(s);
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
      if (this.skip > 0) {
        this.skip--;
        cleared.skip();
        continue;
      }
      this.sample(s.ord, s.over, base(s), psiMode(s));
      for (; cleared.read < cleared.count; cleared.read++) {
        const i = cleared.read % cleared.ord.length;
        this.sample(cleared.ord[i], cleared.over[i], cleared.base[i], cleared.psi[i] === 1);
      }
    }
    if (this.simCarry >= SIM_MS) this.simCarry = 0;
  }

  /** Keeps the highest ranked ordinal that this frame's simulation steps reached. */
  private sample(ord: number, over: number, b: number, psi: boolean): void {
    if (psi) b = 3;
    const r = rank(ord, b, psi);
    if (r < this.peakRank) return;
    this.peakRank = r;
    this.peakOrd = ord;
    this.peakOver = over;
    this.peakBase = b;
    this.peakPsi = psi;
  }

  /** Classifies a change of the ordinal made outside the simulation. */
  private manual(): Manual {
    const s = this.game.s;
    if (s !== this.simState || s.ord < this.simOrd) return RESET;
    return s.ord !== this.simOrd || s.over !== this.simOver ? TOUCHED : STEADY;
  }

  /** Returns the stage this frame shows: story, puzzle, duel, Playground, dummy, or main hydra. */
  private scene(): number {
    const game = this.game;
    return game.story.active ? STORY : game.puzzleShow.active ? PUZZLE : game.duelShow.active ? DUEL : game.gardenShow.open ? GARDEN : game.dummyShow.open ? DUMMY : MAIN;
  }

  /** Paces the shown ordinal, rebuilds the main hydra, and steps the stage on show. */
  private stage(dt: number, acted: Manual): void {
    const { game, pace, view, pointer } = this;
    const s = game.s;
    const inOr = inOracle(s);
    if (inOr !== this.oracleBase) {
      this.oracleBase = inOr;
      view.setLabelBase(inOr ? ORACLE_LABEL_BASE : 10);
    }
    const held = this.peakRank === -Infinity && this.skip > 0;
    if (this.peakRank === -Infinity) this.sample(s.ord, s.over, base(s), psiMode(s));
    if (game.restaged) this.restage();
    game.restaged = false;
    const changed = inOr ? this.oracleDue(s) : inVerse(s) ? this.verseDue() : pace.step(this.peakOrd, this.peakOver, this.peakBase, this.peakPsi, dt, held ? HELD : acted);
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
    if (showOracle) {
      const hx = game.oracleShow.hydraOffsetX;
      const hy = game.oracleShow.hydraOffsetY;
      const hs = game.oracleShow.hydraScale;
      view.world.position.set(hx, hy);
      view.world.scale.set(hs);
      this.fx.layer.position.set(hx, hy);
      this.fx.layer.scale.set(hs);
      view.setNeighbor(game.oracleShow.toHydraX(game.oracleShow.coreX), game.oracleShow.toHydraY(game.oracleShow.coreY), true);
    } else {
      view.world.position.set(0, 0);
      view.world.scale.set(1);
      this.fx.layer.position.set(0, 0);
      this.fx.layer.scale.set(1);
      view.setNeighbor(0, 0, false);
    }
    this.fadeIn(scene, dt);
    if (scene === MAIN && (game.dirty || this.stale)) {
      this.rebuild();
      game.dirty = false;
      this.stale = false;
    }
    game.duelShow.update(dt);
    if (scene === STORY) game.story.update(dt, pointer.x, pointer.y);
    else if (scene === PUZZLE) game.puzzleShow.update(dt, this.time, pointer.x, pointer.y);
    else if (scene === GARDEN) game.gardenShow.update(dt, this.time, pointer.x, pointer.y);
    else if (scene === DUMMY) game.dummyShow.update(dt, pointer.x, pointer.y);
    else if (!game.duelShow.held) {
      const px = showOracle ? game.oracleShow.toHydraX(pointer.x) : pointer.x;
      const py = showOracle ? game.oracleShow.toHydraY(pointer.y) : pointer.y;
      view.update(dt, (this.viewTime += dt), px, py);
    }
    if (showOracle) {
      game.oracleShow.update(s.oracle, dt, pointer.x, pointer.y, view.rootX, view.rootY, this.onOracleArrive);
    }
    this.fx.update(dt);
  }

  /** Takes the machine's hydra at most every oracle gap, and at once on a hyperjump or a reset. */
  private oracleDue(s: State): boolean {
    const o = s.oracle;
    const jumped = o.writes < this.oracleWrites || this.game.dirty;
    this.oracleWrites = o.writes;
    if (!jumped && this.time - this.oracleAt < ORACLE_GAP) return false;
    const next = oracleTerm(o);
    if (this.oracleShown && xcmp(next, this.oracleShown) === 0) return false;
    this.oracleShown = next;
    this.oracleAt = this.time;
    return true;
  }

  /** Shows what a player change of the run leads to at once: the peak of its new loop, read from a copy played ahead. */
  private restage(): void {
    const { game, pace, sight } = this;
    const s = game.s;
    this.skip = 0;
    if (inVerse(s) || game.duelShow.active || game.speed === 0) return pace.restage();
    foresee(s, SIM_MS * game.speed, SIM_MS / 1000, sight);
    this.skip = sight.skip;
    pace.restage(sight.ord, sight.over, sight.base, sight.psi, sight.period);
  }

  /** Fades the main hydra out as a story interlude begins and back in after it ends. */
  private fadeIn(scene: number, dt: number): void {
    const was = this.lastScene;
    this.lastScene = scene;
    if (scene === STORY) {
      const k = this.game.story.entered;
      this.sinking = (this.sinking || was === MAIN) && k < 0.5;
      this.view.world.visible = this.sinking;
      this.rising.set(this.sinking ? 1 - smooth(2 * k) : 1);
      this.rise = RISE_S;
    } else if (this.rise <= 0) return;
    else if (scene === MAIN) {
      this.rise = Math.max(0, this.rise - dt);
      this.rising.set(smooth(1 - this.rise / RISE_S));
    } else {
      this.rise = 0;
      this.rising.set(1);
    }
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
    if (inOracle(s)) buildPsi(buf, xTree(this.oracleShown ?? oracleTerm(s.oracle)));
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
    view.flow.set(game.ui.loopDepth());
    game.director?.update(s, now);
    if (game.gardenShow.open) game.gardenShow.sync(s);
    if (game.dummyShow.open) game.dummyShow.sync(s);
    game.fit();
    const c = inOracle(s) ? ORACLE_LOOKS[s.oracle.challenge] : s.challenge;
    view.setChallenge(c, !inOracle(s) && canComplete(s), inOracle(s) ? 0 : challengeIntensity(s));
    view.setStrain(c > 0 || (!inOracle(s) && s.omega.active > 0));
    view.setCharms(!inOracle(s) && arenaOpen(s) ? wornMask(s) : 0);
    s.lastTick = now;
  }

  /** Reports the first error of any frame once and lets the frame go on. */
  private fail(e: unknown): void {
    if (!this.failed) reportError(e);
    this.failed = true;
  }
}
