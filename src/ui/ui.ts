import { sound } from "../audio/sound";
import { TOAST_CUES } from "../config";
import { applesEarned, arenaOpen } from "../game/arena";
import { lemmasEarned } from "../game/lemmas";
import { playgroundOpen } from "../game/playground";
import { nextPuzzle } from "../game/puzzles";
import { challengesUnlocked, inVerse } from "../game/rules";
import { recordAnnouncer } from "./announcer";
import { Confirm } from "./confirm";
import type { Game, Ui } from "./contract";
import { buildControls } from "./controls";
import { put } from "./dom";
import { duelOverlay } from "./duel";
import { puzzleOverlay } from "./puzzle";
import { ICON, TAB_ICON } from "./format";
import { buildHud } from "./hud";
import { arenaPage } from "./pages/arena";
import { boostersPage } from "./pages/boosters";
import { challengesPage } from "./pages/challenges";
import { collapsePage } from "./pages/collapse";
import { markupPage } from "./pages/markup";
import { optionsPage } from "./pages/options";
import { playgroundPage } from "./pages/playground";
import { puzzlesPage } from "./pages/puzzles";
import { treePage } from "./pages/tree";
import { versePage } from "./pages/verse";
import { begun } from "./status";
import { Tabs } from "./tabs";
import { toastStack } from "./toasts";
import { portalTransition } from "./transition";

export type { AutoLimit, Autoprestiger, Game, SettingKey, Switch, Ui } from "./contract";
export { duration } from "./format";
export { HOTKEYS, type Hotkey, keyCode } from "./keys";
export { TAB } from "./tabs";

const SIDE_PANEL_MIN_PX = 860;

/** Builds the DOM interface into #app and returns its handles. */
export function buildUi(game: Game): Ui {
  const app = document.getElementById("app")!;
  const state = () => game.s;
  const toasts = toastStack((t) => {
    const r = t.getBoundingClientRect();
    game.cheer(r.left + r.width / 2, r.top + r.height / 2);
    sound.play(TOAST_CUES[t.dataset["key"] ?? ""] ?? "goal", r.left + r.width / 2);
  });
  const confirm = new Confirm(toasts.show, state, () => {
    if (game.s.settings.confirmResets) game.toggleSetting("confirmResets");
  });
  const announcer = recordAnnouncer(toasts.show);
  const transition = portalTransition();
  const hud = buildHud((i) => tabs.show(i));
  const controls = buildControls(game);
  const tabs = new Tabs(app, state);
  const viewport = (): { x: number; y: number; w: number; h: number } => {
    const top = hud.root.getBoundingClientRect().bottom;
    const bottom = controls.root.hidden ? window.innerHeight : controls.root.getBoundingClientRect().top;
    const side = window.innerWidth > SIDE_PANEL_MIN_PX && !tabs.folded;
    const right = side ? tabs.panel.getBoundingClientRect().left : window.innerWidth;
    return { x: 0, y: top, w: right, h: Math.max(120, bottom - top) };
  };
  const boosters = boostersPage(game, confirm, tabs);
  const collapse = collapsePage(game, confirm, tabs);
  tabs.add("Markup", (s) => begun(s) && !inVerse(s), markupPage(game, tabs), TAB_ICON.markup);
  tabs.add("Boosters", (s) => s.boostUnlocked && !inVerse(s), boosters, TAB_ICON.boosters);
  tabs.add("Challenges", (s) => challengesUnlocked(s) && !inVerse(s), challengesPage(game, confirm, tabs), TAB_ICON.challenges);
  tabs.add("Collapse", (s) => s.collapse.unlocked, collapse, TAB_ICON.collapse);
  tabs.add("Incrementyverse", inVerse, versePage(game, confirm, tabs), TAB_ICON.verse);
  tabs.add("Arena", (s) => (begun(s) || s.best.markups > 0) && arenaOpen(s), arenaPage(game, tabs), TAB_ICON.arena);
  tabs.add("Puzzles", (s) => begun(s) || s.best.markups > 0, puzzlesPage(game, tabs), TAB_ICON.puzzles);
  tabs.add("Tree", (s) => applesEarned(s) > 0 || lemmasEarned(s) > 0, treePage(game, confirm, viewport), TAB_ICON.tree);
  tabs.add("Playground", playgroundOpen, playgroundPage(game, tabs), TAB_ICON.playground, false, false);
  tabs.add("Options", () => true, optionsPage(game, confirm, tabs, toasts.recent), ICON.gear, true);
  const duel = duelOverlay();
  const puzzle = puzzleOverlay(game);
  put(app, hud.root, controls.root, tabs.panel, toasts.root);
  document.body.append(duel.root, puzzle.root);
  tabs.close();

  return {
    update: () => {
      const s = game.s;
      confirm.update();
      hud.update(s, game.shownOrd());
      controls.update(s);
      tabs.update(s);
      const run = game.puzzleRun();
      puzzle.update(run, run !== null && nextPuzzle(s, run.spec.id) !== null);
      announcer.update(s);
      transition.update(s);
    },
    toast: toasts.show,
    viewport,
    opTarget: () => {
      const r = hud.opRect();
      return { x: r.left + 16, y: r.top + r.height / 2 };
    },
    pulseOp: hud.pulse,
    showTab: (i) => tabs.show(i),
    tabKey: (n) => tabs.key(n),
    press: { ...boosters.press, ...collapse.press },
    holdTargets: { successor: controls.successor, maximize: controls.maximize, markup: controls.markup },
    duel,
    puzzle,
  };
}
