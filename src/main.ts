import { Application } from "pixi.js";
import { Controller } from "./app/controller";
import { bindInput } from "./app/input";
import { startLoop } from "./app/loop";
import { settleLaurels } from "./game/arena";
import { STORY } from "./config/story";
import { endStory, opening } from "./game/story";
import { inOracle, inVerse } from "./game/rules";
import { setNotation } from "./math/magnitude";
import { load, save } from "./game/state";
import { offline } from "./game/tick";
import { duelOverlay } from "./ui/duel";
import { setDebug } from "./ui/pages/debug";
import { awayText, holdings } from "./ui/status";
import { debugShown } from "./ui/pages/debug";
import { StoryPlayer, storyDirector } from "./ui/story";
import { TAB, buildUi } from "./ui/ui";
import "./ui/style.css";
import { DuelShow } from "./view/duel";
import { DummyShow } from "./view/dummy";
import { Fx } from "./view/fx";
import { GardenShow } from "./view/garden";
import { HydraView } from "./view/hydra";
import { OracleShow } from "./view/oracle";
import { PerfGraph } from "./view/perf";
import { PuzzleShow } from "./view/puzzle";
import { StoryStage } from "./view/story";
import { createTextures } from "./view/textures";

async function boot(): Promise<void> {
  const s = load();
  settleLaurels(s);
  const before = holdings(s);
  const away = offline(s, Date.now());
  const app = new Application();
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
    document.getElementById("stage")!.append(note);
    return;
  }
  document.getElementById("stage")!.appendChild(app.canvas);

  const tex = createTextures();
  const view = new HydraView(tex);
  const fx = new Fx(tex);
  const perf = new PerfGraph();
  app.stage.addChild(view.world, fx.layer);
  document.body.append(perf.canvas);

  const game = new Controller(s, view, fx);
  setNotation(s.settings.notation);
  const ui = buildUi(game);
  game.ui = ui;
  game.duelShow = new DuelShow(view, tex, ui, app.stage);
  game.puzzleShow = new PuzzleShow(tex, fx, ui.puzzle, app.canvas);
  game.gardenShow = new GardenShow(tex, fx, app.canvas);
  app.stage.addChildAt(game.puzzleShow.world, 1);
  app.stage.addChildAt(game.gardenShow.layer, 2);
  game.dummyShow = new DummyShow(tex, view.headShapes, app.canvas);
  app.stage.addChildAt(game.dummyShow.layer, 3);
  game.oracleShow = new OracleShow(app.canvas);
  app.stage.addChildAt(game.oracleShow.layer, 0);
  app.stage.addChild(game.puzzleShow.layer);
  const battle = duelOverlay();
  game.storyStage = new StoryStage(tex, battle);
  app.stage.addChild(game.storyStage.layer);
  game.story = new StoryPlayer(game.storyStage, battle.root, (e) => endStory(game.s, e.id), { on: () => game.s.settings.sound > 0, toggle: () => game.toggleSound() });
  game.director = storyDirector(game.story, game.dueling, (text) => ui.toast(text, "journal"));
  document.body.append(game.story.root);
  game.applyTheme();
  const first = opening(s, STORY, debugShown());
  if (first) {
    const hidden = [document.getElementById("app")!, perf.canvas];
    for (const el of hidden) el.style.transition = "none";
    game.fit();
    game.story.play(first);
    // Workaround: a forced reflow hides the interface at once instead of fading it out.
    void document.body.offsetWidth;
    for (const el of hidden) el.style.transition = "";
  }
  if (inOracle(s)) ui.showTab(TAB.oracle);
  else if (s.markupUnlocked) ui.showTab(inVerse(s) ? TAB.verse : TAB.markup);
  game.fit();

  const pointer = bindInput(app.canvas, game, perf, view);
  window.addEventListener("resize", game.fit);
  window.addEventListener("beforeunload", () => save(game.s));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save(game.s);
  });
  if (away > 0) ui.toast(awayText(away, before, s));

  const pace = startLoop(app, game, { view, fx, perf, pointer });
  game.pace = pace;
  Object.assign(window, { hydra: { game, perf, view, ui, pace, debug: (value?: boolean) => setDebug(game, value), oracle: game.debugEnterOracle } });
}

void boot();
