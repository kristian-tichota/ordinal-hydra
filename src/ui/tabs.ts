import { SAVE_KEY } from "../config";
import type { State } from "../game/state";
import { button, h, put, setClass, setShown } from "./dom";
import { ICON } from "./format";
import type { View } from "./kit";
import { liveTip } from "./popover";

export const TAB = { markup: 0, boosters: 1, challenges: 2, collapse: 3, verse: 4, arena: 5, puzzles: 6, tree: 7, playground: 8, dummy: 9, options: 10 } as const;
export type TabId = keyof typeof TAB;

const DENSE_TABS = 6;
const SPLIT_MIN_PX = 1280;
const LABEL_DELAY_MS = 500;
const HOLD_MS = 380;
const HOLD_DRAG_PX = 12;
const PIN_KEY = `${SAVE_KEY}-pin`;

export interface TabState {
  readonly current: number;
  readonly pinned: number;
  readonly folded: boolean;
}

/** Applies a short click on tab i: opens, switches, focuses, closes, or folds. */
export function tabClick(s: TabState, i: number, pinOpen = s.pinned >= 0): TabState {
  if (s.folded) return { current: i, pinned: s.pinned, folded: false };
  if (i === s.current && pinOpen && s.pinned !== i) return { current: s.pinned, pinned: s.pinned, folded: false };
  if (i === s.current) return { current: s.current, pinned: s.pinned, folded: true };
  return { current: i, pinned: s.pinned, folded: false };
}

/** Toggles the pin of tab i, pinning it beside the active tab. */
export function tabPin(s: TabState, i: number): TabState {
  if (s.pinned === i) return { current: s.current, pinned: -1, folded: s.folded };
  if (s.folded) return { current: i, pinned: i, folded: false };
  if (i === s.current && s.pinned >= 0) return { current: s.pinned, pinned: i, folded: false };
  return { current: s.current, pinned: i, folded: false };
}

function readPin(): number {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PIN_KEY) : null;
    if (raw === null) return -1;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : -1;
  } catch {
    return -1;
  }
}

function writePin(index: number): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (index < 0) localStorage.removeItem(PIN_KEY);
    else localStorage.setItem(PIN_KEY, String(index));
  } catch {
    return;
  }
}

/** A tab's content; update runs while open, watch always, and shown on tab changes. */
export interface Page extends View {
  watch?(s: State): void;
  shown?(open: boolean): void;
  /** Whether the page fills the stage while it is the current tab. */
  readonly stage?: boolean;
}

export interface TabSpec {
  readonly name: string;
  readonly visible: (s: State) => boolean;
  readonly page: Page;
  readonly icon: string;
  /** Shows only the icon. */
  readonly utility?: boolean;
  /** Whether the tab may stay open beside another; true by default. */
  readonly pinnable?: boolean;
  /** Starts a new tab group behind a divider. */
  readonly divide?: boolean;
}

interface Tab extends TabSpec {
  readonly utility: boolean;
  readonly pinnable: boolean;
  readonly button: HTMLButtonElement;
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
    const shown = [...nav.querySelectorAll<HTMLButtonElement>("button[role=tab]:not([hidden]):not([aria-disabled])")];
    const at = shown.indexOf(e.target);
    const next = Number.isFinite(step) ? shown[(at + step + shown.length) % shown.length] : shown[step > 0 ? shown.length - 1 : 0];
    e.preventDefault();
    if (!next || next === e.target) return;
    next.focus();
    next.click();
  });
}

/** Side panel with revealed tabs, optional held pin for split view, and folded strip state. */
export class Tabs {
  readonly panel = h("aside", "panel");
  private readonly strip = h("nav", "tabs");
  private readonly pages = h("div", "pages");
  private readonly rule = h("i", "tab-rule");
  private divideAt = -1;
  private readonly tabs: Tab[] = [];
  private readonly opened: boolean[] = [];
  private readonly revealed: boolean[] = [];
  private nav: TabState = { current: TAB.options, pinned: readPin(), folded: true };
  private isPrimed = false;
  private shownMask = 0;

  constructor(
    private readonly app: HTMLElement,
    readonly state: () => State,
  ) {
    this.strip.setAttribute("role", "tablist");
    arrowKeys(this.strip);
    put(this.panel, this.strip, this.pages);
    window.addEventListener("resize", () => this.sync());
    void document.fonts?.ready.then(() => this.fit());
  }

  get folded(): boolean {
    return this.nav.folded;
  }

  /** Whether the first update has run, after which reveals earn a dot. */
  get primed(): boolean {
    return this.isPrimed;
  }

  /** Adds tab id, which MUST follow the order of TAB. */
  add(id: TabId, spec: TabSpec): void {
    const i = this.tabs.length;
    if (TAB[id] !== i) throw new Error(`Tab ${id} added at position ${i}`);
    const { name, page, icon, utility = false, pinnable = true, divide = false } = spec;
    let suppressClick = false;
    const b = button("", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      this.click(i);
    });
    b.setAttribute("role", "tab");
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-selected", "false");
    liveTip(b, (_, hoverMs) => {
      if (hoverMs !== null && hoverMs < LABEL_DELAY_MS) return "";
      const label = utility || !b.lastElementChild?.getClientRects().length ? name : "";
      if (hoverMs !== null || !pinnable || !this.canSplit()) return label;
      const action = this.nav.pinned === i ? "unpin" : "pin";
      return `${label ? label + "\n" : ""}Press Shift+Enter to ${action} this tab.`;
    });
    const pinMark = `<span class="pin-mark" aria-hidden="true">${ICON.pin}</span>`;
    if (utility) {
      b.innerHTML = `${pinMark}${icon}`;
      b.classList.add("gear");
    } else {
      b.innerHTML = `${pinMark}${icon}<span>${name}</span>`;
      b.classList.add("tab-icon");
    }
    if (pinnable) this.bindHold(b, i, () => {
      suppressClick = true;
      window.addEventListener("pointerup", () => window.setTimeout(() => (suppressClick = false), 0), { once: true });
      window.addEventListener("pointercancel", () => window.setTimeout(() => (suppressClick = false), 0), { once: true });
    });
    b.addEventListener("keydown", (e) => {
      if (pinnable && e.shiftKey && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        this.togglePin(i);
      }
    });
    page.root.setAttribute("role", "tabpanel");
    page.root.setAttribute("aria-label", name);
    if (divide) {
      this.rule.setAttribute("aria-hidden", "true");
      this.rule.hidden = true;
      this.strip.append(this.rule);
      this.divideAt = i;
    }
    this.strip.append(b);
    this.pages.append(page.root);
    this.tabs.push({ ...spec, utility, pinnable, button: b });
    this.opened.push(false);
    this.revealed.push(false);
  }

  /** Places a menu button in the strip before the utility tabs. */
  addTool(b: HTMLButtonElement): void {
    b.classList.add("tool");
    this.strip.insertBefore(b, this.tabs.find((t) => t.utility)?.button ?? null);
  }

  show(i: number): void {
    const tab = this.tabs[i];
    const s = this.state();
    if (!tab?.visible(s)) return;
    this.nav = { current: i, pinned: this.nav.pinned, folded: false };
    setShown(tab.button, true);
    setClass(tab.button, "new", false);
    this.sync(s);
  }

  close(): void {
    this.nav = { ...this.nav, folded: true };
    this.sync();
  }

  /** Opens the n-th visible tab, counting from one. */
  key(n: number): void {
    let k = 0;
    for (let i = 0; i < this.tabs.length; i++) if (!this.tabs[i].button.hidden && ++k === n) return this.show(i);
  }

  /** Marks tab i with a dot unless it is open. */
  flag(i: number): void {
    if (!this.isOpen(i)) setClass(this.tabs[i].button, "new", true);
  }

  update(s: State): void {
    let shown = 0;
    let before = 0;
    let after = 0;
    let mask = 0;
    let changed = false;
    if (this.nav.pinned >= this.tabs.length) {
      this.nav = { ...this.nav, pinned: -1 };
      writePin(-1);
      changed = true;
    }
    for (let i = 0; i < this.tabs.length; i++) {
      const { button: b, page, visible } = this.tabs[i];
      const on = visible(s);
      if (on && !this.revealed[i]) {
        this.revealed[i] = true;
        if (this.isPrimed) setClass(b, "new", true);
      }
      setShown(b, on);
      if (on) {
        shown++;
        if (i < this.divideAt) before++;
        else if (this.divideAt >= 0 && !this.tabs[i].utility) after++;
        mask |= 1 << i;
      }
      if (!on && this.nav.pinned === i) {
        this.nav = { ...this.nav, pinned: -1 };
        writePin(-1);
        changed = true;
      }
      if (!on && this.nav.current === i) {
        const keep = this.nav.pinned >= 0 && this.tabs[this.nav.pinned].visible(s);
        this.nav = keep ? { ...this.nav, current: this.nav.pinned } : { ...this.nav, current: TAB.options, folded: true };
        changed = true;
      }
      page.watch?.(s);
    }
    setClass(this.strip, "dense", shown >= DENSE_TABS);
    setShown(this.rule, before > 0 && after > 0);
    if (mask !== this.shownMask) {
      this.shownMask = mask;
      this.fit();
    }
    if (changed) this.sync(s);
    else if (!this.nav.folded) {
      this.tabs[this.nav.current].page.update(s);
      const pin = this.activePin(s);
      if (pin >= 0 && pin !== this.nav.current) this.tabs[pin].page.update(s);
    }
    this.isPrimed = true;
  }

  private canSplit(): boolean {
    return window.innerWidth >= SPLIT_MIN_PX;
  }

  private activePin(s: State): number {
    const p = this.nav.pinned;
    if (p < 0 || p >= this.tabs.length || !this.canSplit() || !this.tabs[p].pinnable) return -1;
    return this.tabs[p].visible(s) ? p : -1;
  }

  private isOpen(i: number): boolean {
    if (this.nav.folded) return false;
    if (this.nav.current === i) return true;
    return this.activePin(this.state()) === i;
  }

  private click(i: number): void {
    const s = this.state();
    if (!this.tabs[i]?.visible(s)) return;
    this.nav = tabClick(this.nav, i, this.activePin(s) >= 0);
    if (!this.nav.folded) setClass(this.tabs[i].button, "new", false);
    this.sync(s);
  }

  private togglePin(i: number): void {
    const s = this.state();
    if (!this.canSplit() || !this.tabs[i]?.visible(s) || !this.tabs[i].pinnable) return;
    this.nav = tabPin(this.nav, i);
    writePin(this.nav.pinned);
    if (this.nav.pinned === i) setClass(this.tabs[i].button, "new", false);
    this.sync(s);
  }

  private bindHold(b: HTMLButtonElement, i: number, onHold: () => void): void {
    let timer = 0;
    let startX = 0;
    let startY = 0;
    const cancel = (): void => {
      if (!timer) return;
      window.clearTimeout(timer);
      timer = 0;
      b.classList.remove("holding");
    };
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !this.canSplit()) return;
      cancel();
      startX = e.clientX;
      startY = e.clientY;
      b.classList.add("holding");
      timer = window.setTimeout(() => {
        timer = 0;
        b.classList.remove("holding");
        onHold();
        this.togglePin(i);
      }, HOLD_MS);
    });
    b.addEventListener("pointermove", (e) => {
      if (timer && Math.hypot(e.clientX - startX, e.clientY - startY) > HOLD_DRAG_PX) cancel();
    });
    for (const type of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(type, cancel);
  }

  /** Hides the tab names when they do not fit the open strip. */
  private fit(): void {
    if (this.nav.folded) return;
    this.strip.classList.remove("iconic");
    let over = this.strip.scrollWidth > this.strip.clientWidth;
    for (const { button: b, utility } of this.tabs) {
      const name = b.lastElementChild;
      if (!utility && !b.hidden && name && name.scrollWidth > name.clientWidth) over = true;
    }
    setClass(this.strip, "iconic", over);
  }

  private sync(s = this.state()): void {
    const folded = this.nav.folded;
    const pin = this.activePin(s);
    const split = !folded && pin >= 0 && pin !== this.nav.current;
    setClass(this.app, "fold", folded);
    setClass(this.app, "split", split);
    for (let j = 0; j < this.tabs.length; j++) {
      const tab = this.tabs[j];
      const isPin = pin === j;
      const open = !folded && (j === this.nav.current || isPin);
      setShown(tab.page.root, open);
      const front = !folded && j === this.nav.current;
      if (this.opened[j] !== front) {
        this.opened[j] = front;
        tab.page.shown?.(front);
      }
      setClass(tab.page.root, "pinned", split && isPin);
      setClass(tab.button, "pinned", isPin);
      select(tab.button, open);
    }
    setClass(document.body, "staged", !folded && Boolean(this.tabs[this.nav.current]?.page.stage));
    this.fit();
    if (!folded) {
      this.tabs[this.nav.current]?.page.update(s);
      if (split) this.tabs[pin].page.update(s);
    }
  }
}
