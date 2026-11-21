import { PERKS } from "../../config";
import { hasPerk } from "../../game/arena";
import { has } from "../../game/rules";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game, SettingKey } from "../contract";
import { button, h, put, setShown, setText } from "../dom";
import { type View, line, section, setToggle } from "../kit";
import { Subtabs } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { achievementsView } from "./achievements";
import { statisticsView } from "./statistics";

const CHALLENGES_UPGRADE = 4;

const TOGGLES: readonly { label: string; key: SettingKey; visible?: (s: State) => boolean }[] = [
  { label: "Duel animation", key: "duelAnimation" },
  { label: "Offline Progress", key: "offline" },
  { label: "Bulk Boosting", key: "bulkBoost", visible: (s) => s.boostUnlocked },
  { label: "Boost before Refund", key: "boostOnRefund", visible: (s) => s.boostUnlocked },
  { label: "Boost before Challenge", key: "boostOnChallenge", visible: (s) => has(s, CHALLENGES_UPGRADE) },
  { label: PERKS.smartMax.name, key: "perkSmartMax", visible: (s) => hasPerk(s, "smartMax") },
  { label: PERKS.autoMarkup.name, key: "perkAutoMarkup", visible: (s) => hasPerk(s, "autoMarkup") },
  { label: PERKS.autoShift.name, key: "perkAutoShift", visible: (s) => hasPerk(s, "autoShift") },
];

const KEYS: readonly [string, string][] = [
  ["Space", "Successor"],
  ["F", "Maximize"],
  ["Enter", "Markup"],
  ["M", "Max All"],
  ["S", "Factor Shift"],
  ["B", "Factor Boost"],
  ["C", "Collapse"],
  ["R", "Refund"],
  ["I", "Incrementy"],
  ["D", "Duel"],
  ["Esc", "Skip duel"],
  ["T", "Theme"],
  ["1–6", "Tabs"],
  ["F3", "Frames"],
];

const kbd = (keys: string): string =>
  keys
    .split("–")
    .map((k) => `<kbd>${k}</kbd>`)
    .join("–");

const earned = (s: State): boolean => s.records.achievements.length > 0;

/** Creates the Settings view: theme, toggles, save transfer, hard reset, and keys. */
function settingsView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const theme = button("", () => game.toggleTheme(), "toggle", "T");
  line(root, "Theme", theme);
  const toggles = TOGGLES.map(({ label, key, visible }) => {
    const b = button("", () => game.toggleSetting(key), "toggle");
    return { key, visible, b, row: line(root, label, b) };
  });

  const save = section(root, "Save");
  const area = h("textarea");
  area.spellcheck = false;
  const exportSave = (): void => {
    area.value = game.exportSave();
    area.select();
  };
  const importSave = (): void => game.toast(game.importSave(area.value) ? "✓" : "✗");
  const reset = confirm.button("Hard reset", "danger", "Hard reset", () => game.hardReset());
  const row = h("div", "row");
  put(row, button("Export", exportSave), button("Import", importSave), h("span", "grow"), reset.el);
  put(save.box, area, row);

  const keys = h("p", "note keys");
  keys.innerHTML = KEYS.map(([key, action]) => `${kbd(key)} ${action}`).join(" · ");
  section(root, "Keys").box.append(keys);

  return {
    root,
    update: (s) => {
      setText(theme, s.settings.dark ? "Dark" : "Light");
      for (const { key, visible, b, row } of toggles) {
        setToggle(b, s.settings[key]);
        if (visible) setShown(row.el, visible(s));
      }
    },
  };
}

/** Creates the Options tab: Settings, and Achievements and Statistics once one is earned. */
export function optionsPage(game: Game, confirm: Confirm, tabs: Tabs): Page {
  const root = h("section", "page");
  const subtabs = new Subtabs(
    root,
    [
      { name: "Settings", view: settingsView(game, confirm) },
      { name: "Achievements", view: achievementsView(), visible: earned },
      { name: "Statistics", view: statisticsView(), visible: earned },
    ],
    () => game.s,
    tabs,
    TAB.options,
  );
  return { root, watch: (s) => subtabs.watch(s), update: (s) => subtabs.update(s) };
}
