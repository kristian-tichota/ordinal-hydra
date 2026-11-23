import { Application } from "pixi.js";
import { Controller } from "./app/controller";
import { bindInput } from "./app/input";
import { startLoop } from "./app/loop";
import { load, save } from "./game/state";
import { offline } from "./game/tick";
import { TAB, buildUi, duration } from "./ui/ui";
import "./ui/style.css";
import { DuelShow } from "./view/duel";
import { Curtain } from "./view/curtain";
import { Fx } from "./view/fx";
import { GardenShow } from "./view/garden";
import { HydraView } from "./view/hydra";
import { PerfGraph } from "./view/perf";
import { PuzzleShow } from "./view/puzzle";
import { createTextures } from "./view/textures";

async function boot(): Promise<void> {
  const s = load();
  const away = offline(s, Date.now());
  const app = new Application();
  await app.init({
    resizeTo: window,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    backgroundAlpha: 0,
    powerPreference: "high-performance",
    preference: "webgl",
  });
  document.getElementById("stage")!.appendChild(app.canvas);

  const tex = createTextures();
  const view = new HydraView(tex);
  const fx = new Fx(tex);
  const perf = new PerfGraph();
  app.stage.addChild(view.world, fx.layer);
  document.body.append(perf.canvas);

  const game = new Controller(s, view, fx);
  const ui = buildUi(game);
  game.ui = ui;
  game.duelShow = new DuelShow(view, fx, tex, ui, app.stage);
  game.puzzleShow = new PuzzleShow(tex, fx, ui.puzzle, app.canvas);
  game.gardenShow = new GardenShow(tex, fx, app.canvas);
  game.curtain = new Curtain();
  app.stage.addChildAt(game.curtain.layer, 1);
  app.stage.addChildAt(game.puzzleShow.world, 2);
  app.stage.addChildAt(game.gardenShow.layer, 3);
  app.stage.addChild(game.puzzleShow.layer);
  game.applyTheme();
  if (s.markupUnlocked) ui.showTab(TAB.markup);

  const pointer = bindInput(app.canvas, game, perf, view);
  window.addEventListener("resize", game.fit);
  window.addEventListener("beforeunload", () => save(game.s));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save(game.s);
  });
  if (away > 0) ui.toast(`Offline · ${duration(away / 1000)}`);

  const pace = startLoop(app, game, { view, fx, perf, pointer });
  Object.assign(window, { hydra: { game, perf, view, ui, pace } });
}

void boot();
