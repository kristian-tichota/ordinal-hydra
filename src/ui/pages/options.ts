import { PERKS, SOUND } from "../../config";
import { earnedPerk } from "../../game/arena";
import { slowCounterOpen } from "../../game/playground";
import { challengesUnlocked } from "../../game/rules";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game, SettingKey } from "../contract";
import { button, h, put, setShown, setText, setTitle } from "../dom";
import { HOTKEYS, PIN_KEY, TAB_KEYS, hint } from "../keys";
import { type View, line, section, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import type { WarnSpec, Warning } from "../warning";
import { achievementsView } from "./achievements";
import { debugShown, debugView } from "./debug";
import { statisticsView } from "./statistics";
import { updatesView } from "./updates";


const SETTINGS: readonly { label: string; key: SettingKey; visible?: (s: State) => boolean }[] = [
  { label: "Duel animation", key: "duelAnimation" },
  { label: "Offline Progress", key: "offline" },
  { label: "Bulk Factor Boosts", key: "bulkBoost", visible: (s) => s.boostUnlocked },
  { label: "Factor Boost before Refund", key: "boostOnRefund", visible: (s) => s.boostUnlocked },
  { label: "Factor Boost before Challenge", key: "boostOnChallenge", visible: challengesUnlocked },
  { label: `Turn off ${PERKS.autoMarkup.name} in Challenges`, key: "tidyOffInChallenges", visible: (s) => challengesUnlocked(s) && earnedPerk(s, "autoMarkup") },
  { label: "Confirm resets", key: "confirmResets", visible: (s) => s.boostUnlocked || challengesUnlocked(s) },
  { label: "Warn before tree Collapse resets", key: "warnTree", visible: (s) => s.collapse.unlocked },
];

const kbd = (keys: string): string =>
  keys
    .split("–")
    .map((k) => `<kbd>${k}</kbd>`)
    .join("–");

const KEYS_HTML = [...Object.values(HOTKEYS), TAB_KEYS, PIN_KEY].map(({ key, name }) => `<span>${kbd(key)} ${name}</span>`).join("");

const earned = (s: State): boolean => s.records.achievements.length > 0;
const NOTATION_NAMES = ["Standard", "Scientific", "Engineering"];
const HIERARCHY_NAMES = ["Hardy H", "Slow-growing G"];
const HARD_RESET = (game: Game): WarnSpec => ({
  title: "Hard reset?",
  body: () => "<p>Erases all progress on this device and starts a new save. Only an exported save can restore it.</p>",
  confirm: "Hard reset",
  act: () => game.hardReset(),
  valid: () => true,
  phrase: "Erase all progress",
});
const HIERARCHY_HINTS = [
  "Switch to $G$ to count root heads with fixed regrowth. The game rules stay the same.",
  "Switch to $H$ to see the final counter with counter-based regrowth. The game rules stay the same.",
];

/** Creates the Settings view: theme, notation, header count, sound, switches, saves, and keys. */
function settingsView(game: Game, confirm: Confirm, warn: Warning): View {
  const root = h("div");
  const theme = button("", () => game.toggleTheme(), "toggle", hint("theme"));
  line(root, "Theme", theme);
  const notation = button("", () => game.cycleNotation(), "toggle");
  line(root, "Notation", notation);
  const hierarchy = button("", () => game.toggleSetting("slowCounter"), "toggle");
  const hierarchyRow = line(root, "Header count", hierarchy);
  const audio = button("", () => game.cycleSound(), "toggle");
  line(root, "Sound", audio);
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
  const reset = confirm.button("Hard reset", { name: "Hard reset", act: () => warn.show(HARD_RESET(game)), cls: "danger" });
  put(save.box, area, put(h("div", "row"), button("Export", exportSave), button("Import", importSave), h("span", "grow"), reset.el));

  const keys = h("p", "keys");
  keys.innerHTML = KEYS_HTML;
  section(root, "Keys").box.append(keys);

  return {
    root,
    update: (s) => {
      setText(theme, s.settings.dark ? "Dark" : "Light");
      setText(notation, NOTATION_NAMES[s.settings.notation] ?? NOTATION_NAMES[0]);
      setText(audio, SOUND.names[s.settings.sound] ?? SOUND.names[0]);
      setShown(hierarchyRow.el, slowCounterOpen(s));
      setText(hierarchy, HIERARCHY_NAMES[s.settings.slowCounter ? 1 : 0]!);
      setTitle(hierarchy, HIERARCHY_HINTS[s.settings.slowCounter ? 1 : 0]!);
      for (const { key, visible, sw, row } of rows) {
        setToggle(sw, s.settings[key]);
        if (visible) setShown(row.el, visible(s));
      }
    },
  };
}

/** Creates the Options tab: Settings, Achievements and Statistics once one is earned, Updates, and the hidden Debug tools. */
export function optionsPage(game: Game, confirm: Confirm, warn: Warning, tabs: Tabs, recent: () => readonly { at: number; text: string }[]): Page {
  return tabbedPage(tabs, TAB.options, [
    { name: "Settings", view: settingsView(game, confirm, warn) },
    { name: "Achievements", view: achievementsView(), visible: earned },
    { name: "Statistics", view: statisticsView(recent), visible: earned },
    { name: "Updates", view: updatesView() },
    { name: "Debug", view: debugView(game), visible: debugShown },
  ]);
}
