import type Decimal from "break_eternity.js";
import { OMEGA, OMEGA_CHALLENGES } from "../../config";
import { omegaOpen } from "../../game/omega";
import { omegaComp, omegaSum } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, fmt, prose, shortHtml, tagsHtml } from "../format";
import { type View, line, setToggle, tags } from "../kit";

const PAIR_OMEGA = 1;
const PAIR_CHOICES = 8;

const totalHtml = (sum: number): string => `<b>${sum.toFixed(2)}</b>`;
const multText = (sum: number): string => `OP and milestone Boosters ×${Math.max(sum, 1).toFixed(2)}`;
const omegaName = (n: number): string => `Omega Challenge ${n}`;

interface Picker {
  root: HTMLElement;
  chosen: number[];
  update(s: State): void;
}

/** Creates the toggle chips that pick two distinct Challenges for Omega Challenge 1. */
function pairPicker(): Picker {
  const root = h("div", "picks");
  const chosen: number[] = [];
  const chips = Array.from({ length: PAIR_CHOICES }, (_, i) => {
    const c = i + 1;
    return root.appendChild(
      button(String(c), () => {
        const at = chosen.indexOf(c);
        if (at >= 0) chosen.splice(at, 1);
        else if (chosen.push(c) > 2) chosen.shift();
      }),
    );
  });
  return {
    root,
    chosen,
    update: (s) => {
      const o = s.omega;
      const running = o.active === PAIR_OMEGA;
      for (let i = 0; i < chips.length; i++) {
        const c = i + 1;
        setClass(chips[i], "on", running ? o.pair[0] === c || o.pair[1] === c : chosen.includes(c));
        setOff(chips[i], o.active !== 0);
      }
    },
  };
}

/** Creates the Omega Challenges view: total completions, the entry option, and six cards. */
export function omegaView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const total = line(root, "Completions");
  const [mult] = tags(root, 1).items;
  const collapseFirst = button("", () => game.toggleAuto("collapseFirst"), "toggle");
  line(root, "Collapse first", collapseFirst);

  const cards = OMEGA_CHALLENGES.map((spec, i) => {
    const n = i + 1;
    const card = h("div", "card");
    const title = h("div", "title");
    const count = h("span");
    put(title, h("span", "", omegaName(n)), count);
    const rules = h("div", "tags");
    rules.innerHTML = tagsHtml(spec.rule);
    const reward = h("div", "reward");
    reward.innerHTML = prose(spec.reward);
    put(card, title, rules, reward);
    const picker = n === PAIR_OMEGA ? pairPicker() : null;
    if (picker) card.append(picker.root);
    const chosen = picker ? picker.chosen : [];
    const go = confirm.button(
      "Enter",
      "",
      omegaName(n),
      () => (game.s.omega.active === n ? game.exitOmega() : game.enterOmega(n, [...chosen].sort((x, y) => x - y))),
      (s) => s.omega.active === n || (s.omega.active === 0 && omegaOpen(s, n) && (!picker || chosen.length === 2)),
    );
    const goal = h("span", "grow goal");
    const foot = h("div", "row");
    put(foot, go.el, goal);
    card.append(foot);
    root.append(card);
    const target = `${ICON.incrementy}${shortHtml(OMEGA.goals[i])}`;
    const goalHtml = (best: Decimal): string => (log10Of(best) >= 0 ? `<span class="faint">${shortHtml(best)} / </span>${target}` : target);
    return { n, card, count, picker, go: go.el, goal, goalHtml };
  });

  return {
    root,
    update: (s) => {
      const o = s.omega;
      const sum = omegaSum(s);
      setHtmlOf(total.value, sum, totalHtml);
      setTextOf(mult, sum, multText);
      setToggle(collapseFirst, o.collapseFirst);
      for (const c of cards) {
        const open = omegaOpen(s, c.n);
        setShown(c.card, open);
        if (!open) continue;
        setClass(c.card, "active", o.active === c.n);
        setHtmlOf(c.count, omegaComp(s, c.n), fmt);
        setHtmlOf(c.goal, o.best[c.n - 1], c.goalHtml);
        setText(c.go, o.active === c.n ? "Exit" : "Enter");
        c.picker?.update(s);
      }
    },
  };
}
