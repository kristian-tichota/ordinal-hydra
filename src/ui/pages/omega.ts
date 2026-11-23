import type Decimal from "break_eternity.js";
import { OMEGA, OMEGA_CHALLENGES } from "../../config";
import { canEnterOmega, omegaOpen } from "../../game/omega";
import { omegaComp, omegaSum } from "../../game/rules";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setClass, setHtmlOf, setOff, setShown, setText } from "../dom";
import { challengeSvg, fmt, incrementyCost, omegaChallengeSvg, shortHtml, times } from "../format";
import { type View, challengeCard, line, setPicked, setToggle, tags, tiles, toggle } from "../kit";


const totalHtml = (sum: number): string => `<b>${sum.toFixed(2)}</b>`;
const multHtml = (sum: number): string => `OP and milestone Boosters ${times(Math.max(sum, 1), 2)}`;
const omegaName = (n: number): string => `Omega Challenge ${n}`;
const omegaTitleHtml = (n: number): string => `${omegaChallengeSvg(n)}${omegaName(n)}`;
const omegaTileHtml = (n: number): string => `${omegaChallengeSvg(n)}${n}`;

interface Picker {
  root: HTMLElement;
  chosen: number[];
  update(s: State): void;
}

/** Creates the chips that pick two distinct Challenges for Omega Challenge 1. */
function pairPicker(): Picker {
  const root = h("div", "picks");
  const chosen: number[] = [];
  const chips = Array.from({ length: OMEGA.pairMax }, (_, i) => {
    const c = i + 1;
    const b = button("", () => {
      const at = chosen.indexOf(c);
      if (at >= 0) chosen.splice(at, 1);
      else if (chosen.push(c) > 2) chosen.shift();
    });
    b.innerHTML = `${challengeSvg(c)}${c}`;
    b.setAttribute("aria-label", `Challenge ${c}`);
    b.setAttribute("aria-pressed", "false");
    return root.appendChild(b);
  });
  return {
    root,
    chosen,
    update: (s) => {
      const o = s.omega;
      const running = o.active === OMEGA.pairChallenge;
      for (let i = 0; i < chips.length; i++) {
        const c = i + 1;
        setPicked(chips[i], running ? o.pair[0] === c || o.pair[1] === c : chosen.includes(c));
        setOff(chips[i], o.active !== 0);
      }
    },
  };
}

/** Creates the Omega Challenges view: total completions, the entry option, six tiles, and the picked card. */
export function omegaView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const total = line(root, "Completions");
  const [mult] = tags(root, 1);
  const collapseFirst = toggle(() => game.toggle("collapseFirst"));
  line(root, "Collapse first", collapseFirst);
  const grid = tiles(root, OMEGA_CHALLENGES.map((_, i) => omegaTileHtml(i + 1)), 6, (i) => cards.forEach((c, j) => setShown(c.c.el, j === i)));
  let active = -1;

  const cards = OMEGA_CHALLENGES.map((spec, i) => {
    const n = i + 1;
    const picker = n === OMEGA.pairChallenge ? pairPicker() : null;
    const chosen = picker ? picker.chosen : [];
    const go = confirm.button("Enter", {
      name: omegaName(n),
      act: () => (game.s.omega.active === n ? game.exitOmega() : game.enterOmega(n, [...chosen].sort((x, y) => x - y))),
      enabled: (s) => s.omega.active === n || canEnterOmega(s, n, chosen),
      resets: "everything a Collapse resets, and all Boosts",
    });
    const c = challengeCard(root, omegaTitleHtml(n), spec.rule, spec.reward, go);
    if (picker) c.foot.before(picker.root);
    const target = incrementyCost(OMEGA.goals[i]);
    const goalHtml = (best: Decimal): string => (log10Of(best) >= 0 ? `<span class="faint">${shortHtml(best)} / </span>${target}` : target);
    return { n, c, picker, go, goalHtml };
  });

  return {
    root,
    update: (s) => {
      const o = s.omega;
      const sum = omegaSum(s);
      setHtmlOf(total.value, sum, totalHtml);
      setHtmlOf(mult, sum, multHtml);
      setToggle(collapseFirst, o.collapseFirst);
      if (o.active !== active) {
        active = o.active;
        if (active > 0) grid.pick(active - 1);
      }
      if (grid.picked < 0 || !omegaOpen(s, grid.picked + 1)) grid.pick(0);
      for (const { n, c, picker, go, goalHtml } of cards) {
        const open = omegaOpen(s, n);
        const tile = grid.tiles[n - 1];
        setShown(tile.el, open);
        if (!open) continue;
        setClass(c.el, "active", o.active === n);
        setClass(tile.el, "active", o.active === n);
        setHtmlOf(c.side, omegaComp(s, n), fmt);
        setHtmlOf(tile.sub, omegaComp(s, n), fmt);
        setHtmlOf(c.goal, o.best[n - 1], goalHtml);
        setText(go.el, o.active === n ? "Exit" : "Enter");
        go.update(s);
        picker?.update(s);
      }
    },
  };
}
