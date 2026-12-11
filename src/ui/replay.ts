import { ORACLE_UPGRADES, REPLAYS } from "../config";
import { replayGoal, targetCount } from "../game/oracle";
import { base } from "../game/rules";
import type { State } from "../game/state";
import { toHtml } from "../math/ordinal";
import type { Game } from "./contract";
import { button, h, put, setHtml, setText } from "./dom";

export interface ReplayInfo {
  readonly root: HTMLElement;
  open(): void;
  update(s: State): void;
}

/** Builds the replay card: the rule, the target, and the owned ITTM upgrades, with exit. */
export function replayInfo(game: Game): ReplayInfo {
  const root = h("div", "warn-backdrop replay-backdrop");
  root.hidden = true;
  const dialog = h("div", "warn-dialog");
  dialog.setAttribute("role", "dialog");
  const title = h("h2", "warn-title");
  const rule = h("p", "replay-rule");
  const goal = h("p", "replay-goal");
  const ups = h("ul", "replay-ups");
  const close = (): void => {
    root.hidden = true;
  };
  const exit = button("Exit replay", () => {
    close();
    game.exitReplay();
  });
  put(root, put(dialog, title, rule, goal, h("p", "replay-head", "ITTM upgrades"), ups, put(h("div", "warn-actions"), button("Close", close), exit)));
  root.addEventListener("pointerdown", (e) => {
    if (e.target === root) close();
  });
  window.addEventListener("keydown", (e) => {
    if (!root.hidden && e.key === "Escape") close();
  });
  let owned = "";
  return {
    root,
    open: () => {
      root.hidden = false;
    },
    update: (s) => {
      const r = s.oracle.replay;
      if (r === 0) return close();
      if (root.hidden) return;
      const spec = REPLAYS[r - 1];
      const target = replayGoal(s, r);
      setText(title, `${spec.name} replay`);
      setText(rule, spec.rule);
      setHtml(goal, target ? `Goal: ${toHtml(target)} · base ${base(s)} ${Number.isFinite(targetCount(s, target)) ? "can" : "cannot"} write it` : "");
      const list = ORACLE_UPGRADES.filter((_, i) => s.oracle.owned[i]).map((u) => u.text);
      const key = list.join("|");
      if (key === owned) return;
      owned = key;
      ups.replaceChildren(...(list.length > 0 ? list.map((t) => h("li", "", t)) : [h("li", "", "none")]));
    },
  };
}
