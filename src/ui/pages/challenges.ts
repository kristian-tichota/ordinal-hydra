import { CHALLENGES, CHALLENGE_NINE } from "../../config";
import { canComplete, canEnter } from "../../game/actions";
import { omegaUnlocked } from "../../game/omega";
import { NINE, challengeGoal, challengeReward, hasAleph } from "../../game/rules";
import type { State } from "../../game/state";
import type { Confirm, Guarded } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { challengeName, opCost, times } from "../format";
import { type View, challengeCard } from "../kit";
import { baselessUnlocked } from "../status";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { omegaView } from "./omega";

const MAX_COMPLETIONS = 3;
const NINE_ALEPH = 10;
const PAIR_OMEGA = 1;

const rewardHtml = (x: number): string => times(x, 2);
const goalHtml = (x: number): string => (Number.isFinite(x) ? opCost(x) : "");

/** Whether Challenge c is played: entered directly or paired by Omega Challenge 1. */
function running(s: State, c: number): boolean {
  return s.challenge === c || (s.omega.active === PAIR_OMEGA && (s.omega.pair[0] === c || s.omega.pair[1] === c));
}

/** Creates the Challenge cards, Challenge 9 last once Aleph 10 is owned. */
function challengeCards(game: Game, confirm: Confirm): View {
  const root = h("div");
  const entry = (c: number): Guarded => confirm.button("Enter", { name: challengeName(c), act: () => game.enterChallenge(c), enabled: (s) => canEnter(s, c) });
  const cards = CHALLENGES.map((spec, i) => {
    const enter = entry(i + 1);
    const base = challengeCard(root, challengeName(i + 1), spec.rule, spec.reward, enter);
    const pips = h("span", "pips");
    const dots = Array.from({ length: MAX_COMPLETIONS }, () => pips.appendChild(h("i")));
    const reward = h("span");
    put(base.side, pips, reward);
    return { ...base, enter, dots, reward };
  });
  const nineEnter = entry(NINE);
  const nine = challengeCard(root, challengeName(NINE), CHALLENGE_NINE.rule, CHALLENGE_NINE.reward, nineEnter);

  return {
    root,
    update: (s) => {
      const reentry = baselessUnlocked(s);
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const target = challengeGoal(s, i + 1);
        setClass(c.el, "active", running(s, i + 1));
        for (let j = 0; j < c.dots.length; j++) setClass(c.dots[j], "won", j < s.completions[i]);
        setHtmlOf(c.reward, challengeReward(s, i), rewardHtml);
        setShown(c.foot, Number.isFinite(target) || reentry);
        setHtmlOf(c.goal, target, goalHtml);
        c.enter.update(s);
      }
      setShown(nine.el, hasAleph(s, NINE_ALEPH));
      setClass(nine.el, "active", s.challenge === NINE);
      setTextOf(nine.side, s.nineCompletions, String);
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
      { name: "Challenges", view: challengeCards(game, confirm) },
      { name: "Omega Challenges", view: omegaView(game, confirm), visible: omegaUnlocked },
    ],
    (root) => {
      const complete = button("Complete", () => game.completeChallenge(), "green");
      const control = put(h("div", "row"), button("Exit", () => game.exitChallenge()), complete);
      root.append(control);
      return (s) => {
        setShown(control, s.challenge > 0);
        setOff(complete, !canComplete(s));
      };
    },
  );
}
