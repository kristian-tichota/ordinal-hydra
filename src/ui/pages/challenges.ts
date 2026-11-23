import { CHALLENGES, CHALLENGE_NINE, CORE, KEY_ALEPHS } from "../../config";
import { canComplete, canEnter } from "../../game/actions";
import { omegaUnlocked } from "../../game/omega";
import { NINE, challengeGoal, challengeReward, entered, hasAleph } from "../../game/rules";
import { type Confirm, type Guarded, RUN_RESET } from "../confirm";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { challengeName, challengeSvg, opCost, times } from "../format";
import { type View, challengeCard, tiles } from "../kit";
import { baselessUnlocked } from "../status";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";
import { omegaView } from "./omega";

const rewardHtml = (x: number): string => times(x, 2);
const goalHtml = (x: number): string => (Number.isFinite(x) ? opCost(x) : "");
const nineText = (n: number): string => `${n} ✓`;

const challengeTitleHtml = (c: number): string => `${challengeSvg(c)}${challengeName(c)}`;
const tileHtml = (c: number): string => `${challengeSvg(c)}${c}`;

/** Creates the Challenge tiles and the card of the picked Challenge, Challenge 9 last once Aleph 10 is owned. */
function challengeCards(game: Game, confirm: Confirm): View {
  const root = h("div");
  const count = CHALLENGES.length + 1;
  const grid = tiles(root, Array.from({ length: count }, (_, i) => tileHtml(i + 1)), 4, (i) => all.forEach((c, j) => setShown(c.el, j === i)));
  const entry = (c: number): Guarded => confirm.button("Enter", { name: challengeName(c), act: () => game.enterChallenge(c), enabled: (s) => canEnter(s, c), resets: RUN_RESET });
  const pipRow = (): [HTMLElement, HTMLElement[]] => {
    const pips = h("span", "pips");
    return [pips, Array.from({ length: CORE.completions }, () => pips.appendChild(h("i")))];
  };
  const cards = CHALLENGES.map((spec, i) => {
    const enter = entry(i + 1);
    const base = challengeCard(root, challengeTitleHtml(i + 1), spec.rule, spec.reward, enter);
    const [pips, dots] = pipRow();
    const reward = h("span");
    put(base.side, pips, reward);
    const [tilePips, tileDots] = pipRow();
    const tileReward = h("span");
    put(grid.tiles[i].sub, tilePips, tileReward);
    return { ...base, enter, dots, reward, tileDots, tileReward };
  });
  const nineEnter = entry(NINE);
  const nine = challengeCard(root, challengeTitleHtml(NINE), CHALLENGE_NINE.rule, CHALLENGE_NINE.reward, nineEnter);
  const nineTile = grid.tiles[NINE - 1];
  const all = [...cards, nine];
  let active = -1;

  return {
    root,
    update: (s) => {
      const reentry = baselessUnlocked(s);
      const nineOpen = hasAleph(s, KEY_ALEPHS.nine);
      if (s.challenge !== active) {
        active = s.challenge;
        if (active > 0) grid.pick(active - 1);
        else if (grid.picked < 0) grid.pick(Math.max(0, s.completions.findIndex((n) => n < CORE.completions)));
      }
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const target = challengeGoal(s, i + 1);
        const on = entered(s, i + 1);
        setClass(c.el, "active", on);
        setClass(grid.tiles[i].el, "active", on);
        for (let j = 0; j < c.dots.length; j++) {
          setClass(c.dots[j], "won", j < s.completions[i]);
          setClass(c.tileDots[j], "won", j < s.completions[i]);
        }
        setHtmlOf(c.reward, challengeReward(s, i), rewardHtml);
        setHtmlOf(c.tileReward, challengeReward(s, i), rewardHtml);
        setShown(c.foot, Number.isFinite(target) || reentry);
        setHtmlOf(c.goal, target, goalHtml);
        c.enter.update(s);
      }
      setShown(nineTile.el, nineOpen);
      setClass(nineTile.el, "active", s.challenge === NINE);
      setTextOf(nineTile.sub, s.nineCompletions, nineText);
      setClass(nine.el, "active", s.challenge === NINE);
      setTextOf(nine.side, s.nineCompletions, String);
      if (!nineOpen && grid.picked === NINE - 1) grid.pick(0);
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
      const complete = button("Complete", () => game.completeChallenge(), "primary", `Resets ${RUN_RESET}`);
      const exit = confirm.button("Exit", { name: "Leaving the Challenge", act: () => game.exitChallenge(), enabled: (s) => s.challenge > 0, resets: RUN_RESET });
      const control = put(h("div", "row"), exit.el, complete);
      root.append(control);
      return (s) => {
        setShown(control, s.challenge > 0);
        exit.update(s);
        setOff(complete, !canComplete(s));
      };
    },
  );
}
