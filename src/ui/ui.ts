import { challengesUnlocked, inVerse } from "../game/rules";
import { recordAnnouncer } from "./announcer";
import { Confirm } from "./confirm";
import type { Game, Ui } from "./contract";
import { buildControls } from "./controls";
import { put } from "./dom";
import { duelOverlay } from "./duel";
import { ICON } from "./format";
import { buildHud } from "./hud";
import { arenaPage } from "./pages/arena";
import { boostersPage } from "./pages/boosters";
import { challengesPage } from "./pages/challenges";
import { collapsePage } from "./pages/collapse";
import { markupPage } from "./pages/markup";
import { optionsPage } from "./pages/options";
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
  });
  const confirm = new Confirm(toasts.show, state);
  const announcer = recordAnnouncer(toasts.show);
  const transition = portalTransition();
  const hud = buildHud();
  const controls = buildControls(game);
  const tabs = new Tabs(app, state);
  const boosters = boostersPage(game, confirm, tabs);
  const collapse = collapsePage(game, confirm, tabs);
  tabs.add("Markup", (s) => begun(s) && !inVerse(s), markupPage(game, tabs));
  tabs.add("Boosters", (s) => s.boostUnlocked && !inVerse(s), boosters);
  tabs.add("Challenges", (s) => challengesUnlocked(s) && !inVerse(s), challengesPage(game, confirm, tabs));
  tabs.add("Collapse", (s) => s.collapse.unlocked, collapse);
  tabs.add("Incrementyverse", inVerse, versePage(game, confirm, tabs));
  tabs.add("Arena", (s) => begun(s) || s.best.markups > 0, arenaPage(game, tabs));
  tabs.add("Options", () => true, optionsPage(game, confirm, tabs), ICON.gear);
  const duel = duelOverlay();
  put(app, hud.root, controls.root, tabs.panel, toasts.root);
  document.body.append(duel.root);
  tabs.close();

  return {
    update: () => {
      const s = game.s;
      confirm.update();
      hud.update(s);
      controls.update(s);
      tabs.update(s);
      announcer.update(s);
      transition.update(s);
    },
    toast: toasts.show,
    viewport: () => {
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
    tabKey: (n) => tabs.key(n),
    press: { ...boosters.press, ...collapse.press },
    holdTargets: { successor: controls.successor, maximize: controls.maximize, markup: controls.markup },
    duel,
  };
}
