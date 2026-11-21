import { CHALLENGES } from "../../config";
import { canComplete, canEnter } from "../../game/actions";
import { challengeGoal, challengeReward } from "../../game/rules";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { challengeName, opHtml, prose } from "../format";
import type { Page } from "../tabs";

const MAX_COMPLETIONS = 3;

const rewardText = (x: number): string => `×${x.toFixed(2)}`;

function ruleHtml(rule: string): string {
  return rule
    .split(" · ")
    .map((r) => `<span class="tag">${prose(r)}</span>`)
    .join("");
}

/** Creates the Challenges tab: exit and complete controls and one card per Challenge. */
export function challengesPage(game: Game, confirm: Confirm): Page {
  const root = h("section", "page");
  const control = h("div", "row control");
  const complete = button("Complete", () => game.complete(), "green");
  put(control, button("Exit", () => game.exit()), complete);
  root.append(control);

  const cards = CHALLENGES.map((spec, i) => {
    const c = i + 1;
    const card = h("div", "card");
    const title = h("div", "title");
    const pips = h("span", "pips");
    const dots = Array.from({ length: MAX_COMPLETIONS }, () => pips.appendChild(h("i")));
    const reward = h("span", "mult");
    const right = h("span", "right");
    put(right, pips, reward);
    put(title, h("span", "", challengeName(c)), right);
    const rule = h("div", "tags");
    rule.innerHTML = ruleHtml(spec.rule);
    const effect = h("div", "reward");
    effect.innerHTML = prose(spec.reward);
    const enter = confirm.button("Enter", "", challengeName(c), () => game.enter(c), (s) => canEnter(s, c));
    const goal = h("span", "grow goal");
    const foot = h("div", "row");
    put(foot, enter.el, goal);
    put(card, title, rule, effect, foot);
    root.append(card);
    return { card, dots, reward, goal, foot };
  });

  return {
    root,
    update: (s) => {
      setShown(control, s.challenge > 0);
      setOff(complete, !canComplete(s));
      for (let i = 0; i < cards.length; i++) {
        const { card, dots, reward, goal, foot } = cards[i];
        const target = challengeGoal(s, i + 1);
        setClass(card, "active", s.challenge === i + 1);
        for (let j = 0; j < dots.length; j++) setClass(dots[j], "won", j < s.completions[i]);
        setTextOf(reward, challengeReward(s, i), rewardText);
        setShown(foot, Number.isFinite(target));
        setHtmlOf(goal, target, opHtml);
      }
    },
  };
}
