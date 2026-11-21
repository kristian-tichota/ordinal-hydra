import { PERKS } from "../../config";
import { hasPerk } from "../../game/arena";
import { has } from "../../game/rules";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game, SettingKey } from "../contract";
import { button, h, put, setShown, setText } from "../dom";
import { HOTKEYS, TAB_KEYS, hint } from "../keys";
import { type View, line, section, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { achievementsView } from "./achievements";
import { statisticsView } from "./statistics";

const CHALLENGES_UPGRADE = 4;

const SETTINGS: readonly { label: string; key: SettingKey; visible?: (s: State) => boolean }[] = [
  { label: "Duel animation", key: "duelAnimation" },
  { label: "Offline Progress", key: "offline" },
  { label: "Bulk Boosting", key: "bulkBoost", visible: (s) => s.boostUnlocked },
  { label: "Boost before Refund", key: "boostOnRefund", visible: (s) => s.boostUnlocked },
  { label: "Boost before Challenge", key: "boostOnChallenge", visible: (s) => has(s, CHALLENGES_UPGRADE) },
  { label: PERKS.smartMax.name, key: "perkSmartMax", visible: (s) => hasPerk(s, "smartMax") },
  { label: PERKS.autoMarkup.name, key: "perkAutoMarkup", visible: (s) => hasPerk(s, "autoMarkup") },
  { label: PERKS.autoShift.name, key: "perkAutoShift", visible: (s) => hasPerk(s, "autoShift") },
];

const kbd = (keys: string): string =>
  keys
    .split("–")
    .map((k) => `<kbd>${k}</kbd>`)
    .join("–");

const KEYS_HTML = [...Object.values(HOTKEYS), TAB_KEYS].map(({ key, name }) => `<span>${kbd(key)} ${name}</span>`).join("");

const earned = (s: State): boolean => s.records.achievements.length > 0;

/** Creates the Settings view: theme, switches, save transfer, hard reset, and keys. */
function settingsView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const theme = button("", () => game.toggleTheme(), "toggle", hint("theme"));
  line(root, "Theme", theme);
  const rows = SETTINGS.map(({ label, key, visible }) => {
    const sw = toggle(() => game.toggleSetting(key));
    return { key, visible, sw, row: line(root, label, sw) };
  });

  const save = section(root, "Save");
  const area = h("textarea");
  area.spellcheck = false;
  area.setAttribute("aria-label", "Save");
  const exportSave = (): void => {
    area.value = game.exportSave();
    area.select();
  };
  const importSave = (): void => game.toast(game.importSave(area.value) ? "✓" : "✗", "import");
  const reset = confirm.button("Hard reset", { name: "Hard reset", act: () => game.hardReset(), cls: "danger" });
  put(save.box, area, put(h("div", "row"), button("Export", exportSave), button("Import", importSave), h("span", "grow"), reset.el));

  const keys = h("p", "keys");
  keys.innerHTML = KEYS_HTML;
  section(root, "Keys").box.append(keys);

  return {
    root,
    update: (s) => {
      setText(theme, s.settings.dark ? "Dark" : "Light");
      for (const { key, visible, sw, row } of rows) {
        setToggle(sw, s.settings[key]);
        if (visible) setShown(row.el, visible(s));
      }
    },
  };
}

/** Creates the Options tab: Settings, and Achievements and Statistics once one is earned. */
export function optionsPage(game: Game, confirm: Confirm, tabs: Tabs): Page {
  return tabbedPage(tabs, TAB.options, [
    { name: "Settings", view: settingsView(game, confirm) },
    { name: "Achievements", view: achievementsView(), visible: earned },
    { name: "Statistics", view: statisticsView(), visible: earned },
  ]);
}
