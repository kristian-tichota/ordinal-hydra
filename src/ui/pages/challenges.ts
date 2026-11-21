import { CHALLENGES, CHALLENGE_NINE } from "../../config";
import { canComplete, canEnter } from "../../game/actions";
import { NINE, challengeGoal, challengeReward, hasAleph } from "../../game/rules";
import type { Confirm } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { challengeName, opHtml, prose } from "../format";
import type { Page } from "../tabs";

const MAX_COMPLETIONS = 3;
const NINE_ALEPH = 10;

const rewardText = (x: number): string => `×${x.toFixed(2)}`;

function ruleHtml(rule: string): string {
  return rule
    .split(" · ")
    .map((r) => `<span class="tag">${prose(r)}</span>`)
    .join("");
}

interface Card {
  card: HTMLElement;
  right: HTMLElement;
  goal: HTMLElement;
  foot: HTMLElement;
}

/** Appends a Challenge card: title, rule tags, an optional reward, and two-press entry. */
function challengeCard(root: HTMLElement, game: Game, confirm: Confirm, c: number, rule: string, reward: string): Card {
  const card = h("div", "card");
  const title = h("div", "title");
  const right = h("span", "right");
  put(title, h("span", "", challengeName(c)), right);
  const rules = h("div", "tags");
  rules.innerHTML = ruleHtml(rule);
  put(card, title, rules);
  if (reward) {
    const effect = h("div", "reward");
    effect.innerHTML = prose(reward);
    card.append(effect);
  }
  const enter = confirm.button("Enter", "", challengeName(c), () => game.enter(c), (s) => canEnter(s, c));
  const goal = h("span", "grow goal");
  const foot = h("div", "row");
  put(foot, enter.el, goal);
  card.append(foot);
  root.append(card);
  return { card, right, goal, foot };
}

/** Creates the Challenges tab: exit and complete controls and one card per Challenge. */
export function challengesPage(game: Game, confirm: Confirm): Page {
  const root = h("section", "page");
  const control = h("div", "row control");
  const complete = button("Complete", () => game.complete(), "green");
  put(control, button("Exit", () => game.exit()), complete);
  root.append(control);

  const cards = CHALLENGES.map((spec, i) => {
    const base = challengeCard(root, game, confirm, i + 1, spec.rule, spec.reward);
    const pips = h("span", "pips");
    const dots = Array.from({ length: MAX_COMPLETIONS }, () => pips.appendChild(h("i")));
    const reward = h("span", "mult");
    put(base.right, pips, reward);
    return { ...base, dots, reward };
  });
  const nine = challengeCard(root, game, confirm, NINE, CHALLENGE_NINE.rule, CHALLENGE_NINE.reward);
  const nineCount = nine.right.appendChild(h("span", "mult"));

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
      setShown(nine.card, hasAleph(s, NINE_ALEPH));
      setClass(nine.card, "active", s.challenge === NINE);
      setTextOf(nineCount, s.nineCompletions, String);
    },
  };
}
