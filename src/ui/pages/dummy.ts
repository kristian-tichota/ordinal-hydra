import { CURRENCY_GLYPHS } from "../../config";
import { type DummyTool, LAW_OPTIONS, toolOpen } from "../../game/dummy";
import type { Game } from "../contract";
import { button, h, setOff, setShown, setText } from "../dom";
import { dummyTermLabel } from "../dummy";
import { emblemSvg, glyphSvg } from "../format";
import { hint } from "../keys";
import { line, section, setPicked } from "../kit";
import { TOOL_HINT } from "../puzzle";
import type { Page } from "../tabs";

const TOOLS: readonly { tool: DummyTool; name: string; icon: string; tip: string }[] = [
  { tool: "grow", name: "Grow", icon: glyphSvg(CURRENCY_GLYPHS.incrementy, "g"), tip: "Grow: adds a head" },
  { tool: "prune", name: "Prune", icon: glyphSvg(CURRENCY_GLYPHS.decrementy, "g"), tip: "Prune: removes a neck and all above it" },
  { tool: "label", name: "Label", icon: "<b>Ω</b>", tip: "Label: raises a label by one, then back to plain" },
  { tool: "club", name: "Cut", icon: emblemSvg("club", "g"), tip: "" },
  { tool: "brand", name: "Brand", icon: emblemSvg("flame", "g"), tip: TOOL_HINT.brand },
  { tool: "drain", name: "Drain", icon: emblemSvg("drop", "g"), tip: TOOL_HINT.drain },
];

/** Creates the Dummy tab: tools, size, regrowth, and counter; the dummy itself stands on stage. */
export function dummyPage(game: Game): Page {
  const root = h("section", "page");
  const tools = section(root, "Tools");
  const row = tools.box.appendChild(h("div", "picks"));
  const toolButtons = TOOLS.map((t) => {
    const b = button("", () => game.dummyTool(t.tool));
    b.innerHTML = `${t.icon}${t.name}`;
    if (t.tip) b.title = t.tip;
    b.setAttribute("aria-pressed", "false");
    row.append(b);
    return b;
  });
  const undo = button("Undo", () => game.dummyUndo(), "small", hint("undo"));
  const reset = button("Reset", () => game.dummyReset(), "small");
  const size = line(tools.box, "Size", undo, reset);

  const regrowth = section(root, "Regrowth");
  const lawRow = regrowth.box.appendChild(h("div", "picks"));
  const laws = LAW_OPTIONS.map((l, i) => {
    const b = button(l.label, () => game.dummyLaw(i));
    b.setAttribute("aria-pressed", "false");
    lawRow.append(b);
    return b;
  });
  const minus = button("−", () => game.dummyStep(-1), "small");
  const plus = button("+", () => game.dummyStep(1), "small");
  minus.setAttribute("aria-label", "Lower n");
  plus.setAttribute("aria-label", "Raise n");
  const counter = line(regrowth.box, "n", minus, plus);
  const term = dummyTermLabel(game);

  return {
    root,
    shown: (open) => {
      setShown(term.root, open);
      game.dummy(open);
    },
    update: () => {
      term.update();
      const info = game.dummyInfo();
      const kit = info.kit;
      TOOLS.forEach((t, i) => {
        setShown(toolButtons[i]!, toolOpen(kit, t.tool));
        setPicked(toolButtons[i]!, info.tool === t.tool);
      });
      setText(size.value, `${info.size} / ${kit.nodes}`);
      setOff(undo, !info.undo);
      laws.forEach((b, i) => {
        setShown(b, kit.laws[i] === true);
        setPicked(b, info.law === i);
      });
      setShown(counter.el, LAW_OPTIONS[info.law]!.law.kind === "lin");
      setText(counter.value, String(info.n));
    },
  };
}
