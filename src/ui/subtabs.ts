import type { State } from "../game/state";
import { button, h, setClass, setShown, setTitle } from "./dom";
import type { View } from "./kit";
import { type Page, type Tabs, arrowKeys, select } from "./tabs";

export interface Subtab {
  name: string;
  view: View;
  visible?: (s: State) => boolean;
  /** Returns why the shown sub-tab cannot open yet, or "" once it can. */
  locked?: (s: State) => string;
  /** Shows a breathing dot on the closed sub-tab while it holds. */
  cue?: (s: State) => boolean;
}

const ROWS_FROM = 6;

/** Sub-tabs inside a page; the strip shows once two are revealed. */
class Subtabs {
  private readonly nav = h("nav", "subtabs");
  private readonly buttons: HTMLButtonElement[];
  private readonly shut: boolean[];
  private current = 0;
  private shown = 0;

  constructor(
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
    this.shut = entries.map(() => false);
    parent.append(this.nav);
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
      const why = on ? (this.entries[i].locked?.(s) ?? "") : "";
      const open = on && !why;
      if (open && (b.hidden || this.shut[i]) && this.tabs.primed) {
        setClass(b, "new", true);
        this.tabs.flag(this.tab);
      }
      setShown(b, on);
      this.lock(i, why);
      setClass(b, "cue", open && i !== this.current && (this.entries[i].cue?.(s) ?? false));
      if (on) shown++;
      if (open && first < 0) first = i;
      else if (!open && i === this.current) lost = true;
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

  /** Shuts or opens sub-tab i, naming its requirement in the title. */
  private lock(i: number, why: string): void {
    const b = this.buttons[i];
    setTitle(b, why);
    if (this.shut[i] === !!why) return;
    this.shut[i] = !!why;
    if (why) b.setAttribute("aria-disabled", "true");
    else b.removeAttribute("aria-disabled");
  }

  private open(i: number): void {
    if (this.shut[i]) return;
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
    setClass(this.buttons[i], "cue", false);
  }
}

/** Creates a tab page: an optional header, then its revealed sub-tabs. */
export function tabbedPage(tabs: Tabs, tab: number, entries: readonly Subtab[], head?: (root: HTMLElement) => (s: State) => void): Page {
  const root = h("section", "page");
  const updateHead = head?.(root);
  const subtabs = new Subtabs(root, entries, tabs, tab);
  return {
    root,
    watch: (s) => subtabs.watch(s),
    update: (s) => {
      updateHead?.(s);
      subtabs.update(s);
    },
  };
}
