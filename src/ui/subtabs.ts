import type { State } from "../game/state";
import { button, h, setClass, setShown } from "./dom";
import type { View } from "./kit";
import { type Page, type Tabs, arrowKeys, select } from "./tabs";

export interface Subtab {
  name: string;
  view: View;
  visible?: (s: State) => boolean;
  /** Count of entries; growth marks the sub-tab as new. */
  news?: (s: State) => number;
  /** Whether the sub-tab is marked as new from the first update. */
  greet?: (s: State) => boolean;
}

const ROWS_FROM = 6;

/** Sub-tabs inside a page; the strip shows once two are revealed. */
class Subtabs {
  private readonly nav = h("nav", "subtabs");
  private readonly buttons: HTMLButtonElement[];
  private readonly seen: number[];
  private current = 0;
  private shown = 0;

  constructor(
    bar: HTMLElement,
    parent: HTMLElement,
    private readonly entries: readonly Subtab[],
    private readonly tabs: Tabs,
    private readonly tab: number,
  ) {
    this.nav.setAttribute("role", "tablist");
    arrowKeys(this.nav);
    this.buttons = entries.map((e, i) => {
      const b = this.nav.appendChild(button(e.name, () => this.open(i)));
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", "false");
      e.view.root.setAttribute("role", "tabpanel");
      return b;
    });
    this.seen = entries.map(() => 0);
    bar.append(this.nav);
    for (const e of entries) parent.append(e.view.root);
    this.select(0);
  }

  /** Reveals sub-tabs, marking new ones, and leaves a sub-tab that disappeared. */
  watch(s: State): void {
    let shown = 0;
    let first = -1;
    let lost = false;
    for (let i = 0; i < this.entries.length; i++) {
      const b = this.buttons[i];
      const on = this.entries[i].visible?.(s) ?? true;
      if (on && b.hidden && this.tabs.primed) {
        setClass(b, "new", true);
        this.tabs.flag(this.tab);
      }
      setShown(b, on);
      const news = this.entries[i].news?.(s) ?? 0;
      if (on && news > this.seen[i] && i !== this.current) {
        if (this.tabs.primed) this.tabs.flag(this.tab);
        if (this.tabs.primed || this.entries[i].greet?.(s)) setClass(b, "new", true);
      }
      this.seen[i] = news;
      if (on) {
        shown++;
        if (first < 0) first = i;
      } else if (i === this.current) lost = true;
    }
    if (lost && first >= 0) this.select(first);
    setShown(this.nav, shown > 1);
    if (shown !== this.shown) {
      this.shown = shown;
      setClass(this.nav, "rows", shown >= ROWS_FROM);
      this.nav.style.setProperty("--cols", String(Math.ceil(shown / 2)));
    }
  }

  update(s: State): void {
    this.entries[this.current].view.update(s);
  }

  private open(i: number): void {
    this.entries[i].view.update(this.tabs.state());
    this.select(i);
  }

  private select(i: number): void {
    this.current = i;
    for (let j = 0; j < this.entries.length; j++) {
      setShown(this.entries[j].view.root, j === i);
      select(this.buttons[j], j === i);
    }
    setClass(this.buttons[i], "new", false);
  }
}

/** Creates a tab page: an optional header, its revealed sub-tabs, and menu buttons beside them. */
export function tabbedPage(tabs: Tabs, tab: number, entries: readonly Subtab[], head?: (root: HTMLElement) => (s: State) => void, tools: readonly HTMLElement[] = []): Page {
  const root = h("section", "page");
  const updateHead = head?.(root);
  const bar = tools.length > 0 ? root.appendChild(h("div", "subbar")) : root;
  const subtabs = new Subtabs(bar, root, entries, tabs, tab);
  bar.append(...tools);
  return {
    root,
    watch: (s) => subtabs.watch(s),
    update: (s) => {
      updateHead?.(s);
      subtabs.update(s);
    },
  };
}
