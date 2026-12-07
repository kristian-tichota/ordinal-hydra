import { sound } from "../audio/sound";
import { VIEW } from "../config";
import { hasPerk } from "../game/arena";
import { inChal, inOracle, inVerse, psiMode } from "../game/rules";
import { HOTKEYS, type Hotkey, keyCode } from "../ui/ui";
import type { HydraView } from "../view/hydra";
import { CURIOUS, DREAD, FIGHT, GROW, HAPPY, type Interest, MEH } from "../view/mood";
import type { PerfGraph } from "../view/perf";
import type { Controller } from "./controller";

export interface Pointer {
  x: number;
  y: number;
}

const REPEATABLE: ReadonlySet<Hotkey> = new Set(["successor", "maximize"]);
const FROZEN: ReadonlySet<Hotkey> = new Set(["successor", "maximize", "markup", "maxAll", "shift", "boost", "refund", "collapse", "incrementy"]);
const TAGGED: Readonly<Record<string, Interest>> = { grow: GROW, dread: DREAD, fight: FIGHT };

/** Reads how the hydra regards a button: tagged, a gold reset, unavailable, or merely curious. */
function interestOf(b: HTMLButtonElement): Interest {
  const tag = b.dataset["mood"];
  if (tag !== undefined && tag in TAGGED) return TAGGED[tag]!;
  if (b.classList.contains("gold")) return DREAD;
  return b.disabled ? MEH : CURIOUS;
}

/** Lets the hydra watch the button under the pointer and enjoy each press. */
function bindMoods(game: Controller, view: HydraView): void {
  let over: HTMLButtonElement | null = null;
  const center = (b: Element): [number, number] => {
    const r = b.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const aimX = (x: number): number => (game.oracleShow.shown ? game.oracleShow.toHydraX(x) : x);
  const aimY = (y: number): number => (game.oracleShow.shown ? game.oracleShow.toHydraY(y) : y);
  document.addEventListener("pointerover", (e) => {
    const b = e.target instanceof Element ? e.target.closest("button") : null;
    if (b === over) return;
    over = b;
    if (!b) return view.unattend();
    const [x, y] = center(b);
    view.attend(aimX(x), aimY(y), interestOf(b));
  });
  document.addEventListener("pointerout", (e) => {
    if (e.relatedTarget) return;
    over = null;
    view.unattend();
  });
  document.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest("button") : null;
    if (!b || b.disabled) return;
    const [x, y] = center(b);
    sound.play("tick", x);
    const hx = aimX(x);
    const hy = aimY(y);
    if (interestOf(b) !== DREAD) view.feel(HAPPY, 0.45, hx, hy, 0.9);
    if (b === over) view.attend(hx, hy, interestOf(b));
  });
  for (const type of ["pointermove", "pointerdown", "keydown", "wheel"]) window.addEventListener(type, () => view.wake(), { passive: true });
  for (const type of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(type, sound.unlock, { capture: true, passive: true });
}

/** Binds pointer, hold-to-repeat, keyboard, and hydra mood input; returns the live pointer position. */
export function bindInput(canvas: HTMLCanvasElement, game: Controller, perf: PerfGraph, view: HydraView): Pointer {
  const pointer: Pointer = { x: window.innerWidth / 2, y: 0 };
  const ui = game.ui;
  const track = (e: PointerEvent): void => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  };
  window.addEventListener("pointermove", track);
  window.addEventListener("pointerdown", track, { capture: true });
  canvas.addEventListener("pointerdown", (e) => {
    if (game.puzzleShow.active) return game.puzzleShow.click(e.clientX, e.clientY);
    if (game.gardenShow.shown) return game.gardenShow.press(e.clientX, e.clientY);
    if (game.dummyShow.shown) return game.dummyShow.click(e.clientX, e.clientY);
    if (game.duelShow.active) return game.duelShow.hurry();
    if (game.oracleShow.shown) {
      const ring = game.oracleShow.ringAt(e.clientX, e.clientY);
      if (ring > 0) {
        game.buyOracleFreq(ring - 1);
        sound.play("tick", e.clientX);
        return;
      }
      if (game.oracleShow.coreAt(e.clientX, e.clientY)) {
        game.oracleShow.poke();
        sound.play("poke", e.clientX);
        return;
      }
      if (game.oracleShow.hydraVisible) {
        view.poke(game.oracleShow.toHydraX(e.clientX), game.oracleShow.toHydraY(e.clientY));
        sound.play("poke", e.clientX);
      }
      return;
    }
    view.poke(e.clientX, e.clientY);
    sound.play("poke", e.clientX);
    game.successor();
  });
  bindMoods(game, view);
  document.addEventListener("pointerup", (e) => {
    if (e.target instanceof HTMLButtonElement) e.target.blur();
  });

  let holdTimer = 0;
  const hold = (button: HTMLButtonElement, action: () => void, allowed = (): boolean => true): void => {
    button.addEventListener("pointerdown", () => {
      window.clearInterval(holdTimer);
      if (!hasPerk(game.s, "holdRepeat") || !allowed()) return;
      holdTimer = window.setInterval(() => {
        if (allowed()) action();
        else window.clearInterval(holdTimer);
      }, VIEW.holdRepeatMs);
    });
  };
  const psiRepeat = (): boolean => psiMode(game.s) && !inChal(game.s, 1);
  hold(ui.holdTargets.successor, game.successor);
  hold(ui.holdTargets.maximize, game.maximize);
  hold(ui.holdTargets.markup, game.markup, psiRepeat);
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => window.clearInterval(holdTimer));

  const staged = (): boolean => document.body.classList.contains("staged");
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
    skip: () => staged() || (game.puzzleShow.active ? game.puzzleLeave() : game.duelShow.skip()),
    undo: () => staged() || (game.dummyShow.shown ? game.dummyUndo() : game.puzzleUndo()),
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
    if (game.oracleShow.shown && (e.code === "ArrowLeft" || e.code === "ArrowRight")) {
      if (e.target instanceof HTMLButtonElement && e.target.getAttribute("role") === "tab") return;
      e.preventDefault();
      const cur = game.oracleStation();
      game.setOracleStation(e.code === "ArrowLeft" ? (cur === 0 ? 2 : 1) : cur === 1 ? 2 : 0);
      return;
    }
    if (e.code.startsWith("Digit")) return ui.tabKey(Number(e.code.slice(5)));
    const id = byCode.get(e.code);
    if (!id || ((inVerse(game.s) || inOracle(game.s)) && FROZEN.has(id))) return;
    e.preventDefault();
    const repeatable = REPEATABLE.has(id) || (id === "markup" && psiRepeat());
    if (e.repeat && (!repeatable || !hasPerk(game.s, "holdRepeat") || e.timeStamp - lastRepeat < VIEW.holdRepeatMs)) return;
    lastRepeat = e.timeStamp;
    actions[id]();
  });
  return pointer;
}
