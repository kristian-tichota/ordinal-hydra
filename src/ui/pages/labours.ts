import { GOAL_SIGN, LABOURS, LABOUR_KINDS, type LabourSpec } from "../../config";
import { labourOpen } from "../../game/labours";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setOff, setShown, setText } from "../dom";
import { emblemSvg } from "../format";
import { hint } from "../keys";
import { type View, card, section, setPicked } from "../kit";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const goalHtml = (spec: LabourSpec): string => `${GOAL_SIGN[spec.goal]} <b>${spec.count}</b> · ${spec.cuts} cuts · n₀ = ${spec.n0}`;

/** Creates the Labours view: the Labour in progress, then every open Labour by kind. */
export function laboursView(game: Game): View {
  const root = h("div");
  const now = card(root, "", "labour");
  const goal = now.el.appendChild(h("div", "faint start"));
  const first = button("First", () => game.labourSeat("first"), "primary");
  const second = button("Second", () => game.labourSeat("second"), "primary");
  const seats = put(h("div", "row"), h("span", "grow", "Karkinos cuts in turn"), first, second);
  const brand = button("", () => game.labourArm("brand"));
  const note = button("", () => game.labourSing());
  brand.setAttribute("aria-pressed", "false");
  const arms = put(h("div", "picks"), brand, note);
  const undo = button("Undo", () => game.labourUndo(), "", hint("undo"));
  const restart = button("Restart", () => game.labourRestart());
  const leave = button("Leave", () => game.labourLeave(), "", hint("skip"));
  put(now.el, seats, arms, put(h("div", "row"), undo, restart, h("span", "grow"), leave));
  const title = now.el.querySelector(".title > span")!;

  const groups = LABOUR_KINDS.map(({ kind, name }) => {
    const sec = section(root, name);
    const row = sec.box.appendChild(h("div", "picks"));
    const items = LABOURS.filter((l) => l.kind === kind).map((spec, i) => {
      const b = row.appendChild(button(NUMERALS[i] ?? String(i + 1), () => game.labour(spec.id)));
      b.setAttribute("aria-pressed", "false");
      b.dataset["mood"] = "fight";
      return { spec, b, name: `${name} ${NUMERALS[i] ?? i + 1}` };
    });
    return { sec, items };
  });

  return {
    root,
    update: (s) => {
      const run = game.labourRun();
      setShown(now.el, run !== null);
      for (const { sec, items } of groups) {
        let open = 0;
        let won = 0;
        for (const { spec, b, name } of items) {
          const on = labourOpen(s, spec);
          setShown(b, on);
          if (!on) continue;
          open++;
          const solved = s.labours.includes(spec.id);
          if (solved) won++;
          setClass(b, "owned", solved);
          setPicked(b, run?.spec.id === spec.id);
          if (run?.spec.id === spec.id) setText(title, name);
        }
        setShown(sec.box, open > 0);
        setText(sec.value, `${won}/${items.length}`);
      }
      if (!run) return;
      const { spec, pos } = run;
      setHtml(goal, goalHtml(spec));
      setShown(seats, run.phase === "seat");
      const armed = (spec.brand ?? 0) + (spec.note ?? 0) > 0;
      setShown(arms, armed && run.phase !== "seat");
      setShown(brand, (spec.brand ?? 0) > 0);
      setShown(note, (spec.note ?? 0) > 0);
      setHtml(brand, `${emblemSvg("flame", "g")}Brand ×${pos.brand}`);
      setHtml(note, `${emblemSvg("note", "g")}Note ×${pos.note}`);
      setPicked(brand, run.weapon === "brand");
      setOff(brand, pos.brand === 0 || run.phase !== "play");
      setOff(note, pos.note === 0 || pos.n < 2 || run.phase !== "play" || run.crab);
      setOff(undo, run.history.length === 0);
      setText(now.side, s.labours.includes(spec.id) ? "✓" : "");
    },
  };
}
