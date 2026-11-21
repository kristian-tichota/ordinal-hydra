import type { State } from "../game/state";
import { button, h, put, setClass, setShown } from "./dom";
import type { View } from "./kit";

export const TAB = { markup: 0, boosters: 1, challenges: 2, collapse: 3, verse: 4, arena: 5, options: 6 } as const;

const DENSE_TABS = 6;

/** A tab's content; update runs while it is open, watch on every update. */
export interface Page extends View {
  watch?(s: State): void;
}

interface Tab {
  readonly button: HTMLButtonElement;
  readonly page: Page;
  readonly visible: (s: State) => boolean;
}

/** Side panel with revealed tabs, folded to its tab strip when no tab is open. */
export class Tabs {
  readonly panel = h("aside", "panel");
  private readonly strip = h("nav", "tabs");
  private readonly tabs: Tab[] = [];
  private current: number = TAB.options;
  private isFolded = true;
  private isPrimed = false;

  constructor(
    private readonly app: HTMLElement,
    private readonly state: () => State,
  ) {
    put(this.panel, this.strip);
  }

  get folded(): boolean {
    return this.isFolded;
  }

  /** Whether the first update has run, after which reveals earn a dot. */
  get primed(): boolean {
    return this.isPrimed;
  }

  /** Adds a tab shown while visible holds; an icon replaces the name. */
  add(name: string, visible: (s: State) => boolean, page: Page, icon = ""): void {
    const i = this.tabs.length;
    const b = button(icon ? "" : name, () => (i === this.current && !this.isFolded ? this.close() : this.show(i)));
    if (icon) {
      b.innerHTML = icon;
      b.classList.add("gear");
      b.setAttribute("aria-label", name);
    }
    this.strip.append(b);
    this.panel.append(page.root);
    this.tabs.push({ button: b, page, visible });
  }

  show(i: number): void {
    const tab = this.tabs[i];
    const s = this.state();
    if (!tab?.visible(s)) return;
    this.current = i;
    setShown(tab.button, true);
    setClass(tab.button, "new", false);
    tab.page.update(s);
    this.fold(false);
  }

  close(): void {
    this.fold(true);
  }

  /** Opens the n-th visible tab, counting from one. */
  key(n: number): void {
    let k = 0;
    for (let i = 0; i < this.tabs.length; i++) if (!this.tabs[i].button.hidden && ++k === n) return this.show(i);
  }

  /** Marks tab i with a dot unless it is open. */
  flag(i: number): void {
    if (this.isFolded || this.current !== i) setClass(this.tabs[i].button, "new", true);
  }

  update(s: State): void {
    let shown = 0;
    for (let i = 0; i < this.tabs.length; i++) {
      const { button: b, page, visible } = this.tabs[i];
      const on = visible(s);
      if (on && b.hidden && this.isPrimed) setClass(b, "new", true);
      setShown(b, on);
      if (on) shown++;
      if (!on && this.current === i) {
        this.current = TAB.options;
        this.close();
      }
      page.watch?.(s);
    }
    setClass(this.strip, "dense", shown >= DENSE_TABS);
    if (!this.isFolded) this.tabs[this.current].page.update(s);
    this.isPrimed = true;
  }

  private fold(on: boolean): void {
    this.isFolded = on;
    setClass(this.app, "fold", on);
    for (let j = 0; j < this.tabs.length; j++) {
      const open = !on && j === this.current;
      setShown(this.tabs[j].page.root, open);
      setClass(this.tabs[j].button, "on", open);
    }
  }
}
