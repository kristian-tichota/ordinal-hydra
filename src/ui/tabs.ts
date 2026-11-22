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

/** Marks a tab button as selected. */
export function select(b: HTMLButtonElement, on: boolean): void {
  if (b.classList.contains("on") === on) return;
  b.classList.toggle("on", on);
  b.setAttribute("aria-selected", on ? "true" : "false");
}

const STEP: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity };

/** Moves focus and selection along a tab strip with the arrow, Home, and End keys. */
export function arrowKeys(nav: HTMLElement): void {
  nav.addEventListener("keydown", (e) => {
    const step = STEP[e.key];
    if (step === undefined || !(e.target instanceof HTMLButtonElement)) return;
    const shown = [...nav.querySelectorAll<HTMLButtonElement>("button:not([hidden])")];
    const at = shown.indexOf(e.target);
    const next = Number.isFinite(step) ? shown[(at + step + shown.length) % shown.length] : shown[step > 0 ? shown.length - 1 : 0];
    e.preventDefault();
    if (!next || next === e.target) return;
    next.focus();
    next.click();
  });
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
    readonly state: () => State,
  ) {
    this.strip.setAttribute("role", "tablist");
    arrowKeys(this.strip);
    put(this.panel, this.strip);
  }

  get folded(): boolean {
    return this.isFolded;
  }

  /** Whether the first update has run, after which reveals earn a dot. */
  get primed(): boolean {
    return this.isPrimed;
  }

  /** Adds a tab shown while visible holds; utility tabs show only their icon. */
  add(name: string, visible: (s: State) => boolean, page: Page, icon = "", utility = false): void {
    const i = this.tabs.length;
    const b = button("", () => (i === this.current && !this.isFolded ? this.close() : this.show(i)));
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", "false");
    if (utility) {
      b.innerHTML = icon;
      b.classList.add("gear");
      b.setAttribute("aria-label", name);
      b.title = name;
    } else if (icon) {
      b.innerHTML = `${icon}<span>${name}</span>`;
      b.classList.add("tab-icon");
    } else {
      b.textContent = name;
    }
    page.root.setAttribute("role", "tabpanel");
    page.root.setAttribute("aria-label", name);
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
      select(this.tabs[j].button, open);
    }
  }
}
