import { CHALLENGES, CHALLENGE_NINE, CHALLENGE_REWARDS, CORE, KEY_ALEPHS, SINGULARITY } from "../../config";
import { canComplete, canEnter } from "../../game/actions";
import { omegaUnlocked } from "../../game/omega";
import { EIGHT, NINE, base, challengeBulk, challengeGoal, challengeMult, challengeReward, completionSum, double, dynamicCap, eightIncrementyCurve, eightIncrementyMult, entered, has, hasAleph, hasFunction, inChal, milestone } from "../../game/rules";
import type { State } from "../../game/state";
import { type Confirm, type Guarded, runReset } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf, setTitle } from "../dom";
import { challengeName, challengeSvg, liveTimesHtml, opCost, shortText, times } from "../format";
import { type View, challengeRow, liveTip, rulesHtml } from "../kit";
import { baselessUnlocked } from "../status";
import { resetBy } from "../steady";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { omegaView } from "./omega";
import { RESET } from "../../game/tree";

const rewardHtml = (x: number): string => times(x, 2);
const goalHtml = (x: number): string => (Number.isFinite(x) ? opCost(x) : "");
const nineText = (n: number): string => `✓ ${n}`;
const idHtml = (c: number): string => `${challengeSvg(c)}${c}`;
const completionsText = (n: number): string => `${n} completion${n === 1 ? "" : "s"}`;
const eightIncrementyHtml = (x: number): string => `<br>Incrementy <b>${times(x, 2)}</b>`;
const COLUMN_FROM = 6;
const BUY_BOOSTERS = 1;
const SLOW_DRAIN = 2;
const threeRules = (factor: number): string => rulesHtml(`${CHALLENGES[2].rule} ×${shortText(factor)}`);
const eightRules = (cap: number): string => rulesHtml(`${CHALLENGES[EIGHT - 1].rule} · cap $\\omega^{\\omega ${cap}}$`);

function sixRules(flags: number): string {
  const drop = CORE.dynamicDrainPerMs * 1000 / (flags & SLOW_DRAIN ? CORE.dynamicDrainSlow : 1);
  const buying = flags & BUY_BOOSTERS ? "Booster upgrades allowed" : "no Booster purchases";
  return rulesHtml(`Dynamic Factor drops ${String(drop).replace("e+", "e")}/s · ${buying} · ${CHALLENGES[5].rule}`);
}

function rewardHint(s: State, i: number): string {
  const n = s.completions[i];
  const eight = i === EIGHT - 1;
  const power = !eight && n === 0 && milestone(s, 20) ? 0.25 : CORE.challengeCurve[Math.min(n, CORE.completions)];
  const level = `(1+L${has(s, 11) ? "+3" : ""})`;
  const source = eight ? "\\text{cap}" : has(s, 1) ? `(${level} \\times ${shortText(double(s))})` : level;
  const variable = eight ? "" : ", where $L$ is the paid Factor level";
  const disabled = inChal(s, EIGHT) ? "Challenge 8 disables all Challenge rewards. "
    : i === 0 && inChal(s, 2) ? "Challenge 2 disables this reward. "
    : !eight && i >= s.factors.length ? `Unlock Factor ${i + 1} to activate this reward. ` : "";
  return `${disabled}The multiplier is $${source}^{${power}}$${variable}. The first three completions set the exponent to $0.5$, $0.75$ and $1$.`;
}

function eightGoalHint(s: State): string {
  const divisor = hasFunction(s, 63) ? " Function 63 divides this goal by the ℵ₀ Power multiplier." : "";
  return `After $n$ completions, the OP goal is ${shortText(CORE.challengeEightGoal)} $\\times 2^{n(n+1)/2}$.${divisor}`;
}

/** Creates one row per Challenge, with Challenge 9 last once Aleph 10 is owned. */
function challengeRows(game: Game, confirm: Confirm): View {
  const root = h("div");
  const note = root.appendChild(h("p", "chal-note", `${CHALLENGE_REWARDS} `));
  const mult = note.appendChild(h("b"));
  note.append(", ");
  const sum = note.appendChild(h("span"));
  const list = root.appendChild(h("div", "chal-list"));
  const columns = h("div", "chal-cols");
  const entry = (c: number): Guarded => confirm.runButton("Enter", { name: challengeName(c), act: () => game.enterChallenge(c), enabled: (s) => canEnter(s, c) });
  const rows = CHALLENGES.map((spec, i) => {
    const enter = entry(i + 1);
    const tall = i + 1 >= COLUMN_FROM;
    if (tall && !columns.parentElement) list.append(columns);
    const row = challengeRow(tall ? columns : list, idHtml(i + 1), spec.rule, spec.reward, enter);
    liveTip(row.value.parentElement!, (s) => rewardHint(s, i));
    if (tall) row.el.classList.add("chal-col");
    row.done.classList.add("pips");
    const dots = Array.from({ length: CORE.completions }, () => row.done.appendChild(h("i")));
    const count = row.done.appendChild(h("span"));
    count.hidden = true;
    return { ...row, enter, dots, count };
  });
  const eightIncrementy = rows[EIGHT - 1].value.parentElement!.appendChild(h("span"));
  setTitle(rows[2].rules, "Challenge rewards ignore the extra free levels from this Challenge.");
  liveTip(rows[EIGHT - 1].rules, () => "Function 61 raises the cap from ω^(ω·3) to ω^(ω·4) only in base 5.", (s) => hasFunction(s, 61));
  liveTip(eightIncrementy, (s) => {
    if (s.completions[7] < 4) return "The fourth completion unlocks this bonus. It applies outside Challenge 8.";
    if (inChal(s, EIGHT)) return "The bonus resumes on exit. Further completions raise the exponent.";
    return `The multiplier is $C^{${eightIncrementyCurve(s)}}$, where $C$ is the Dynamic Factor cap, currently ${shortText(dynamicCap(s))}. Each completion raises the exponent.`;
  });
  liveTip(rows[EIGHT - 1].goal, eightGoalHint);
  const nineEnter = entry(NINE);
  const nine = challengeRow(list, idHtml(NINE), CHALLENGE_NINE.rule, CHALLENGE_NINE.reward, nineEnter);
  const omegaRule = nine.rules.appendChild(h("span", "", " · unavailable in Omega Challenges"));
  setTitle(nine.rules, "Entry refunds all paid Booster upgrades. Select Exit to end the Challenge.");
  setShown(nine.goal, false);
  resetBy(list, RESET.collapse);

  return {
    root,
    update: (s) => {
      setHtmlOf(mult, challengeMult(s), liveTimesHtml);
      setTextOf(sum, completionSum(s), completionsText);
      setHtmlOf(rows[2].rules, double(s), threeRules);
      setHtmlOf(rows[5].rules, (milestone(s, 1.5) ? BUY_BOOSTERS : 0) | (has(s, 14) ? SLOW_DRAIN : 0), sixRules);
      setHtmlOf(rows[EIGHT - 1].rules, hasFunction(s, 61) && base(s) === SINGULARITY.cappedEight ? 4 : 3, eightRules);
      const reentry = baselessUnlocked(s);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const target = challengeGoal(s, i + 1);
        const open = Number.isFinite(target) || reentry;
        setClass(r.el, "active", entered(s, i + 1));
        const beyond = s.completions[i] > CORE.completions;
        for (let j = 0; j < r.dots.length; j++) {
          setShown(r.dots[j], !beyond);
          setClass(r.dots[j], "won", j < s.completions[i]);
        }
        setShown(r.count, beyond);
        if (beyond) setTextOf(r.count, s.completions[i], nineText);
        setHtmlOf(r.value, challengeReward(s, i), rewardHtml);
        setHtmlOf(r.goal, target, goalHtml);
        setShown(r.goal, open);
        setShown(r.enter.el, open || i + 1 === EIGHT);
        r.enter.update(s);
      }
      const eightReward = milestone(s, 1.5);
      setShown(eightIncrementy, eightReward);
      if (eightReward) setHtmlOf(eightIncrementy, eightIncrementyMult(s), eightIncrementyHtml);
      setShown(nine.el, hasAleph(s, KEY_ALEPHS.nine));
      setShown(omegaRule, omegaUnlocked(s));
      setClass(nine.el, "active", s.challenge === NINE);
      setTextOf(nine.done, s.nineCompletions, nineText);
      nineEnter.update(s);
    },
  };
}

/** Creates the Challenges tab: exit and complete controls, Challenges, and Omega Challenges. */
export function challengesPage(game: Game, confirm: Confirm, tabs: Tabs): Page {
  return tabbedPage(
    tabs,
    TAB.challenges,
    [
      { name: "Challenges", view: challengeRows(game, confirm) },
      { name: "Omega Challenges", view: omegaView(game, confirm), visible: omegaUnlocked },
    ],
    (root) => {
      const complete = button("Complete", () => game.completeChallenge(), "primary");
      liveTip(complete, (s) => {
        if (!s.challenge) return "";
        if (!canComplete(s)) {
          const goal = challengeGoal(s);
          return Number.isFinite(goal) ? `Earn ${shortText(goal - s.op)} more OP to claim the reward.` : "There are no remaining goals. Select Exit to end the Challenge.";
        }
        return `Claim ${completionsText(milestone(s, 15) ? challengeBulk(s) : 1)} and leave the Challenge. This resets ${runReset(s)}.`;
      });
      const exit = confirm.runButton("Exit", { name: "Leaving the Challenge", act: () => game.exitChallenge(), enabled: (s) => s.challenge > 0 });
      const control = put(h("div", "row"), exit.el, complete);
      root.append(control);
      resetBy(control, RESET.collapse);
      return (s) => {
        setShown(control, s.challenge > 0);
        exit.update(s);
        setOff(complete, !canComplete(s));
      };
    },
  );
}
