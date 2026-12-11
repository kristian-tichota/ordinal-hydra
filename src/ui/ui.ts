import { sound } from "../audio/sound";
import { TOAST_CUES } from "../config";
import { applesEarned } from "../game/arena";
import { dummyOpen } from "../game/dummy";
import { lemmasEarned } from "../game/lemmas";
import { playgroundOpen } from "../game/playground";
import { nextPuzzle } from "../game/puzzles";
import { challengesUnlocked, inOracle, inReplay, inVerse } from "../game/rules";
import type { State } from "../game/state";
import { recordAnnouncer } from "./announcer";
import { Confirm } from "./confirm";
import type { Box, Game, OracleStation, Ui } from "./contract";
import { buildControls } from "./controls";
import { button, h, put, refreshBound, setClass, setShown } from "./dom";
import { duelOverlay } from "./duel";
import { puzzleOverlay } from "./puzzle";
import { ICON, TAB_ICON } from "./format";
import { buildHud } from "./hud";
import { arenaPage } from "./pages/arena";
import { automationView } from "./pages/automation";
import { boostersPage } from "./pages/boosters";
import { challengesPage } from "./pages/challenges";
import { dummyPage } from "./pages/dummy";
import { journalDialog } from "./pages/journal";
import { replayInfo } from "./replay";
import { collapsePage } from "./pages/collapse";
import { markupPage } from "./pages/markup";
import { optionsPage } from "./pages/options";
import { oraclePage, replaysPage, upgradesPage } from "./pages/oracle";
import { playgroundPage } from "./pages/playground";
import { puzzlesPage } from "./pages/puzzles";
import { treePage } from "./pages/tree";
import { versePage } from "./pages/verse";
import { formatEpoch } from "../math/magnitude";
import { Popover } from "./popover";
import { begun } from "./status";
import { Steady, markResets } from "./steady";
import { Tabs } from "./tabs";
import { toastStack } from "./toasts";
import { portalTransition } from "./transition";
import { warningOverlay } from "./warning";

export type { AutoLimit, Autoprestiger, Game, OracleStation, SettingKey, Switch, Ui } from "./contract";
export { HOTKEYS, type Hotkey, keyCode } from "./keys";
export { TAB } from "./tabs";

const SIDE_PANEL_MIN_PX = 860;
const ORACLE_BOTH_ICON =
  '<svg class="g tab-g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6.5" cy="12" r="4.2"/><path d="M10.7 12H14.5"/><circle cx="18" cy="12" r="3.4" fill="currentColor" stroke="none"/><path d="M16.2 8.8L15 6.4M19.8 8.8L21 6.4" stroke-width="1.8"/></svg>';

/** Builds the DOM interface into #app and returns its handles. */
export function buildUi(game: Game): Ui {
  const app = document.getElementById("app")!;
  const state = () => game.s;
  const steady = new Steady();
  /** The state the panel shows: run values hold their peaks while automation loops fast. */
  const shownState = () => steady.shown(game.s);
  const toasts = toastStack((t) => {
    const r = t.getBoundingClientRect();
    game.cheer(r.left + r.width / 2, r.top + r.height / 2);
    sound.play(TOAST_CUES[t.dataset["key"] ?? ""] ?? "goal", r.left + r.width / 2);
  });
  const confirm = new Confirm(toasts.show, state, () => {
    if (game.s.settings.confirmResets) game.toggleSetting("confirmResets");
  });
  const warning = warningOverlay(state);
  const announcer = recordAnnouncer(toasts.show);
  const transition = portalTransition();
  const card = replayInfo(game);
  const hud = buildHud((i) => tabs.show(i), card.open);
  const controls = buildControls(game);
  let lastStation: -1 | OracleStation = -1;
  const oracleViews = h("div", "oracle-views");
  oracleViews.setAttribute("role", "group");
  oracleViews.setAttribute("aria-label", "ITTM stage camera");
  oracleViews.hidden = true;
  const viewSpecs: readonly { station: OracleStation; cls: string; icon: string; label: string; hint: string }[] = [
    { station: 1, cls: "oracle", icon: TAB_ICON.oracle, label: "ITTM", hint: "ITTM (←)" },
    { station: 2, cls: "both", icon: ORACLE_BOTH_ICON, label: "Both", hint: "ITTM + Hydra" },
    { station: 0, cls: "hydra", icon: TAB_ICON.markup, label: "Hydra", hint: "Hydra (→)" },
  ];
  const viewButtons = viewSpecs.map((spec) => {
    const el = button("", () => game.setOracleStation(spec.station), `oracle-view ${spec.cls}`, spec.hint);
    el.innerHTML = `${spec.icon}<span>${spec.label}</span>`;
    el.setAttribute("aria-pressed", "false");
    oracleViews.append(el);
    return { station: spec.station, el };
  });
  const syncOracleViews = (): void => {
    const s = game.s;
    const show = inOracle(s) && game.oracleOnStage() && !document.body.classList.contains("staged");
    setShown(oracleViews, show);
    if (!show) return;
    const v = viewport();
    oracleViews.style.left = `${Math.round(v.x + 12)}px`;
    oracleViews.style.top = `${Math.round(v.y + 10)}px`;
    setClass(oracleViews, "compact", v.w < 540 || v.h < 360);
    const station = game.oracleStation();
    if (station !== lastStation) {
      lastStation = station;
      for (const item of viewButtons) {
        const active = item.station === station;
        item.el.setAttribute("aria-pressed", active ? "true" : "false");
        setClass(item.el, "on", active);
      }
    }
  };
  const tabs = new Tabs(app, shownState, () => {
    game.fit();
    syncOracleViews();
  });
  let frame = "";
  let top = 0;
  let bottom = 0;
  /** Returns the stage beside the panel; it grows back only on a resize or layout change. */
  const viewport = (): Box => {
    const narrow = window.innerWidth <= SIDE_PANEL_MIN_PX;
    const side = !narrow && !tabs.folded;
    const right = side ? tabs.panel.getBoundingClientRect().left : window.innerWidth;
    const hudBottom = hud.root.getBoundingClientRect().bottom;
    const panelTop = narrow ? tabs.panel.getBoundingClientRect().top : window.innerHeight;
    const controlsTop = controls.root.hidden ? panelTop : Math.min(panelTop, controls.root.getBoundingClientRect().top);
    const key = `${window.innerWidth}|${window.innerHeight}|${right}|${panelTop}|${controls.root.hidden}`;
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
  const opened = (s: State): boolean => !inReplay(s) && (begun(s) || s.best.markups > 0 || inOracle(s));
  tabs.add("markup", { name: "Markup", visible: (s) => begun(s) && !inVerse(s) && !inOracle(s), page: markupPage(game, tabs), icon: TAB_ICON.markup });
  tabs.add("boosters", { name: "Boosters", visible: (s) => s.boostUnlocked && !inVerse(s) && !inOracle(s), page: boosters, icon: TAB_ICON.boosters });
  tabs.add("challenges", { name: "Challenges", visible: (s) => challengesUnlocked(s) && !inVerse(s) && !inOracle(s), page: challengesPage(game, confirm, tabs), icon: TAB_ICON.challenges });
  tabs.add("collapse", { name: "Collapse", visible: (s) => s.collapse.unlocked && !inOracle(s), page: collapse, icon: TAB_ICON.collapse });
  tabs.add("verse", { name: "Incrementyverse", visible: inVerse, page: versePage(game, confirm, tabs), icon: TAB_ICON.verse });
  tabs.add("oracle", { name: "ITTM", visible: inOracle, page: oraclePage(game, confirm), icon: TAB_ICON.oracle });
  tabs.add("upgrades", { name: "Upgrades", visible: (s) => inOracle(s) && s.oracle.limit, page: upgradesPage(game, confirm), icon: TAB_ICON.boosters });
  tabs.add("machine", { name: "Replays", visible: (s) => inOracle(s) && s.oracle.limit, page: replaysPage(game, confirm), icon: TAB_ICON.challenges });
  tabs.add("arena", { name: "Arena", visible: opened, page: arenaPage(game, tabs), icon: TAB_ICON.arena, divide: true });
  tabs.add("puzzles", { name: "Puzzles", visible: opened, page: puzzlesPage(game, tabs), icon: TAB_ICON.puzzles });
  tabs.add("tree", { name: "Tree", visible: (s) => !inOracle(s) && !inReplay(s) && (applesEarned(s) > 0 || lemmasEarned(s) > 0), page: treePage(game, confirm, warning, viewport), icon: TAB_ICON.tree });
  tabs.add("playground", { name: "Playground", visible: (s) => !inReplay(s) && (playgroundOpen(s) || inOracle(s)), page: playgroundPage(game, tabs, viewport), icon: TAB_ICON.playground, pinnable: false });
  tabs.add("dummy", { name: "Practice", visible: (s) => !inReplay(s) && dummyOpen(s), page: dummyPage(game), icon: TAB_ICON.dummy, pinnable: false });
  tabs.add("options", { name: "Options", visible: () => true, page: optionsPage(game, confirm, warning, tabs, toasts.recent), icon: ICON.gear, utility: true });
  const autoButton = button("", () => undefined, "", "Automation");
  autoButton.innerHTML = ICON.auto;
  autoButton.setAttribute("aria-label", "Automation");
  tabs.addTool(autoButton);
  const automation = automationView(game);
  const autoMenu = new Popover(autoButton, tabs.panel, automation, shownState);
  const journalButton = button("", () => undefined, "", "Journal");
  journalButton.innerHTML = ICON.journal;
  journalButton.setAttribute("aria-label", "Journal");
  tabs.addTool(journalButton);
  const journal = journalDialog(journalButton, game, state);
  let autoSeen = -1;
  let epoch = formatEpoch();
  const duel = duelOverlay();
  const puzzle = puzzleOverlay(game);
  put(app, hud.root, controls.root, tabs.panel, toasts.root, oracleViews);
  document.body.append(duel.root, puzzle.root, journal.root, warning.root, card.root);
  tabs.close();

  return {
    update: () => {
      const live = game.s;
      const s = steady.update(live, performance.now());
      markResets(steady.depth, s);
      if (formatEpoch() !== epoch) {
        epoch = formatEpoch();
        refreshBound();
      }
      confirm.update();
      warning.update(live);
      hud.update(s, game.shown(), steady);
      controls.update(s);
      tabs.update(s);
      const autoCount = inOracle(s) ? 0 : automation.count(s);
      setShown(autoButton, autoCount > 0);
      if (autoSeen >= 0 && autoCount > autoSeen && !autoMenu.shown) setClass(autoButton, "new", true);
      autoSeen = autoCount;
      autoMenu.update(s);
      setShown(journalButton, !inReplay(live) && journal.shown(live).length > 0);
      card.update(live);
      setClass(journalButton, "new", !journal.open && journal.unread(live) > 0);
      journal.update(live);
      const run = game.puzzleRun();
      puzzle.update(run, run !== null && nextPuzzle(live, run.spec.id) !== null);
      syncOracleViews();
      announcer.update(live);
      transition.update(live);
    },
    toast: toasts.show,
    viewport,
    opTarget: () => {
      const r = hud.opRect();
      return { x: r.left + 16, y: r.top + r.height / 2 };
    },
    pulseOp: hud.pulse,
    showTab: (i) => tabs.show(i),
    closeTabs: () => tabs.close(),
    tabKey: (n) => tabs.key(n),
    press: { ...boosters.press, ...collapse.press },
    loopDepth: () => steady.depth,
    holdTargets: { successor: controls.successor, maximize: controls.maximize, markup: controls.markup },
    duel,
    puzzle,
  };
}
