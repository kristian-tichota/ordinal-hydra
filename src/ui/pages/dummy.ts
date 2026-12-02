import { LAW_OPTIONS } from "../../game/dummy";
import type { Game } from "../contract";
import { button, h, setOff, setShown, setText } from "../dom";
import { dummyStage } from "../dummy";
import { hint } from "../keys";
import { line, section, setPicked } from "../kit";
import type { Page } from "../tabs";

/** Creates the Dummy tab: size, undo, reset, regrowth law, and counter. */
export function dummyPage(game: Game): Page {
  const root = h("section", "page");
  const dummy = section(root, "Dummy");
  const undo = button("Undo", () => game.dummyUndo(), "small", hint("undo"));
  const reset = button("Reset", () => game.dummyReset(), "small");
  const size = line(dummy.box, "Size", undo, reset);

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
  const stage = dummyStage(game);

  return {
    root,
    shown: (open) => {
      setShown(stage.root, open);
      if (!open) game.dummyLeave();
      game.dummy(open);
    },
    update: () => {
      stage.update();
      const info = game.dummyInfo();
      const kit = info.kit;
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
