import { DUMMY_COUNTER_MAX, DUMMY_DRAWN, LAWS } from "../../config";
import { LAW_OPTIONS } from "../../game/dummy";
import type { Game } from "../contract";
import { button, h, setOff, setShown, setText } from "../dom";
import { dummyStage } from "../dummy";
import { hint } from "../keys";
import { line, liveTip, section, setPicked } from "../kit";
import type { Page } from "../tabs";

/** Creates the Dummy tab: size, undo, reset, regrowth law, and counter. */
export function dummyPage(game: Game): Page {
  const root = h("section", "page");
  const undo = button("Undo", () => game.dummyUndo(), "small", hint("undo"));
  const reset = button("Reset", () => game.dummyReset(), "small");
  reset.title = "Restore the last build and its counter.";
  const size = line(root, "Nodes", undo, reset);
  liveTip(size.el, () => {
    const { kit } = game.dummyInfo();
    return `Build limits are ${kit.nodes} nodes above the body, depth ${kit.depth} and label ${kit.label}. Regrowth can reach ${DUMMY_DRAWN} nodes.\nPlayground milestones and solved puzzles raise the ordinal limit.`;
  });

  const regrowth = section(root, "Regrowth per cut", undefined, "A deeper cut regrows copies of the trimmed branch. Labelled heads regrow nested copies.");
  const lawRow = regrowth.box.appendChild(h("div", "picks"));
  const laws = LAW_OPTIONS.map((l, i) => {
    const b = button(l.label, () => game.dummyLaw(i), "owned");
    b.title = l.law.kind === "const" ? `A deeper cut regrows ${l.law.c} ${l.law.c === 1 ? "copy" : "copies"} of the trimmed branch.` : LAWS.find((spec) => spec.value === l.law)?.tip ?? "";
    b.setAttribute("aria-pressed", "false");
    lawRow.append(b);
    return b;
  });
  const minus = button("−", () => game.dummyStep(-1), "small");
  const plus = button("+", () => game.dummyStep(1), "small");
  minus.setAttribute("aria-label", "Lower the counter");
  plus.setAttribute("aria-label", "Raise the counter");
  const counter = line(regrowth.box, "Counter", minus, plus);
  counter.el.title = `Each root head cut adds 1 to the counter. Manually set the counter from 0 to ${DUMMY_COUNTER_MAX}.`;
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
