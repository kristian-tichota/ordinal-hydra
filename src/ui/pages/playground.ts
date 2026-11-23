import { MILESTONES, type MilestoneSpec, TOYS, TOY_GLYPHS } from "../../config";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setShown, setText } from "../dom";
import { glyphSvg } from "../format";
import { card, section, setPicked } from "../kit";
import { type Page, TAB, type Tabs } from "../tabs";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const TAME = "r(n) = 0 or 1: count ≤ n₀ + root necks";

/** Appends a plaque row: a rule label and its value. */
function rule(parent: HTMLElement, label: string): HTMLElement {
  const row = h("div", "row plaque-rule");
  const value = h("span", "grow");
  put(row, h("span", "name", label), value);
  parent.append(row);
  return value;
}

/** Creates the Playground tab page: the selected plaque, the milestone list, and the toys. */
export function playgroundPage(game: Game, tabs: Tabs): Page {
  const root = h("section", "page");
  const plaque = card(root, "", "plaque");
  const title = plaque.el.querySelector(".title > span")!;
  const alias = plaque.el.appendChild(h("div", "faint plaque-alias"));
  const rules = plaque.el.appendChild(h("div", "plaque-rules"));
  const fast = rule(rules, "r(n) = n");
  const steady = rule(rules, "r(n) = c");
  const same = rules.appendChild(h("div", "faint plaque-same"));
  const closed = plaque.el.appendChild(h("div", "faint plaque-closed", "Not reached"));

  const mileSec = section(root, "Milestones");
  const list = mileSec.box.appendChild(h("div", "mile-list"));
  const rows = MILESTONES.map((m, i) => {
    const b = list.appendChild(button("", () => game.playgroundPick(i), "mile"));
    b.innerHTML = `<span class="num">${NUMERALS[i]}</span><span class="mile-name">${m.name}</span><span class="mile-ord">${m.ord}</span>`;
    b.dataset["mood"] = "grow";
    return b;
  });
  mileSec.box.appendChild(h("div", "faint plaque-tame", TAME));

  const toySec = section(root, "Toys");
  const toyGrid = toySec.box.appendChild(h("div", "toy-grid"));
  const toys = TOYS.map((t) => {
    const el = toyGrid.appendChild(h("div", "toy"));
    el.innerHTML = `${glyphSvg(TOY_GLYPHS[t.id], "g toy-g")}<span class="toy-name">${t.name}</span><span class="toy-feat faint">${t.feat}</span>`;
    return el;
  });

  let seen = -1;
  let picked = -2;

  const reachedAt = (s: State, m: MilestoneSpec): boolean => s.playground.milestones.includes(m.id);

  const show = (s: State, i: number): void => {
    const m = MILESTONES[i];
    const open = reachedAt(s, m);
    setHtml(title, `<span class="num">${NUMERALS[i]}</span>${m.name}`);
    setHtml(plaque.side, `<span>${m.ord}</span>`);
    setHtml(alias, m.alias);
    setShown(alias, m.alias !== "");
    setShown(rules, open);
    setShown(closed, !open);
    setClass(plaque.el, "shut", !open);
    if (!open) return;
    setHtml(fast, m.fast);
    setHtml(steady, m.steady);
    setHtml(same, m.same ? `catches up at ${m.same}` : "");
    setShown(same, m.same !== "");
  };

  return {
    root,
    shown: (open) => game.playground(open),
    watch: (s) => {
      const n = s.playground.milestones.length + s.playground.toys.length;
      if (tabs.primed && seen >= 0 && n > seen) tabs.flag(TAB.playground);
      seen = n;
    },
    update: (s) => {
      let reached = 0;
      let last = 0;
      MILESTONES.forEach((m, i) => {
        const on = reachedAt(s, m);
        if (on) {
          reached++;
          last = i;
        }
        setClass(rows[i], "reached", on);
        setClass(rows[i], "beyond", m.at === null);
      });
      setText(mileSec.value, `${reached}/${MILESTONES.length}`);
      let owned = 0;
      TOYS.forEach((t, k) => {
        const on = s.playground.toys.includes(t.id);
        if (on) owned++;
        setClass(toys[k], "owned", on);
      });
      setText(toySec.value, `${owned}/${TOYS.length}`);
      const pick = game.playgroundPicked();
      const at = pick >= 0 ? pick : last;
      rows.forEach((b, i) => setPicked(b, i === at));
      if (pick !== picked && pick >= 0) rows[pick].scrollIntoView({ block: "nearest" });
      picked = pick;
      show(s, at);
    },
  };
}
