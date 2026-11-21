import { VIEW } from "../config";
import { hasPerk } from "../game/arena";
import { inVerse } from "../game/rules";
import { HOTKEYS, type Hotkey, keyCode } from "../ui/ui";
import type { PerfGraph } from "../view/perf";
import type { Controller } from "./controller";

export interface Pointer {
  x: number;
  y: number;
}

const REPEATABLE: ReadonlySet<Hotkey> = new Set(["successor", "maximize"]);
const FROZEN: ReadonlySet<Hotkey> = new Set(["successor", "maximize", "markup", "maxAll", "shift", "boost", "refund", "collapse", "incrementy"]);

/** Binds pointer, hold-to-repeat, and keyboard input; returns the live pointer position. */
export function bindInput(canvas: HTMLCanvasElement, game: Controller, perf: PerfGraph): Pointer {
  const pointer: Pointer = { x: window.innerWidth / 2, y: 0 };
  const ui = game.ui;
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });
  canvas.addEventListener("pointerdown", () => (game.duelShow.active ? game.duelShow.hurry() : game.successor()));
  document.addEventListener("pointerup", (e) => {
    if (e.target instanceof HTMLButtonElement) e.target.blur();
  });

  let holdTimer = 0;
  const hold = (button: HTMLButtonElement, action: () => void): void => {
    button.addEventListener("pointerdown", () => {
      window.clearInterval(holdTimer);
      if (hasPerk(game.s, "holdRepeat")) holdTimer = window.setInterval(action, VIEW.holdRepeatMs);
    });
  };
  hold(ui.holdTargets.successor, game.successor);
  hold(ui.holdTargets.maximize, game.maximize);
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => window.clearInterval(holdTimer));

  const actions: Record<Hotkey, () => void> = {
    successor: game.successor,
    maximize: game.maximize,
    markup: game.markup,
    maxAll: game.maxAll,
    shift: game.shift,
    boost: ui.press.boost,
    collapse: ui.press.collapse,
    refund: ui.press.refund,
    incrementy: game.maxIncrementy,
    duel: () => game.duel(game.lastStyle),
    skip: () => game.duelShow.skip(),
    theme: game.toggleTheme,
    frames: () => perf.toggle(),
  };
  const byCode = new Map<string, Hotkey>();
  for (const id of Object.keys(HOTKEYS) as Hotkey[]) byCode.set(keyCode(id), id);

  let lastRepeat = 0;
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    const focused = document.activeElement instanceof HTMLButtonElement;
    if (focused && (e.code === "Space" || e.code === "Enter")) return;
    if (e.code.startsWith("Digit")) return ui.tabKey(Number(e.code.slice(5)));
    const id = byCode.get(e.code);
    if (!id || (inVerse(game.s) && FROZEN.has(id))) return;
    e.preventDefault();
    if (e.repeat && (!REPEATABLE.has(id) || !hasPerk(game.s, "holdRepeat") || e.timeStamp - lastRepeat < VIEW.holdRepeatMs)) return;
    lastRepeat = e.timeStamp;
    actions[id]();
  });
  return pointer;
}
