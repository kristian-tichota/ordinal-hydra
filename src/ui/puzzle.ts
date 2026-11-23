import type { Run } from "../game/puzzles";
import type { Game, PuzzleOverlay } from "./contract";
import { button, h, put, setClass, setHtml, setOff, setShown } from "./dom";
import { emblemSvg } from "./format";
import { hint } from "./keys";
import { setPicked } from "./kit";

const brandHtml = (n: number): string => `${emblemSvg("flame", "g")}×${n}`;
const noteHtml = (n: number): string => `${emblemSvg("note", "g")}×${n}`;

/** Creates the hidden puzzle overlay: goal, cut pips, counter, total, verdict, and controls. */
export function puzzleOverlay(game: Game): PuzzleOverlay {
  const root = h("div", "duel puzzle");
  const who = h("div", "who");
  const pips = h("div", "cut-pips");
  pips.setAttribute("aria-hidden", "true");
  const count = h("div", "count");
  const total = h("div", "total");
  const turn = h("div", "turn");
  const verdict = h("div", "verdict");
  const seatLabel = h("span", "seat-label", "Turn order");
  const first = button("First", () => game.puzzleSeat("first"), "primary");
  const second = button("Second", () => game.puzzleSeat("second"), "primary");
  const seats = put(h("div", "acts seats"), seatLabel, first, second);
  const brand = button("", () => game.puzzleArm("brand"), "tool brand");
  const note = button("", () => game.puzzleSing(), "tool note");
  brand.setAttribute("aria-pressed", "false");
  brand.setAttribute("aria-label", "Brand");
  brand.title = "Brand";
  note.setAttribute("aria-label", "Note");
  note.title = "Note";
  const next = button("Next", () => game.puzzleNext(), "small primary");
  const undo = button("Undo", () => game.puzzleUndo(), "small", hint("undo"));
  const restart = button("Restart", () => game.puzzleRestart(), "small");
  const end = button("Leave", () => game.puzzleLeave(), "small", hint("skip"));
  const acts = put(h("div", "acts"), brand, note, next, undo, restart, end);
  root.hidden = true;
  put(root, who, pips, count, put(h("div", "state"), total, turn, verdict), seats, acts);
  return {
    root,
    who,
    pips,
    count,
    total,
    turn,
    verdict,
    end,
    update: (run: Run | null, hasNext: boolean) => {
      if (!run) return;
      const { spec, pos } = run;
      const playing = run.phase === "play" && !run.crab;
      const lost = run.phase === "lost";
      const won = run.phase === "won";
      setShown(seats, run.phase === "seat");
      setShown(brand, (spec.brand ?? 0) > 0);
      setShown(note, (spec.note ?? 0) > 0);
      setShown(next, won && hasNext);
      setHtml(brand, brandHtml(pos.brand));
      setHtml(note, noteHtml(pos.note));
      setPicked(brand, run.weapon === "brand");
      setOff(brand, pos.brand === 0 || !playing);
      setOff(note, pos.note === 0 || pos.n < 2 || !playing);
      setOff(undo, run.history.length === 0);
      setClass(undo, "primary", lost && run.history.length > 0);
      setClass(restart, "primary", lost && run.history.length === 0);
    },
  };
}
