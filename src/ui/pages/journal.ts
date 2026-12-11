import { story, type StoryEntry } from "../../config/story";
import type { State } from "../../game/state";
import { lessons, storyShown } from "../../game/story";
import type { Game } from "../contract";
import { button, h, put, setClass, setShown, setText } from "../dom";
import { ICON } from "../format";
import { hydraSvg } from "../puzzle";
import { debugShown } from "./debug";

const LEAVE_MS = 260;

export interface JournalDialog {
  readonly root: HTMLElement;
  readonly open: boolean;
  /** Entries the save shows; drafts only while debug tools are on. */
  shown(s: State): readonly StoryEntry[];
  /** Counts entries that unlocked without playing, unread and unlisted since the Journal last opened. */
  unseen(s: State): number;
  toggle(): void;
  close(): void;
  update(s: State): void;
}

/** Builds a centered Journal reader dialog listing individual entries for reading and replay. */
export function journalDialog(trigger: HTMLButtonElement, game: Game, state: () => State): JournalDialog {
  const root = h("div", "journal-backdrop");
  root.hidden = true;
  const dialog = h("div", "journal-dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", "Journal");

  const nav = h("aside", "journal-nav");
  const navHead = h("div", "journal-nav-head");
  const navTitle = h("span", "journal-nav-title", "Journal");
  const navClose = button("×", () => close(), "journal-close journal-nav-close", "Close (Esc)");
  navClose.setAttribute("aria-label", "Close Journal");
  const navList = h("div", "journal-list");
  navList.setAttribute("role", "listbox");
  navList.setAttribute("aria-label", "Entries");
  put(navHead, navTitle, navClose);
  put(nav, navHead, navList);

  const reader = h("section", "journal-reader");
  const head = h("header", "journal-head");
  const back = button("← Entries", () => setPicking(true), "journal-back");
  const titleWrap = h("div", "journal-title-wrap");
  const title = h("h2", "journal-title");
  const draftTag = h("span", "journal-draft", "Draft");
  put(titleWrap, title, draftTag);
  const actions = h("div", "journal-actions");
  const playBtn = button("", () => replay(), "journal-play", "Replay story");
  playBtn.innerHTML = `${ICON.play}<span>Replay</span>`;
  const closeBtn = button("×", () => close(), "journal-close", "Close (Esc)");
  closeBtn.setAttribute("aria-label", "Close Journal");
  put(actions, playBtn, closeBtn);
  put(head, back, titleWrap, actions);

  const body = h("div", "journal-body");
  const article = h("article", "journal-article");
  body.append(article);
  put(reader, head, body);
  put(dialog, nav, reader);
  root.append(dialog);

  const entries: StoryEntry[] = [];
  const items = new Map<string, HTMLButtonElement>();
  const seen = new Set<string>();
  let seenSave: State | null = null;
  let listKey = "";
  let selectedId = "";
  let renderedId = "";
  let isOpen = false;
  let picking = false;
  let leaving = 0;

  const shown = (s: State): readonly StoryEntry[] => {
    const debug = debugShown();
    entries.length = 0;
    for (const e of story()) if (storyShown(s, e, debug)) entries.push(e);
    return entries;
  };

  /** Returns the ids listed in an open Journal for this save. */
  const seenIn = (s: State): Set<string> => {
    if (s !== seenSave) seen.clear();
    seenSave = s;
    return seen;
  };

  const unseen = (s: State): number => {
    const ids = seenIn(s);
    return shown(s).reduce((n, e) => n + (ids.has(e.id) || s.story.read.includes(e.id) || s.story.due.includes(e.id) ? 0 : 1), 0);
  };

  const setPicking = (on: boolean): void => {
    picking = on;
    setClass(dialog, "picking", on);
  };

  const lessonCard = (e: StoryEntry, k: number, spec: string): HTMLElement => {
    const card = button("", () => {
      close();
      game.playStory(e.id, k);
    }, "journal-lesson", "Play this tutorial part alone");
    const pic = h("span", "journal-lesson-pic");
    pic.innerHTML = hydraSvg(spec, false);
    const label = h("span", "journal-lesson-label");
    label.innerHTML = `${ICON.play}<span>Play tutorial</span>`;
    put(card, pic, label);
    return card;
  };

  const renderEntry = (e: StoryEntry): void => {
    setText(title, e.title);
    setShown(draftTag, e.draft);
    playBtn.setAttribute("aria-label", `Replay ${e.title}`);
    const nodes: HTMLElement[] = [];
    const parts = lessons(e);
    let gap = false;
    for (let i = 0; i < e.beats.length; i++) {
      const k = e.lessons.findIndex(([from]) => from === i);
      if (k >= 0) {
        nodes.push(lessonCard(e, k, parts[k]!.spec));
        gap = false;
        i = e.lessons[k]![1] - 1;
        continue;
      }
      const b = e.beats[i]!;
      if (b.kind === "battle" || (b.kind === "ordinal" && b.on) || (b.kind === "wait" && b.until === "battle" && b.mark === null)) {
        if (nodes.length > 0) gap = true;
        continue;
      }
      if (b.kind !== "say") continue;
      if (gap) {
        nodes.push(h("hr", "journal-break"));
        gap = false;
      }
      const p = h("p", "journal-text");
      p.innerHTML = b.html;
      nodes.push(p);
    }
    if (nodes.length === 0) nodes.push(h("p", "journal-empty", "No text here. Press Replay to watch."));
    article.replaceChildren(...nodes);
    body.scrollTop = 0;
  };

  const select = (id: string, markRead: boolean): void => {
    const s = state();
    const list = shown(s);
    const target = list.find((e) => e.id === id) ?? list[0];
    if (!target) return;
    selectedId = target.id;
    if (markRead && !s.story.read.includes(target.id)) s.story.read.push(target.id);
    if (renderedId !== target.id) {
      renderedId = target.id;
      renderEntry(target);
    }
    syncList(s, list);
    setPicking(false);
  };

  const syncList = (s: State, list: readonly StoryEntry[]): void => {
    const next = list.map((e) => `${e.id}:${e.draft ? 1 : 0}`).join("|");
    if (next !== listKey) {
      listKey = next;
      items.clear();
      const buttons = list.map((e) => {
        const b = button("", () => select(e.id, true), "journal-item");
        b.setAttribute("role", "option");
        b.append(h("span", "journal-item-name", e.title));
        if (e.draft) b.append(h("span", "journal-draft", "Draft"));
        items.set(e.id, b);
        return b;
      });
      navList.replaceChildren(...buttons);
    }
    for (const e of list) {
      const b = items.get(e.id);
      if (!b) continue;
      const active = e.id === selectedId;
      setClass(b, "on", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
      setClass(b, "unread", !s.story.read.includes(e.id));
    }
  };

  const replay = (): void => {
    const id = selectedId;
    if (!id) return;
    close();
    game.playStory(id);
  };

  const openDialog = (): void => {
    const s = state();
    const list = shown(s);
    if (list.length === 0) return;
    isOpen = true;
    window.clearTimeout(leaving);
    setClass(root, "leaving", false);
    root.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    setClass(trigger, "new", false);
    for (const e of list) seenIn(s).add(e.id);
    const firstUnread = list.find((e) => !s.story.read.includes(e.id));
    const pick = firstUnread?.id ?? (list.some((e) => e.id === selectedId) ? selectedId : list[0]!.id);
    const narrow = window.innerWidth < 720 && list.length > 1;
    if (narrow) {
      selectedId = pick;
      syncList(s, list);
      setPicking(true);
    } else {
      select(pick, true);
    }
  };

  const close = (): void => {
    if (!isOpen) return;
    isOpen = false;
    setClass(root, "leaving", true);
    leaving = window.setTimeout(() => {
      root.hidden = true;
      setClass(root, "leaving", false);
    }, LEAVE_MS);
    trigger.setAttribute("aria-expanded", "false");
  };

  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  trigger.addEventListener("click", () => (isOpen ? close() : openDialog()));
  root.addEventListener("pointerdown", (e) => {
    if (e.target === root) close();
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (!isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        trigger.focus();
      } else {
        e.stopPropagation();
      }
    },
    { capture: true },
  );

  return {
    root,
    get open() {
      return isOpen;
    },
    shown,
    unseen,
    toggle: () => (isOpen ? close() : openDialog()),
    close,
    update: (s) => {
      const list = shown(s);
      if (isOpen && (list.length === 0 || document.body.classList.contains("story-on"))) return close();
      if (!isOpen) return;
      syncList(s, list);
      if (!list.some((e) => e.id === selectedId) && list[0]) select(list[0].id, !picking);
    },
  };
}
