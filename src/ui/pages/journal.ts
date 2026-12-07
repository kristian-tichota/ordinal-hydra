import { STORY, type StoryEntry } from "../../config/story";
import type { State } from "../../game/state";
import { storyShown } from "../../game/story";
import type { Game } from "../contract";
import { button, h } from "../dom";
import { ICON } from "../format";
import type { View } from "../kit";
import { debugShown } from "./debug";

export interface Journal extends View {
  /** Entries the save shows; drafts only while debug tools are on. */
  shown(s: State): readonly StoryEntry[];
  unread(s: State): number;
}

/** Lists unlocked entries with text and replay; opening marks them read. */
export function journalView(game: Game, close: () => void): Journal {
  const root = h("div", "journal");
  const list: StoryEntry[] = [];
  let key = "";
  const shown = (s: State): readonly StoryEntry[] => {
    const debug = debugShown();
    list.length = 0;
    for (const e of STORY) if (storyShown(s, e, debug)) list.push(e);
    return list;
  };
  const entry = (e: StoryEntry): HTMLElement => {
    const box = h("div", "sec");
    const title = h("h3", "", e.title);
    if (e.draft) title.append(h("span", "journal-draft", "Draft"));
    const play = button("", () => {
      close();
      game.playStory(e.id);
    }, "val journal-play", "Play");
    play.innerHTML = ICON.play;
    play.setAttribute("aria-label", `Play ${e.title}`);
    title.append(play);
    box.append(title);
    for (const b of e.beats) {
      if (b.kind !== "say") continue;
      const p = h("p", "journal-text");
      p.innerHTML = b.html;
      box.append(p);
    }
    return box;
  };
  return {
    root,
    shown,
    unread: (s) => shown(s).reduce((n, e) => n + (s.story.read.includes(e.id) ? 0 : 1), 0),
    update: (s) => {
      const entries = shown(s);
      for (const e of entries) if (!s.story.read.includes(e.id)) s.story.read.push(e.id);
      const next = entries.map((e) => e.id).join("|");
      if (next === key) return;
      key = next;
      root.replaceChildren(...entries.map(entry));
    },
  };
}
