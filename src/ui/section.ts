import type { State } from "../game/state";
import { button, h, put, setClass, setShown } from "./dom";
import { hint } from "./keys";
import type { Page } from "./tabs";

/** Lets a page mark its launcher with a dot once the interface has settled. */
export interface Notice {
  primed(): boolean;
  flag(): void;
}

interface Launcher {
  readonly key: string;
  readonly name: string;
  readonly icon: string;
  readonly page: Page;
  readonly visible: (s: State) => boolean;
  readonly column: boolean;
  readonly button: HTMLButtonElement;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Overlays for low-traffic pages, opened from a dock of round buttons; the stage dims the game behind the open overlay and draws its card. */
export class Sections {
  readonly root = h("div", "section-host");
  readonly dock = h("nav", "dock");
  private readonly panel = h("div", "section-panel");
  private readonly bar = h("div", "section-bar");
  private readonly title = h("span", "section-title");
  private readonly body = h("div", "section-body");
  private readonly launchers: Launcher[] = [];
  private current: Launcher | null = null;
  private isPrimed = false;

  constructor(
    private readonly state: () => State,
    private readonly onClose: () => void,
  ) {
    const close = button("×", () => this.close(), "section-close", hint("skip"));
    close.setAttribute("aria-label", "Close");
    put(this.bar, this.title, close);
    put(this.panel, this.bar, this.body);
    put(this.root, this.panel);
    this.dock.setAttribute("aria-label", "Overlays");
    setShown(this.root, false);
  }

  /** Name of the open overlay, or "". */
  get open(): string {
    return this.current?.key ?? "";
  }

  /** Returns the notice through which the page of overlay key marks its launcher. */
  notice(key: string): Notice {
    return { primed: () => this.isPrimed, flag: () => this.flag(key) };
  }

  /** Adds a dock button that opens page as an overlay; a column page stands at the left beside the stage. */
  add(key: string, name: string, icon: string, page: Page, visible: (s: State) => boolean, column = false): void {
    const b = button("", () => this.show(key), "dock-button");
    b.innerHTML = `${icon}<span>${name}</span>`;
    b.title = name;
    b.hidden = true;
    this.dock.append(b);
    page.root.setAttribute("aria-label", name);
    this.launchers.push({ key, name, icon, page, visible, column, button: b });
  }

  show(key: string): void {
    const l = this.launchers.find((x) => x.key === key);
    const s = this.state();
    if (!l || l === this.current || !l.visible(s)) return;
    this.close();
    this.current = l;
    this.title.innerHTML = `${l.icon}<span>${l.name}</span>`;
    this.body.replaceChildren(l.page.root);
    setShown(l.page.root, true);
    setShown(this.root, true);
    setClass(this.root, "column", l.column);
    setClass(l.button, "new", false);
    document.body.classList.add("in-section", `section-${key}`);
    l.page.shown?.(true);
    l.page.update(s);
  }

  close(): void {
    const l = this.current;
    if (!l) return;
    document.body.classList.remove("in-section", `section-${l.key}`);
    this.current = null;
    setShown(this.root, false);
    this.onClose();
    l.page.shown?.(false);
  }

  /** Reveals launchers, lets every page watch the state, and refreshes the open page; busy hides it while its stage plays. */
  update(s: State, busy: boolean): void {
    for (const l of this.launchers) {
      const on = l.visible(s);
      if (on && l.button.hidden && this.isPrimed) setClass(l.button, "new", true);
      setShown(l.button, on);
      l.page.watch?.(s);
    }
    setClass(this.root, "busy", busy);
    this.current?.page.update(s);
    this.isPrimed = true;
  }

  /** Returns the open overlay's panel, or null. */
  frame(): Rect | null {
    if (!this.current) return null;
    const r = this.panel.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }

  /** Returns the open overlay's stage: the panel below its bar, beside a column page; null when closed. */
  stage(): Rect | null {
    if (!this.current) return null;
    const p = this.panel.getBoundingClientRect();
    const top = this.bar.getBoundingClientRect().bottom;
    const left = this.current.column && !this.root.classList.contains("busy") ? this.body.getBoundingClientRect().right : p.left;
    return { x: left, y: top, w: p.right - left, h: Math.max(120, p.bottom - top) };
  }

  private flag(key: string): void {
    const l = this.launchers.find((x) => x.key === key);
    if (l && l !== this.current) setClass(l.button, "new", true);
  }
}
