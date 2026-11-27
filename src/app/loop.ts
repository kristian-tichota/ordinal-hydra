import type { Application, Ticker } from "pixi.js";
import { VIEW } from "../config";
import { canComplete } from "../game/actions";
import { arenaOpen, wornMask } from "../game/arena";
import { base, psiMode } from "../game/rules";
import { save } from "../game/state";
import { offline, play } from "../game/tick";
import { psiTree } from "../math/psi";
import { awayText, holdings } from "../ui/status";
import type { Fx } from "../view/fx";
import type { HydraView } from "../view/hydra";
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

interface Scene {
  view: HydraView;
  fx: Fx;
  perf: PerfGraph;
  pointer: Pointer;
}

/** Runs the fixed-rate simulation, hydra rebuilds, interface updates, and autosave every frame; returns the pace. */
export function startLoop(app: Application, game: Controller, { view, fx, perf, pointer }: Scene): Pace {
  const buf = new TreeBuf();
  const pace = new Pace();
  let wall = Date.now();
  let simCarry = 0;
  let hudCarry = HUD_MS;
  let saveCarry = 0;
  let time = 0;
  let viewTime = 0;
  let stale = true;
  let simState = game.s;
  let simOrd = -1;
  let simOver = -1;

  const simulate = (now: number): void => {
    const s = game.s;
    const elapsed = now - wall;
    wall = now;
    if (game.duelShow.active) return;
    if (elapsed > OFFLINE_MS) {
      s.lastTick = now - elapsed;
      const before = holdings(s);
      const away = offline(s, now);
      if (away > 0) game.ui.toast(awayText(away, before, s));
      game.dirty = true;
      return;
    }
    simCarry += elapsed;
    for (let steps = 0; simCarry >= SIM_MS && steps < MAX_SIM_STEPS; steps++) {
      play(s, SIM_MS);
      simCarry -= SIM_MS;
    }
    if (simCarry >= SIM_MS) simCarry = 0;
  };

  /** Classifies a change of the ordinal made outside the simulation. */
  const manual = (): Manual => {
    const s = game.s;
    if (s !== simState || s.ord < simOrd) return RESET;
    return s.ord !== simOrd || s.over !== simOver ? TOUCHED : STEADY;
  };

  const rebuild = (): void => {
    if (pace.psi) buildPsi(buf, psiTree(pace.ord, pace.floor));
    else buildNumber(buf, pace.ord, pace.over, pace.base, pace.lump);
    view.apply(buf, true);
  };

  const refreshHud = (now: number): void => {
    const s = game.s;
    game.ui.update();
    if (game.gardenShow.open) game.gardenShow.sync(s);
    game.fit();
    const c = s.challenge;
    const intensity = c === 8 ? Math.min(1, Math.log1p(Math.max(0, s.decrementy)) / Math.log1p(25)) : c === 6 ? 1 - Math.min(1, s.dynamic) : 0;
    view.setChallenge(c, canComplete(s), intensity);
    view.setStrain(c > 0 || s.omega.active > 0);
    view.setCharms(arenaOpen(s) ? wornMask(s) : 0);
    s.lastTick = now;
  };

  let failed = false;
  /** Reports the first error of any frame once and lets the frame go on. */
  const fail = (e: unknown): void => {
    if (!failed) reportError(e);
    failed = true;
  };

  // Workaround: Pixi's ticker stops for good once a listener throws, so frames catch and render here.
  app.ticker.remove(app.render, app);
  app.ticker.add((ticker: Ticker) => {
    const started = performance.now();
    const now = Date.now();
    const acted = manual();
    try {
      simulate(now);
    } catch (e) {
      fail(e);
    }
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    time += dt;

    const s = game.s;
    simState = s;
    simOrd = s.ord;
    simOver = s.over;
    try {
      const psi = psiMode(s);
      const changed = pace.step(s.ord, s.over, psi ? 3 : base(s), psi, dt, acted);
      stale ||= changed;
      const garden = game.gardenShow.open && !game.duelShow.active && !game.puzzleShow.active;
      game.gardenShow.setShown(garden);
      view.world.visible = !garden && !game.puzzleShow.active;
      if (!game.duelShow.active && !game.puzzleShow.active && !garden && (game.dirty || stale)) {
        rebuild();
        game.dirty = false;
        stale = false;
      }
      game.duelShow.update(dt);
      if (game.puzzleShow.active) game.puzzleShow.update(dt, time, pointer.x, pointer.y);
      else if (garden) game.gardenShow.update(dt, time, pointer.x, pointer.y);
      else if (!game.duelShow.held) view.update(dt, (viewTime += dt), pointer.x, pointer.y);
      fx.update(dt);
    } catch (e) {
      fail(e);
    }

    hudCarry += ticker.deltaMS;
    if (hudCarry >= HUD_MS) {
      hudCarry = 0;
      try {
        refreshHud(now);
      } catch (e) {
        fail(e);
      }
    }
    saveCarry += ticker.deltaMS;
    if (saveCarry >= SAVE_MS) {
      saveCarry = 0;
      save(game.s);
    }
    perf.record(ticker.deltaMS, performance.now() - started);
    try {
      app.render();
    } catch (e) {
      fail(e);
    }
  });
  return pace;
}
