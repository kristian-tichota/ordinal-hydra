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
import { Sections } from "./section";
import { arenaPage } from "./pages/arena";
import { boostersPage } from "./pages/boosters";
import { challengesPage } from "./pages/challenges";
import { collapsePage } from "./pages/collapse";
import { markupPage } from "./pages/markup";
import { optionsPage } from "./pages/options";
import { playgroundPage } from "./pages/playground";
import { puzzlesPage } from "./pages/puzzles";
import { versePage } from "./pages/verse";
import { begun } from "./status";
import { type Page, Tabs } from "./tabs";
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
  });
  const confirm = new Confirm(toasts.show, state);
  const announcer = recordAnnouncer(toasts.show);
  const transition = portalTransition();
  const hud = buildHud();
  const controls = buildControls(game);
  const tabs = new Tabs(app, state);
  const sections = new Sections(() => game.puzzleLeave());
  const launch = (key: string, name: string, icon: string, page: Page, column = false) => (): void => {
    if (!game.dueling() || game.puzzleRun()) sections.show(key, name, icon, page, game.s, column);
  };
  const boosters = boostersPage(game, confirm, tabs);
  const collapse = collapsePage(game, confirm, tabs);
  tabs.add("Markup", (s) => begun(s) && !inVerse(s), markupPage(game, tabs), TAB_ICON.markup);
  tabs.add("Boosters", (s) => s.boostUnlocked && !inVerse(s), boosters, TAB_ICON.boosters);
  tabs.add("Challenges", (s) => challengesUnlocked(s) && !inVerse(s), challengesPage(game, confirm, tabs), TAB_ICON.challenges);
  tabs.add("Collapse", (s) => s.collapse.unlocked, collapse, TAB_ICON.collapse);
  tabs.add("Incrementyverse", inVerse, versePage(game, confirm, tabs), TAB_ICON.verse);
  tabs.add("Arena", (s) => begun(s) || s.best.markups > 0, arenaPage(game, tabs), TAB_ICON.arena);
  const puzzles = puzzlesPage(game, tabs);
  const playground = playgroundPage(game, tabs);
  tabs.add("Puzzles", (s) => begun(s) || s.best.markups > 0, puzzles, TAB_ICON.puzzles, false, launch("puzzles", "Puzzles", TAB_ICON.puzzles, puzzles));
  tabs.add("Playground", playgroundOpen, playground, TAB_ICON.playground, false, launch("playground", "Playground", TAB_ICON.playground, playground, true));
  tabs.add("Options", () => true, optionsPage(game, confirm, tabs), ICON.gear, true);
  const duel = duelOverlay();
  const puzzle = puzzleOverlay(game);
  put(app, hud.root, controls.root, tabs.panel, toasts.root);
  document.body.append(sections.root, duel.root, puzzle.root);
  tabs.close();

  return {
    update: () => {
      const s = game.s;
      confirm.update();
      hud.update(s);
      controls.update(s);
      tabs.update(s);
      const run = game.puzzleRun();
      puzzle.update(run, run !== null && nextPuzzle(s, run.spec.id) !== null);
      sections.update(s, run !== null);
      announcer.update(s);
      transition.update(s);
    },
    toast: toasts.show,
    viewport: () => {
      if (sections.open) {
        const { top, left } = sections.edges();
        return { x: left, y: top, w: window.innerWidth - left, h: Math.max(120, window.innerHeight - top) };
      }
      const top = hud.root.getBoundingClientRect().bottom;
      const bottom = controls.root.hidden ? window.innerHeight : controls.root.getBoundingClientRect().top;
      const side = window.innerWidth > SIDE_PANEL_MIN_PX && !tabs.folded;
      const right = side ? tabs.panel.getBoundingClientRect().left : window.innerWidth;
      return { x: 0, y: top, w: right, h: Math.max(120, bottom - top) };
    },
    opTarget: () => {
      const r = hud.opRect();
      return { x: r.left + 16, y: r.top + r.height / 2 };
    },
    pulseOp: hud.pulse,
    showTab: (i) => tabs.show(i),
    section: () => sections.open,
    closeSection: () => sections.close(),
    tabKey: (n) => tabs.key(n),
    press: { ...boosters.press, ...collapse.press },
    holdTargets: { successor: controls.successor, maximize: controls.maximize, markup: controls.markup },
    duel,
    puzzle,
  };
}
