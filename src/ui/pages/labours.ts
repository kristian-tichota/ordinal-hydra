import { GOAL_SIGN, LABOURS, LABOUR_KINDS, type LabourSpec } from "../../config";
import { labourOpen } from "../../game/labours";
import type { Game } from "../contract";
import { button, h, setClass, setHtml, setShown, setText } from "../dom";
import { type View, card, section, setPicked } from "../kit";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const goalHtml = (spec: LabourSpec): string => `${spec.byCuts ? "≤" : `${GOAL_SIGN[spec.goal]} <b>${spec.count}</b> ·`} ${spec.byCuts ? `<b>${spec.cuts}</b>` : spec.cuts} cuts · r(n) = n · n₀ = ${spec.n0}`;

/** Creates the Labours view: the Labour in progress, then every open Labour by kind. */
export function laboursView(game: Game): View {
  const root = h("div");
  const now = card(root, "", "labour");
  const goal = now.el.appendChild(h("div", "faint start"));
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
      setHtml(goal, goalHtml(run.spec));
      setText(now.side, s.labours.includes(run.spec.id) ? "✓" : "");
    },
  };
}
