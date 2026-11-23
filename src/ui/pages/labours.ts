import { GOAL_SIGN, LABOURS, type LabourSpec } from "../../config";
import { labourOpen, labourShown } from "../../game/labours";
import type { Game } from "../contract";
import { button, h, setClass, setHtml, setOff, setShown, setText } from "../dom";
import { emblemSvg } from "../format";
import { type View, card, section, setPicked } from "../kit";

const COLS = 1 + Math.max(...LABOURS.map((l) => l.at[0]));
const ROWS = 1 + Math.max(...LABOURS.map((l) => l.at[1]));
const ROW_PX = 54;
const UNIT = 100;
const SVG = "http://www.w3.org/2000/svg";
const ROMAN: readonly [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

function roman(n: number): string {
  let out = "";
  for (const [value, mark] of ROMAN) for (; n >= value; n -= value) out += mark;
  return out;
}

const goalHtml = (spec: LabourSpec): string => `${spec.byCuts ? "≤" : `${GOAL_SIGN[spec.goal]} <b>${spec.count}</b> ·`} ${spec.byCuts ? `<b>${spec.cuts}</b>` : spec.cuts} cuts · r(n) = n · n₀ = ${spec.n0}`;
const armSvg = (spec: LabourSpec): string => (spec.kind === "contest" ? emblemSvg("pincer", "g") : spec.brand ? emblemSvg("flame", "g") : spec.note ? emblemSvg("note", "g") : "");
const midX = (spec: LabourSpec): number => (spec.at[0] + 0.5) * UNIT;
const midY = (spec: LabourSpec): number => (spec.at[1] + 0.5) * UNIT;

/** Creates the Labours view: the Labour in progress and the map, which opens from left to right. */
export function laboursView(game: Game): View {
  const root = h("div");
  const now = card(root, "", "labour");
  const goal = now.el.appendChild(h("div", "faint start"));
  const title = now.el.querySelector(".title > span")!;
  const head = section(root, "Labours");
  const map = head.box.appendChild(h("div", "labour-map"));
  map.style.height = `${ROWS * ROW_PX}px`;
  const lines = map.appendChild(document.createElementNS(SVG, "svg"));
  lines.setAttribute("viewBox", `0 0 ${COLS * UNIT} ${ROWS * UNIT}`);
  lines.setAttribute("preserveAspectRatio", "none");
  lines.setAttribute("aria-hidden", "true");

  const nodes = LABOURS.map((spec, i) => {
    const name = `Labour ${roman(i + 1)}`;
    const b = map.appendChild(button("", () => game.labour(spec.id), "node"));
    b.innerHTML = `${spec.byCuts ? "≤" : GOAL_SIGN[spec.goal]}${armSvg(spec)}`;
    b.style.left = `${((spec.at[0] + 0.5) / COLS) * 100}%`;
    b.style.top = `${(spec.at[1] + 0.5) * ROW_PX}px`;
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-pressed", "false");
    b.dataset["mood"] = "fight";
    return { spec, b, name };
  });
  const byId = new Map(nodes.map((n) => [n.spec.id, n]));
  const edges = nodes.flatMap(({ spec }) =>
    spec.after.map((id) => {
      const from = byId.get(id)!.spec;
      const path = lines.appendChild(document.createElementNS(SVG, "path"));
      const bend = (midX(spec) - midX(from)) / 2;
      path.setAttribute("d", `M${midX(from)} ${midY(from)}C${midX(from) + bend} ${midY(from)} ${midX(spec) - bend} ${midY(spec)} ${midX(spec)} ${midY(spec)}`);
      return { path, from, to: spec };
    }),
  );

  return {
    root,
    update: (s) => {
      const run = game.labourRun();
      let won = 0;
      let shown = 0;
      for (const { spec, b, name } of nodes) {
        const on = labourShown(s, spec);
        setShown(b, on);
        if (!on) continue;
        shown++;
        const solved = s.labours.includes(spec.id);
        if (solved) won++;
        setClass(b, "won", solved);
        setOff(b, !labourOpen(s, spec));
        setPicked(b, run?.spec.id === spec.id);
        if (run?.spec.id === spec.id) setText(title, name);
      }
      for (const { path, from, to } of edges) {
        const on = labourShown(s, from) && labourShown(s, to);
        path.style.display = on ? "" : "none";
        setClass(path, "lit", on && s.labours.includes(from.id));
      }
      setText(head.value, `${won}/${shown}`);
      setShown(now.el, run !== null);
      if (!run) return;
      setHtml(goal, goalHtml(run.spec));
      setText(now.side, s.labours.includes(run.spec.id) ? "✓" : "");
    },
  };
}
