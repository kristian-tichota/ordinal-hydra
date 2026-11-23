import type { Run } from "../game/labours";
import type { Game, LabourOverlay } from "./contract";
import { button, h, put, setHtml, setOff, setShown } from "./dom";
import { emblemSvg } from "./format";
import { hint } from "./keys";
import { setPicked } from "./kit";

const brandHtml = (n: number): string => `${emblemSvg("flame", "g")}×${n}`;
const noteHtml = (n: number): string => `${emblemSvg("note", "g")}×${n}`;

/** Creates the hidden Labour overlay: goal, counter, total, verdict, seats, arms, and controls. */
export function labourOverlay(game: Game): LabourOverlay {
  const root = h("div", "duel labour");
  const who = h("div", "who");
  const count = h("div", "count");
  const total = h("div", "total");
  const verdict = h("div", "verdict");
  const first = button("First", () => game.labourSeat("first"), "primary");
  const second = button("Second", () => game.labourSeat("second"), "primary");
  const seats = put(h("div", "acts"), first, second);
  const brand = button("", () => game.labourArm("brand"));
  const note = button("", () => game.labourSing());
  brand.setAttribute("aria-pressed", "false");
  brand.setAttribute("aria-label", "Brand");
  note.setAttribute("aria-label", "Note");
  const undo = button("Undo", () => game.labourUndo(), "small", hint("undo"));
  const restart = button("Restart", () => game.labourRestart(), "small");
  const end = button("Leave", () => game.labourLeave(), "small", hint("skip"));
  const acts = put(h("div", "acts"), brand, note, undo, restart, end);
  root.hidden = true;
  put(root, who, count, put(h("div", "state"), total, verdict), seats, acts);
  return {
    root,
    who,
    count,
    total,
    verdict,
    end,
    update: (run: Run | null) => {
      if (!run) return;
      const { spec, pos } = run;
      const playing = run.phase === "play" && !run.crab;
      setShown(seats, run.phase === "seat");
      setShown(brand, (spec.brand ?? 0) > 0);
      setShown(note, (spec.note ?? 0) > 0);
      setHtml(brand, brandHtml(pos.brand));
      setHtml(note, noteHtml(pos.note));
      setPicked(brand, run.weapon === "brand");
      setOff(brand, pos.brand === 0 || !playing);
      setOff(note, pos.note === 0 || pos.n < 2 || !playing);
      setOff(undo, run.history.length === 0);
    },
  };
}
