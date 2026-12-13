import { DUMMY_COUNTER_MAX, DUMMY_DRAWN, LAWS } from "../../config";
import { LAW_OPTIONS } from "../../game/dummy";
import type { Game } from "../contract";
import { button, h, setOff, setShown, setText, setTitle } from "../dom";
import { dummyStage } from "../dummy";
import { hint } from "../keys";
import { line, liveTip, section, setPicked } from "../kit";
import type { Page } from "../tabs";

const FIXED_HINTS = [
  "Cutting a deeper plain head removes its entire parent branch.",
  "Cutting a deeper plain head leaves the rest of the branch intact.",
  "Cutting a deeper plain head leaves the trimmed branch and one copy.",
];

/** Creates the Dummy tab: size, undo, reset, regrowth law, and counter. */
export function dummyPage(game: Game): Page {
  const root = h("section", "page");
  const undo = button("Undo", () => game.dummyUndo(), "small", hint("undo"));
  const reset = button("Reset", () => game.dummyReset(), "small", "Restore the last build and its starting counter. Undo also reverses a reset.");
  const size = line(root, "Nodes", undo, reset);
  liveTip(size.el, () => {
    const { kit } = game.dummyInfo();
    return `A build allows ${kit.nodes} nodes above the body and ${kit.depth} levels.${kit.label ? ` The highest label is ${kit.label}.` : ""} Regrowth can reach ${DUMMY_DRAWN} nodes.\nPlayground milestones and solved puzzles can raise the ordinal limit.`;
  });

  const regrowth = section(root, "Regrowth per cut", undefined, "Only deeper cuts regrow branches. Cutting a root head raises the counter by $1$.");
  const lawRow = regrowth.box.appendChild(h("div", "picks"));
  const laws = LAW_OPTIONS.map((l, i) => {
    const b = button(l.label, () => game.dummyLaw(i), "owned");
    setTitle(b, l.law.kind === "const" ? FIXED_HINTS[l.law.c] : LAWS.find((spec) => spec.value === l.law)?.tip ?? "");
    b.setAttribute("aria-pressed", "false");
    lawRow.append(b);
    return b;
  });
  const minus = button("−", () => game.dummyStep(-1), "small");
  const plus = button("+", () => game.dummyStep(1), "small");
  minus.setAttribute("aria-label", "Lower the counter");
  plus.setAttribute("aria-label", "Raise the counter");
  const counter = line(regrowth.box, "Counter", minus, plus);
  setTitle(counter.el, `Manual adjustments set the starting counter for Reset. The range is $0$ to $${DUMMY_COUNTER_MAX}$.`);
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
