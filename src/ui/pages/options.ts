import { PERKS, type PerkId } from "../../config";
import { hasPerk } from "../../game/arena";
import type { State } from "../../game/state";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setShown, setText } from "../dom";
import { line, section, setToggle } from "../kit";
import type { Page } from "../tabs";

type Setting = Exclude<keyof State["settings"], "dark">;

const TOGGLES: readonly { label: string; key: Setting; perk?: PerkId }[] = [
  { label: "Duel animation", key: "duelAnimation" },
  { label: PERKS.smartMax.name, key: "perkSmartMax", perk: "smartMax" },
  { label: PERKS.autoMarkup.name, key: "perkAutoMarkup", perk: "autoMarkup" },
  { label: PERKS.autoShift.name, key: "perkAutoShift", perk: "autoShift" },
];

const KEYS: readonly [string, string][] = [
  ["Space", "Successor"],
  ["F", "Maximize"],
  ["Enter", "Markup"],
  ["M", "Max All"],
  ["S", "Factor Shift"],
  ["B", "Factor Boost"],
  ["R", "Refund"],
  ["I", "Incrementy"],
  ["D", "Duel"],
  ["Esc", "Skip duel"],
  ["T", "Theme"],
  ["1–5", "Tabs"],
  ["F3", "Frames"],
];

const kbd = (keys: string): string =>
  keys
    .split("–")
    .map((k) => `<kbd>${k}</kbd>`)
    .join("–");

/** Creates the Options tab: theme, toggles, save transfer, hard reset, and keys. */
export function optionsPage(game: Game, confirm: Confirm): Page {
  const root = h("section", "page");
  const theme = button("", () => game.toggleTheme(), "toggle", "T");
  line(root, "Theme", theme);
  const toggles = TOGGLES.map(({ label, key, perk }) => {
    const b = button("", () => (game.s.settings[key] = !game.s.settings[key]), "toggle");
    return { key, perk, b, row: line(root, label, b) };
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
      for (const { key, perk, b, row } of toggles) {
        setToggle(b, s.settings[key]);
        if (perk) setShown(row.el, hasPerk(s, perk));
      }
    },
  };
}
