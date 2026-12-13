import type Decimal from "break_eternity.js";
import { OMEGA, OMEGA_CHALLENGES } from "../../config";
import { canEnterOmega, omegaOpen, omegaUnlocked } from "../../game/omega";
import { milestoneBoosters, omegaComp, omegaReward, omegaSum } from "../../game/rules";
import { functionsUnlocked } from "../../game/singularity";
import type { State } from "../../game/state";
import { log10Of } from "../../math/magnitude";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, setClass, setHtmlOf, setOff, setShown, setText } from "../dom";
import { ICON, challengeSvg, incrementyCost, omegaChallengeSvg, shortHtml, shortText, times } from "../format";
import { baselessUnlocked } from "../status";
import { type View, challengeRow, faint, line, liveTip, setPicked, setToggle, toggle } from "../kit";

const SECOND_SET = 4;
const DECIMALS = 6;
const compHtml = (n: number): string => `${ICON.check}${n > 0 ? n.toFixed(DECIMALS) : "0"}`;
const exponentHtml = (x: number): string => `<sup>${x.toFixed(DECIMALS)}</sup>`;
const REWARD_HTML: readonly ((x: number) => string)[] = [(x) => `${ICON.check}${x}`, (x) => times(x, 2), exponentHtml, exponentHtml, exponentHtml, exponentHtml];

const totalHtml = (sum: number): string => `<b>${sum.toFixed(2)}</b>${sum > 1 ? '<span class="faint"> × OP and milestone Boosters</span>' : ""}`;
const omegaName = (n: number): string => `Omega Challenge ${n}`;
const omegaIdHtml = (n: number): string => `${omegaChallengeSvg(n)}${n}`;
const RESET = "everything a Collapse resets, and all Factor Boosts";
const COMPLETIONS_HINT = "n = log(best Incrementy) / log(goal). Below the goal, n = 0.";

function totalHint(s: State): string {
  const factor = Math.max(1, omegaSum(s));
  return `OP gain and milestone Boosters multiply by max(1, total completions), now ×${factor.toFixed(DECIMALS)}.\nRound the product of this multiplier and the number of Sluggish${baselessUnlocked(s) ? " and Baseless" : ""} Milestones to get ${shortText(milestoneBoosters(s))} Boosters.`;
}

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

/** Creates the Omega Challenges view: completions, the entry option, and one row each. */
export function omegaView(game: Game, confirm: Confirm): View {
  const root = h("div");
  const total = line(root, "Completions");
  liveTip(total.el, totalHint);
  const collapseFirst = toggle(() => game.toggle("collapseFirst"));
  line(root, "Collapse first", collapseFirst).el.title = "If a Collapse is available, collect its Cardinals before the Omega Challenge resets the run.";
  const list = root.appendChild(h("div", "chal-list omega-list"));
  const secondSet = faint(line(root, "Omega Challenges 4–6"));
  const secondSetHtml = (best: number): string => `Best ${shortHtml(best)} / ${shortHtml(OMEGA.secondSetFbps)} Factor Boosts/s`;

  const rows = OMEGA_CHALLENGES.map((spec, i) => {
    const n = i + 1;
    const picker = n === OMEGA.pairChallenge ? pairPicker() : null;
    const chosen = picker ? picker.chosen : [];
    const go = confirm.button("Enter", {
      name: omegaName(n),
      act: () => (game.s.omega.active === n ? game.exitOmega() : game.enterOmega(n, [...chosen].sort((x, y) => x - y))),
      enabled: (s) => s.omega.active === n || canEnterOmega(s, n, chosen),
      resets: RESET,
    });
    liveTip(go.el, (s) => `Entry ${functionsUnlocked(s) ? "refunds all Functions and " : ""}disables the Singularity boost multiplier. The Incrementy Doubler resets on entry and returns on exit.\nResets ${RESET}.`, (s) => omegaOpen(s, n));
    const c = challengeRow(list, omegaIdHtml(n), spec.rule, spec.reward, go);
    liveTip(c.value.parentElement!, (s) => `${spec.formula}\n${COMPLETIONS_HINT} Current n = ${omegaComp(s, n).toFixed(DECIMALS)}.`);
    c.done.title = COMPLETIONS_HINT;
    if (picker) {
      picker.root.title = "Pick two Challenges. Booster upgrades remain available. Neither Challenge can be completed directly.";
      c.el.append(picker.root);
    }
    const target = incrementyCost(OMEGA.goals[i]);
    const goalHtml = (best: Decimal): string => (log10Of(best) >= 0 ? `<span class="faint">best ${ICON.incrementy}${shortHtml(best)}</span>≥ ${target}` : `≥ ${target}`);
    return { n, c, picker, go, goalHtml, rewardHtml: REWARD_HTML[i] };
  });

  return {
    root,
    update: (s) => {
      const o = s.omega;
      const sum = omegaSum(s);
      setHtmlOf(total.value, sum, totalHtml);
      setToggle(collapseFirst, o.collapseFirst);
      setShown(secondSet.el, omegaUnlocked(s) && !omegaOpen(s, SECOND_SET));
      if (!secondSet.el.hidden) setHtmlOf(secondSet.value, s.collapse.bestFbps, secondSetHtml);
      for (const { n, c, picker, go, goalHtml, rewardHtml } of rows) {
        const open = omegaOpen(s, n);
        setShown(c.el, open);
        if (!open) continue;
        setClass(c.el, "active", o.active === n);
        setHtmlOf(c.done, omegaComp(s, n), compHtml);
        setHtmlOf(c.value, omegaReward(s, n), rewardHtml);
        setHtmlOf(c.goal, o.best[n - 1], goalHtml);
        setText(go.el, o.active === n ? "Exit" : "Enter");
        go.update(s);
        picker?.update(s);
      }
    },
  };
}
