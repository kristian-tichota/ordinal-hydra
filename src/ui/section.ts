import type { State } from "../game/state";
import { button, h, put, setClass, setShown } from "./dom";
import { hint } from "./keys";
import type { Page } from "./tabs";

/** A full-screen section for a low-traffic page; the side panel, header, and main controls step aside while it is open. */
export class Sections {
  readonly root = h("div", "section-host");
  private readonly bar = h("div", "section-bar");
  private readonly title = h("span", "section-title");
  private readonly body = h("div", "section-body");
  private page: Page | null = null;
  private key = "";
  private column = false;

  constructor(private readonly onClose: () => void) {
    const close = button("×", () => this.close(), "section-close", hint("skip"));
    close.setAttribute("aria-label", "Close");
    put(this.bar, this.title, close);
    put(this.root, this.bar, this.body);
    setShown(this.root, false);
  }

  /** Name of the open section, or "". */
  get open(): string {
    return this.key;
  }

  /** Opens a page as a full-screen section named by key, with a title and glyph; a column page stands at the left beside the stage. */
  show(key: string, name: string, icon: string, page: Page, s: State, column = false): void {
    if (this.key === key) return;
    this.close();
    this.key = key;
    this.page = page;
    this.column = column;
    this.title.innerHTML = `${icon}<span>${name}</span>`;
    this.body.replaceChildren(page.root);
    setShown(page.root, true);
    setShown(this.root, true);
    document.body.classList.add("in-section", `section-${key}`);
    setClass(this.root, "column", column);
    page.shown?.(true);
    page.update(s);
  }

  close(): void {
    if (!this.page) return;
    const page = this.page;
    document.body.classList.remove("in-section", `section-${this.key}`);
    this.page = null;
    this.key = "";
    setShown(this.root, false);
    this.onClose();
    page.shown?.(false);
  }

  /** Refreshes the open page; busy hides the page while the section's stage plays. */
  update(s: State, busy: boolean): void {
    setClass(this.root, "busy", busy);
    this.page?.update(s);
  }

  /** Returns the bottom edge of the title bar and the right edge of a side column, if the page has one. */
  edges(): { top: number; left: number } {
    const top = this.bar.getBoundingClientRect().bottom;
    return { top, left: this.column ? this.body.getBoundingClientRect().right : 0 };
  }
}
