import { sound } from "../audio/sound";
import { TOAST_CUES } from "../config";
import { applesEarned } from "../game/arena";
import { dummyOpen } from "../game/dummy";
import { lemmasEarned } from "../game/lemmas";
import { playgroundOpen } from "../game/playground";
import { nextPuzzle } from "../game/puzzles";
import { challengesUnlocked, inOracle, inVerse } from "../game/rules";
import type { State } from "../game/state";
import { recordAnnouncer } from "./announcer";
import { Confirm } from "./confirm";
import type { Box, Game, Ui } from "./contract";
import { buildControls } from "./controls";
import { button, put, refreshBound, setClass, setShown } from "./dom";
import { duelOverlay } from "./duel";
import { puzzleOverlay } from "./puzzle";
import { ICON, TAB_ICON } from "./format";
import { buildHud } from "./hud";
import { arenaPage } from "./pages/arena";
import { automationView } from "./pages/automation";
import { boostersPage } from "./pages/boosters";
import { challengesPage } from "./pages/challenges";
import { dummyPage } from "./pages/dummy";
import { collapsePage } from "./pages/collapse";
import { markupPage } from "./pages/markup";
import { optionsPage } from "./pages/options";
import { machineChallengesPage, oraclePage } from "./pages/oracle";
import { playgroundPage } from "./pages/playground";
import { puzzlesPage } from "./pages/puzzles";
import { treePage } from "./pages/tree";
import { versePage } from "./pages/verse";
import { formatEpoch } from "../math/magnitude";
import { Popover } from "./popover";
import { begun } from "./status";
import { Tabs } from "./tabs";
import { toastStack } from "./toasts";
import { portalTransition } from "./transition";

export type { AutoLimit, Autoprestiger, Game, SettingKey, Switch, Ui } from "./contract";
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
  let lastPanStation: -1 | 0 | 1 = -1;
  const oraclePan = button("", () => game.toggleOracleStation(), "oracle-pan");
  oraclePan.hidden = true;
  const syncOraclePan = (): void => {
    const s = game.s;
    const showPan = inOracle(s) && game.oracleOnStage() && !document.body.classList.contains("staged");
    setShown(oraclePan, showPan);
    if (!showPan) return;
    const station = game.oracleStation();
    const v = viewport();
    oraclePan.style.top = `${Math.round(v.y + v.h * 0.5)}px`;
    if (station === 0) {
      oraclePan.style.left = `${Math.round(v.x + 12)}px`;
      oraclePan.style.right = "";
    } else {
      oraclePan.style.left = "";
      oraclePan.style.right = `${Math.max(12, Math.round(window.innerWidth - (v.x + v.w) + 12))}px`;
    }
    if (station !== lastPanStation) {
      lastPanStation = station;
      setClass(oraclePan, "right", station === 1);
      oraclePan.innerHTML = station === 0 ? `<span class="oracle-pan-arrow">‹</span>${TAB_ICON.oracle}` : `${TAB_ICON.markup}<span class="oracle-pan-arrow">›</span>`;
      const label = station === 0 ? "Oracle Machine (←)" : "Hydra (→)";
      oraclePan.title = label;
      oraclePan.setAttribute("aria-label", label);
    }
  };
  const tabs = new Tabs(app, state, () => {
    game.fit();
    syncOraclePan();
  });
  let frame = "";
  let top = 0;
  let bottom = 0;
  /** Returns the stage beside the panel; it grows back only on a resize or layout change. */
  const viewport = (): Box => {
    const side = window.innerWidth > SIDE_PANEL_MIN_PX && !tabs.folded;
    const right = side ? tabs.panel.getBoundingClientRect().left : window.innerWidth;
    const hudBottom = hud.root.getBoundingClientRect().bottom;
    const controlsTop = controls.root.hidden ? window.innerHeight : controls.root.getBoundingClientRect().top;
    const key = `${window.innerWidth}|${window.innerHeight}|${right}|${controls.root.hidden}`;
    if (key !== frame) {
      frame = key;
      top = hudBottom;
      bottom = controlsTop;
    } else {
      top = Math.max(top, hudBottom);
      bottom = Math.min(bottom, controlsTop);
    }
    return { x: 0, y: top, w: right, h: Math.max(120, bottom - top) };
  };
  const boosters = boostersPage(game, confirm, tabs);
  const collapse = collapsePage(game, confirm, tabs);
  const opened = (s: State): boolean => begun(s) || s.best.markups > 0 || inOracle(s);
  tabs.add("markup", { name: "Markup", visible: (s) => begun(s) && !inVerse(s) && !inOracle(s), page: markupPage(game, tabs), icon: TAB_ICON.markup });
  tabs.add("boosters", { name: "Boosters", visible: (s) => s.boostUnlocked && !inVerse(s) && !inOracle(s), page: boosters, icon: TAB_ICON.boosters });
  tabs.add("challenges", { name: "Challenges", visible: (s) => challengesUnlocked(s) && !inVerse(s) && !inOracle(s), page: challengesPage(game, confirm, tabs), icon: TAB_ICON.challenges });
  tabs.add("collapse", { name: "Collapse", visible: (s) => s.collapse.unlocked && !inOracle(s), page: collapse, icon: TAB_ICON.collapse });
  tabs.add("verse", { name: "Incrementyverse", visible: inVerse, page: versePage(game, confirm, tabs), icon: TAB_ICON.verse });
  tabs.add("oracle", { name: "Oracle", visible: inOracle, page: oraclePage(game, confirm), icon: TAB_ICON.oracle });
  tabs.add("machine", { name: "Challenges", visible: (s) => inOracle(s) && s.oracle.limit, page: machineChallengesPage(game, confirm), icon: TAB_ICON.challenges });
  tabs.add("arena", { name: "Arena", visible: opened, page: arenaPage(game, tabs), icon: TAB_ICON.arena, divide: true });
  tabs.add("puzzles", { name: "Puzzles", visible: opened, page: puzzlesPage(game, tabs), icon: TAB_ICON.puzzles });
  tabs.add("tree", { name: "Tree", visible: (s) => !inOracle(s) && (applesEarned(s) > 0 || lemmasEarned(s) > 0), page: treePage(game, confirm, viewport), icon: TAB_ICON.tree });
  tabs.add("playground", { name: "Playground", visible: (s) => playgroundOpen(s) || inOracle(s), page: playgroundPage(game, tabs, viewport), icon: TAB_ICON.playground, pinnable: false });
  tabs.add("dummy", { name: "Dummy", visible: dummyOpen, page: dummyPage(game), icon: TAB_ICON.dummy, pinnable: false });
  tabs.add("options", { name: "Options", visible: () => true, page: optionsPage(game, confirm, tabs, toasts.recent), icon: ICON.gear, utility: true });
  const autoButton = button("", () => undefined, "", "Automation");
  autoButton.innerHTML = ICON.auto;
  autoButton.setAttribute("aria-label", "Automation");
  tabs.addTool(autoButton);
  const automation = automationView(game);
  const autoMenu = new Popover(autoButton, tabs.panel, automation, state);
  let autoSeen = -1;
  let epoch = formatEpoch();
  const duel = duelOverlay();
  const puzzle = puzzleOverlay(game);
  put(app, hud.root, controls.root, tabs.panel, toasts.root, oraclePan);
  document.body.append(duel.root, puzzle.root);
  tabs.close();

  return {
    update: () => {
      const s = game.s;
      if (formatEpoch() !== epoch) {
        epoch = formatEpoch();
        refreshBound();
      }
      confirm.update();
      hud.update(s, game.shownOrd());
      controls.update(s);
      tabs.update(s);
      const autoCount = inOracle(s) ? 0 : automation.count(s);
      setShown(autoButton, autoCount > 0);
      if (autoSeen >= 0 && autoCount > autoSeen && !autoMenu.shown) setClass(autoButton, "new", true);
      autoSeen = autoCount;
      autoMenu.update(s);
      const run = game.puzzleRun();
      puzzle.update(run, run !== null && nextPuzzle(s, run.spec.id) !== null);
      syncOraclePan();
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
