import type { Application, Ticker } from "pixi.js";
import { VIEW } from "../config";
import { base, psiMode } from "../game/rules";
import { save } from "../game/state";
import { offline, tick } from "../game/tick";
import { psiTree } from "../math/psi";
import type { Fx } from "../view/fx";
import type { HydraView } from "../view/hydra";
import type { PerfGraph } from "../view/perf";
import { TreeBuf, buildNumber, buildPsi } from "../view/tree";
import type { Controller } from "./controller";
import type { Pointer } from "./input";

const SIM_MS = 1000 / VIEW.simHz;
const HUD_MS = 1000 / VIEW.hudHz;
const REBUILD_MS = 1000 / VIEW.rebuildHz;
const SAVE_MS = 10000;
const OFFLINE_MS = 1000;
const MAX_SIM_STEPS = 6;

interface Scene {
  view: HydraView;
  fx: Fx;
  perf: PerfGraph;
  pointer: Pointer;
}

/** Runs the fixed-rate simulation, hydra rebuilds, interface updates, and autosave every frame. */
export function startLoop(app: Application, game: Controller, { view, fx, perf, pointer }: Scene): void {
  const buf = new TreeBuf();
  let wall = Date.now();
  let simCarry = 0;
  let hudCarry = HUD_MS;
  let rebuildCarry = REBUILD_MS;
  let saveCarry = 0;
  let time = 0;
  let shownOrd = -1;
  let shownOver = -1;
  let shownBase = -1;
  let ended = game.s.ended;

  const simulate = (now: number): void => {
    const s = game.s;
    const elapsed = now - wall;
    wall = now;
    if (elapsed > OFFLINE_MS) {
      s.lastTick = now - elapsed;
      offline(s, now);
      game.dirty = true;
      return;
    }
    simCarry += elapsed;
    for (let steps = 0; simCarry >= SIM_MS && steps < MAX_SIM_STEPS; steps++) {
      tick(s, SIM_MS);
      simCarry -= SIM_MS;
    }
    if (simCarry >= SIM_MS) simCarry = 0;
  };

  const rebuild = (): void => {
    const s = game.s;
    const psi = psiMode(s);
    const b = psi ? 0 : base(s);
    if (!game.dirty && s.ord === shownOrd && s.over === shownOver && b === shownBase) return;
    shownOrd = s.ord;
    shownOver = s.over;
    shownBase = b;
    if (psi) buildPsi(buf, psiTree(s.ord));
    else buildNumber(buf, s.ord, s.over, b);
    view.apply(buf);
  };

  const refreshHud = (now: number): void => {
    const s = game.s;
    game.ui.update();
    game.fit();
    s.lastTick = now;
    if (s.ended && !ended) game.ui.toast("Bachmann–Howard ordinal · end of content");
    ended = s.ended;
  };

  app.ticker.add((ticker: Ticker) => {
    const started = performance.now();
    const now = Date.now();
    simulate(now);
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    time += dt;

    rebuildCarry += ticker.deltaMS;
    if (!game.duelShow.active && (game.dirty || rebuildCarry >= REBUILD_MS)) {
      rebuild();
      game.dirty = false;
      rebuildCarry = 0;
    }

    const duel = game.duelShow;
    view.update(dt, time, duel.active ? duel.lookX : pointer.x, duel.active ? duel.lookY : pointer.y);
    duel.update(dt, time);
    fx.update(dt);

    hudCarry += ticker.deltaMS;
    if (hudCarry >= HUD_MS) {
      hudCarry = 0;
      refreshHud(now);
    }
    saveCarry += ticker.deltaMS;
    if (saveCarry >= SAVE_MS) {
      saveCarry = 0;
      save(game.s);
    }
    perf.record(ticker.deltaMS, performance.now() - started);
  });
}
