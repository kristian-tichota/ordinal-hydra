import { VIEW } from "../config";
import { hasPerk } from "../game/arena";
import { inVerse } from "../game/rules";
import type { PerfGraph } from "../view/perf";
import type { Controller } from "./controller";

export interface Pointer {
  x: number;
  y: number;
}

const REPEATABLE = new Set(["Space", "KeyF"]);
const FROZEN = new Set(["Space", "KeyF", "Enter", "KeyM", "KeyS", "KeyB", "KeyR", "KeyC", "KeyI"]);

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

  const keys: Record<string, () => void> = {
    Space: game.successor,
    KeyF: game.maximize,
    Enter: game.markup,
    KeyM: game.maxAll,
    KeyS: game.shift,
    KeyB: ui.press.boost,
    KeyR: ui.press.refund,
    KeyC: ui.press.collapse,
    KeyI: game.maxIncrementy,
    KeyD: () => game.duel(game.lastStyle),
    KeyT: game.toggleTheme,
    Escape: () => game.duelShow.skip(),
    F3: () => perf.toggle(),
  };
  let lastRepeat = 0;
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    const focused = document.activeElement instanceof HTMLButtonElement;
    if (focused && (e.code === "Space" || e.code === "Enter")) return;
    if (e.code.startsWith("Digit")) return ui.tabKey(Number(e.code.slice(5)));
    const action = keys[e.code];
    if (!action || (inVerse(game.s) && FROZEN.has(e.code))) return;
    e.preventDefault();
    if (e.repeat && (!REPEATABLE.has(e.code) || !hasPerk(game.s, "holdRepeat") || e.timeStamp - lastRepeat < VIEW.holdRepeatMs)) return;
    lastRepeat = e.timeStamp;
    action();
  });
  return pointer;
}
