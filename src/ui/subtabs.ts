import type { State } from "../game/state";
import { button, h, setClass, setShown } from "./dom";
import type { View } from "./kit";
import type { Tabs } from "./tabs";

export interface Subtab {
  name: string;
  view: View;
  visible?: (s: State) => boolean;
}

/** Sub-tabs inside a page; the strip shows once two are revealed. */
export class Subtabs {
  private readonly nav = h("nav", "subtabs");
  private readonly buttons: HTMLButtonElement[];
  private current = 0;

  constructor(
    parent: HTMLElement,
    private readonly entries: readonly Subtab[],
    private readonly state: () => State,
    private readonly tabs: Tabs,
    private readonly tab: number,
  ) {
    this.buttons = entries.map((e, i) => this.nav.appendChild(button(e.name, () => this.open(i))));
    parent.append(this.nav);
    for (const e of entries) parent.append(e.view.root);
    this.select(0);
  }

  /** Reveals sub-tabs, marking new ones, and leaves a sub-tab that disappeared. */
  watch(s: State): void {
    let shown = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const b = this.buttons[i];
      const on = this.entries[i].visible?.(s) ?? true;
      if (on && b.hidden && this.tabs.primed) {
        setClass(b, "new", true);
        this.tabs.flag(this.tab);
      }
      setShown(b, on);
      if (on) shown++;
      else if (i === this.current) this.select(0);
    }
    setShown(this.nav, shown > 1);
  }

  update(s: State): void {
    this.entries[this.current].view.update(s);
  }

  private open(i: number): void {
    this.entries[i].view.update(this.state());
    this.select(i);
  }

  private select(i: number): void {
    this.current = i;
    for (let j = 0; j < this.entries.length; j++) {
      setShown(this.entries[j].view.root, j === i);
      setClass(this.buttons[j], "on", j === i);
    }
    setClass(this.buttons[i], "new", false);
  }
}
