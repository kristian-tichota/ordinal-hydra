export const HOTKEYS = {
  successor: { key: "Space", name: "Successor" },
  maximize: { key: "F", name: "Maximize" },
  markup: { key: "Enter", name: "Markup" },
  maxAll: { key: "M", name: "Max All" },
  shift: { key: "S", name: "Factor Shift" },
  boost: { key: "B", name: "Factor Boost" },
  collapse: { key: "C", name: "Collapse" },
  refund: { key: "R", name: "Refund" },
  incrementy: { key: "I", name: "Max Incrementy" },
  duel: { key: "D", name: "Repeat duel" },
  skip: { key: "Esc", name: "Skip duel, leave Puzzle" },
  undo: { key: "Z", name: "Undo cut" },
  theme: { key: "T", name: "Theme" },
  frames: { key: "F3", name: "Frame times" },
} as const;

export type Hotkey = keyof typeof HOTKEYS;

export const TAB_KEYS = { key: "1–9", name: "Tabs" } as const;
export const PIN_KEY = { key: "Hold tab", name: "Pin" } as const;

/** Returns the KeyboardEvent code of a hotkey. */
export function keyCode(id: Hotkey): string {
  const { key } = HOTKEYS[id];
  if (key.length === 1) return `Key${key}`;
  return key === "Esc" ? "Escape" : key;
}

/** Returns a hotkey's label for a button hint. */
export const hint = (id: Hotkey): string => HOTKEYS[id].key;
