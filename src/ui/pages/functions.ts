import { BASELESS, FUNCTIONS, type FunctionSpec, SINGULARITY, VERSE_UPGRADES } from "../../config";
import { functionCount, hasFunction, inVerse } from "../../game/rules";
import { canBuyFunction, functionVisible, functionsUnlocked } from "../../game/singularity";
import type { State } from "../../game/state";
import { doublerFactor, multiplierFactor, shiftBoost, verseFunctions } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setHtmlOf, setOff, setShown } from "../dom";
import { ICON, boldHtml, fnCost, hugeTimesHtml, liveTimesHtml, shortHtml } from "../format";
import { type Upgrade, type View, effectLine, glyphed, line, lock, setUpgrade, upgrade } from "../kit";
import { refundUnlocked } from "../status";

const wholeTimesHtml = (x: OmegaNum): string => `×${shortHtml(x)}`;
const FUNCTIONS_NEED = `Reach Singularity level ${SINGULARITY.functionsAt}`;

/** Returns why the Functions sub-tab is shut, or "" once it opens. */
export const functionsLock = (s: State): string => (functionsUnlocked(s) ? "" : FUNCTIONS_NEED);

/** Live effects shown on Functions, by id. */
const EFFECTS: Partial<Record<number, (s: State, el: HTMLElement) => void>> = {
  101: (s, el) => setHtmlOf(el, doublerFactor(s), wholeTimesHtml),
  102: (s, el) => setHtmlOf(el, multiplierFactor(s), hugeTimesHtml),
  141: (s, el) => setHtmlOf(el, shiftBoost(s), liveTimesHtml),
};

function priceHtml(f: FunctionSpec): string {
  if (f.achievements !== undefined) return `≥ ${f.achievements} achievements`;
  if (f.completions !== undefined) return `≥ ${ICON.check}${f.completions}`;
  if (f.fbps !== undefined) return `≥ ${shortHtml(f.fbps)} Factor Boosts/s`;
  if (f.fractalShifts !== undefined) return `≥ ${f.fractalShifts} Fractal Shifts`;
  if (f.verseUpgrade !== undefined) return VERSE_UPGRADES.find((u) => u.id === f.verseUpgrade)?.text ?? "";
  const need = f.functions !== undefined ? `<span class="chal-ref">≥ ${fnCost(f.functions)}</span>` : "";
  if (f.cost === 0 && !f.big) return need || "Free";
  const price = `<span class="chal-ref">${fnCost(f.big ? new OmegaNum(f.big) : f.cost)}</span>`;
  return need ? `${price} · ${need}` : price;
}

const wraps = (f: FunctionSpec): boolean => f.achievements !== undefined || f.fractalShifts !== undefined || f.verseUpgrade !== undefined || f.functions !== undefined || f.fbps !== undefined;

interface Branch {
  el: HTMLElement;
  cells: { id: number; u: Upgrade; live: ((s: State) => void) | null }[];
}

/** Creates the Singularity Functions view: count, Refund Points, and the function tree. */
export function functionsView(game: Game, confirm: Confirm): View {
  const root = h("div", "wide-names");
  const respec = confirm.button(`Refund · ${BASELESS.respecCost}`, { name: "Refund", act: () => game.respecFunctions(), enabled: (s) => s.baseless.points >= BASELESS.respecCost });
  const buyMax = button(`Max · ${BASELESS.buyMaxCost}`, () => game.buyMaxFunctions(), "primary");
  respec.el.innerHTML = `Refund · ${ICON.refund}${BASELESS.respecCost}`;
  buyMax.innerHTML = `Max · ${ICON.refund}${BASELESS.buyMaxCost}`;
  const count = glyphed(line(root, "Functions"), ICON.functions);
  const points = glyphed(line(root, "Refund Points"), ICON.refund);
  const control = put(h("div", "row"), respec.el, buyMax);
  root.append(control);
  const tree = h("div", "tree");
  const branches: Branch[] = [];
  let tier = -1;
  for (const f of FUNCTIONS) {
    if (Math.floor(f.id / 10) !== tier) {
      tier = Math.floor(f.id / 10);
      branches.push({ el: tree.appendChild(h("div")), cells: [] });
    }
    const branch = branches[branches.length - 1];
    const u = upgrade(branch.el, f.text, () => game.buyFunction(f.id), () => priceHtml(f));
    if (wraps(f)) u.cost.classList.add("wrap");
    if (f.locked) lock(u);
    const effect = EFFECTS[f.id];
    const now = effect ? effectLine(u) : null;
    branch.cells.push({ id: f.id, u, live: effect && now ? (s) => effect(s, now) : null });
  }
  root.append(tree);

  return {
    root,
    update: (s) => {
      setHtmlOf(count.value, inVerse(s) ? verseFunctions(s) : functionCount(s), boldHtml);
      const refunds = refundUnlocked(s);
      setShown(points.el, refunds);
      setShown(control, refunds);
      setHtmlOf(points.value, s.baseless.points, boldHtml);
      respec.update(s);
      setOff(buyMax, s.baseless.points < BASELESS.buyMaxCost);
      for (const branch of branches) {
        let any = false;
        for (const { id, u, live } of branch.cells) {
          const shown = functionVisible(s, id);
          any ||= shown;
          setShown(u.el, shown);
          if (!shown) continue;
          setUpgrade(u, canBuyFunction(s, id), hasFunction(s, id));
          live?.(s);
        }
        setShown(branch.el, any);
      }
    },
  };
}

