import { BASELESS, FUNCTIONS, type FunctionSpec } from "../../config";
import { functionCount, hasFunction } from "../../game/rules";
import { canBuyFunction, functionVisible } from "../../game/singularity";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, prose, shortHtml } from "../format";
import { type View, line } from "../kit";
import { refundUnlocked } from "../status";

const countHtml = (n: number): string => `<b>${ICON.fn}${n}</b>`;

function costHtml(f: FunctionSpec): string {
  if (f.locked) return "—";
  if (f.completions !== undefined) return `≥ ${ICON.pip}${f.completions}`;
  if (f.fbps !== undefined) return `≥ ${shortHtml(f.fbps)}/s`;
  return f.cost === 0 ? "Free" : `${ICON.fn}${f.cost}`;
}

interface Branch {
  el: HTMLElement;
  cells: { id: number; b: HTMLButtonElement }[];
}

/** Creates the Singularity Functions view: count, Refund Points, and the function tree. */
export function functionsView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const respec = confirm.button(`Refund · ${BASELESS.respecCost}`, "", "Refund", () => game.respecFunctions(), (s) => s.baseless.points >= BASELESS.respecCost);
  const buyMax = button(`Max · ${BASELESS.buyMaxCost}`, () => game.buyMaxFunctions());
  const count = line(root, "Functions");
  const points = line(root, "Refund Points");
  const control = h("div", "row control");
  put(control, respec.el, buyMax);
  root.append(control);
  const tree = h("div", "tree");
  const branches: Branch[] = [];
  let tier = -1;
  for (const f of FUNCTIONS) {
    if (Math.floor(f.id / 10) !== tier) {
      tier = Math.floor(f.id / 10);
      branches.push({ el: tree.appendChild(h("div")), cells: [] });
    }
    const b = button("", () => game.buyFunction(f.id), "up");
    b.innerHTML = `${prose(f.text)}<b>${costHtml(f)}</b>`;
    if (f.locked) b.classList.add("locked");
    const branch = branches[branches.length - 1];
    branch.el.append(b);
    branch.cells.push({ id: f.id, b });
  }
  root.append(tree);

  return {
    root,
    update: (s) => {
      setHtmlOf(count.value, functionCount(s), countHtml);
      const refunds = refundUnlocked(s);
      setShown(points.el, refunds);
      setShown(control, refunds);
      setHtmlOf(points.value, s.baseless.points, boldHtml);
      setOff(buyMax, s.baseless.points < BASELESS.buyMaxCost);
      for (const branch of branches) {
        let any = false;
        for (const { id, b } of branch.cells) {
          const shown = functionVisible(s, id);
          any ||= shown;
          setShown(b, shown);
          setClass(b, "bought", hasFunction(s, id));
          setOff(b, !canBuyFunction(s, id));
        }
        setShown(branch.el, any);
      }
    },
  };
}
