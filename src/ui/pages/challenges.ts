import { CHALLENGES, CHALLENGE_NINE, CHALLENGE_REWARDS, CORE, KEY_ALEPHS } from "../../config";
import { canComplete, canEnter } from "../../game/actions";
import { omegaUnlocked } from "../../game/omega";
import { EIGHT, NINE, challengeGoal, challengeMult, challengeReward, completionSum, eightIncrementyMult, entered, hasAleph, milestone } from "../../game/rules";
import { type Confirm, type Guarded, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { challengeName, challengeSvg, liveTimesHtml, opCost, times } from "../format";
import { type View, challengeRow } from "../kit";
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

/** Creates one row per Challenge, with Challenge 9 last once Aleph 10 is owned. */
function challengeRows(game: Game, confirm: Confirm): View {
  const root = h("div");
  const note = root.appendChild(h("p", "chal-note", `${CHALLENGE_REWARDS} `));
  const mult = note.appendChild(h("b"));
  note.append(", ");
  const sum = note.appendChild(h("span"));
  const list = root.appendChild(h("div", "chal-list"));
  const columns = h("div", "chal-cols");
  const entry = (c: number): Guarded => confirm.button("Enter", { name: challengeName(c), act: () => game.enterChallenge(c), enabled: (s) => canEnter(s, c), resets: RUN_RESET });
  const rows = CHALLENGES.map((spec, i) => {
    const enter = entry(i + 1);
    const tall = i + 1 >= COLUMN_FROM;
    if (tall && !columns.parentElement) list.append(columns);
    const row = challengeRow(tall ? columns : list, idHtml(i + 1), spec.rule, spec.reward, enter);
    if (tall) row.el.classList.add("chal-col");
    row.done.classList.add("pips");
    const dots = Array.from({ length: CORE.completions }, () => row.done.appendChild(h("i")));
    const count = row.done.appendChild(h("span"));
    count.hidden = true;
    return { ...row, enter, dots, count };
  });
  const eightIncrementy = rows[EIGHT - 1].value.parentElement!.appendChild(h("span"));
  const nineEnter = entry(NINE);
  const nine = challengeRow(list, idHtml(NINE), CHALLENGE_NINE.rule, CHALLENGE_NINE.reward, nineEnter);
  setShown(nine.goal, false);
  resetBy(list, RESET.collapse);

  return {
    root,
    update: (s) => {
      setHtmlOf(mult, challengeMult(s), liveTimesHtml);
      setTextOf(sum, completionSum(s), completionsText);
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
      const complete = button("Complete", () => game.completeChallenge(), "primary", `Resets ${RUN_RESET}`);
      const exit = confirm.button("Exit", { name: "Leaving the Challenge", act: () => game.exitChallenge(), enabled: (s) => s.challenge > 0, resets: RUN_RESET });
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
