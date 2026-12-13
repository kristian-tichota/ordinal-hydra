import type { State } from "../game/state";
import { formatEpoch } from "../math/magnitude";
import { h, setClass, setHtml } from "./dom";
import { prose } from "./format";
import type { View } from "./kit";

const GAP_PX = 6;
const EDGE_PX = 8;
const HOVER_DELAY_MS = 1000;

interface Tip {
  render: (s: State, keyboard: boolean) => string;
  unlocked: ((s: State) => boolean) | undefined;
}

const tips = new WeakMap<HTMLElement, Tip>();
const CONTROL = 'button, input, [role="button"], .chip, .tag, .bar, .leg-item';

export function tipReadyAt(pointer: PointerEvent | null): number {
  return pointer && pointer.pointerType !== "touch" ? performance.now() + HOVER_DELAY_MS : 0;
}

export function liveTip(el: HTMLElement, render: Tip["render"], unlocked?: Tip["unlocked"]): void {
  el.dataset["tip"] = "";
  tips.set(el, { render, unlocked });
}

function textBox(el: Element, x: number, y: number): DOMRect | null {
  for (const child of el.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(child);
    for (const box of range.getClientRects()) {
      if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) return box;
    }
  }
  return null;
}

export function buildTips(): (s: State, live: State) => void {
  const tip = document.body.appendChild(h("div", "card live-tip"));
  tip.id = "live-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  let source: HTMLElement | null = null;
  let active: Element | null = null;
  let pointer: PointerEvent | null = null;
  let showAt = 0;
  let last = "";
  let epoch = -1;
  const clear = (): void => {
    if (!active) return;
    if (!tip.hidden) {
      tip.hidden = true;
      active.removeAttribute("aria-describedby");
      setHtml(tip, "");
    }
    active = null;
    last = "";
  };
  const hide = (): void => {
    clear();
    source = null;
  };
  const pick = (e: PointerEvent | FocusEvent): void => {
    if (!(e.target instanceof Element)) return hide();
    if (e instanceof FocusEvent && !e.target.matches(":focus-visible")) return;
    const next = e.target.closest<HTMLElement>("[data-tip], .loop-reset");
    const nextPointer = e instanceof PointerEvent ? e : null;
    if (next !== source || pointer?.pointerType !== nextPointer?.pointerType) clear();
    pointer = nextPointer;
    source = next;
  };
  document.addEventListener("pointerover", pick, true);
  document.addEventListener("pointermove", (e) => {
    if (!pointer && source) pick(e);
    else pointer = e;
  }, true);
  document.addEventListener("focusin", pick);
  document.addEventListener("focusout", () => {
    if (!pointer) hide();
  });
  document.addEventListener("pointercancel", hide);
  document.addEventListener("pointerout", (e) => {
    if (!e.relatedTarget) hide();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });
  window.addEventListener("blur", hide);
  window.addEventListener("scroll", (e) => {
    if (!source) return;
    if (pointer) return hide();
    const box = (active ?? source).getBoundingClientRect();
    const frame = e.target instanceof Element ? e.target.getBoundingClientRect() : null;
    if (box.bottom <= (frame?.top ?? 0) || box.top >= (frame?.bottom ?? window.innerHeight)) hide();
  }, true);

  return (s, live) => {
    if (!source) return;
    const hit = pointer ? document.elementFromPoint(pointer.clientX, pointer.clientY) : document.activeElement;
    if (!hit || !source.contains(hit) || hit.closest("[hidden], [inert]")) return hide();
    const control = hit.closest(CONTROL);
    const part = control ?? hit.closest(".name, .grow, .rate");
    const anchor = part && source.contains(part) ? part : source;
    const box = control || !pointer ? anchor.getBoundingClientRect()
      : hit.closest("svg, .katex")?.getBoundingClientRect() ?? textBox(hit, pointer.clientX, pointer.clientY);
    if (!box) return clear();
    if (!box.width || !box.height) return hide();
    const spec = tips.get(source);
    if (hit.closest('[role="tab"][aria-disabled="true"], .locked, .vacant') || (spec?.unlocked && !spec.unlocked(live))) return clear();
    if (active !== anchor) {
      clear();
      active = anchor;
      showAt = tipReadyAt(pointer);
    }
    if (performance.now() < showAt) return;
    const text = spec ? spec.render(s, !pointer) : source.dataset["tip"];
    const reset = source.closest<HTMLElement>(".loop-reset")?.dataset["reset"];
    const message = text && reset ? `${text}\n${reset}` : text || reset;
    if (!message) return clear();
    if (tip.hidden) {
      tip.hidden = false;
      active.setAttribute("aria-describedby", tip.id);
    }
    if (message !== last || epoch !== formatEpoch()) {
      last = message;
      epoch = formatEpoch();
      setHtml(tip, prose(message));
    }
    const left = box.left + (box.width - tip.offsetWidth) / 2;
    const above = box.top - tip.offsetHeight - GAP_PX;
    const top = above >= EDGE_PX ? above : box.bottom + GAP_PX;
    tip.style.left = `${Math.max(EDGE_PX, Math.min(left, window.innerWidth - tip.offsetWidth - EDGE_PX))}px`;
    tip.style.top = `${Math.max(EDGE_PX, Math.min(top, window.innerHeight - tip.offsetHeight - EDGE_PX))}px`;
  };
}

/** A menu over the panel that a trigger opens; outside clicks and Escape close it. */
export class Popover {
  readonly root = h("div", "pop");
  private open = false;

  constructor(
    private readonly trigger: HTMLButtonElement,
    private readonly host: HTMLElement,
    private readonly view: View,
    private readonly state: () => State,
  ) {
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.append(view.root);
    host.append(this.root);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => (this.open ? this.close() : this.show()));
    window.addEventListener("pointerdown", (e) => {
      if (this.open && e.target instanceof Node && !this.root.contains(e.target) && !trigger.contains(e.target)) this.close();
    });
    window.addEventListener(
      "keydown",
      (e) => {
        if (!this.open || e.key !== "Escape") return;
        e.stopPropagation();
        this.close();
        trigger.focus();
      },
      { capture: true },
    );
    window.addEventListener("resize", () => this.close());
  }

  get shown(): boolean {
    return this.open;
  }

  show(): void {
    this.open = true;
    this.view.update(this.state());
    this.root.hidden = false;
    this.place();
    this.trigger.setAttribute("aria-expanded", "true");
    setClass(this.trigger, "new", false);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    this.trigger.setAttribute("aria-expanded", "false");
  }

  update(s: State): void {
    if (this.open && this.trigger.hidden) this.close();
    if (this.open) this.view.update(s);
  }

  private place(): void {
    const box = this.host.getBoundingClientRect();
    const at = this.trigger.getBoundingClientRect();
    const width = Math.min(this.root.offsetWidth, window.innerWidth - 2 * EDGE_PX);
    const left = Math.max(EDGE_PX - box.left, Math.min(at.right - box.left - width, window.innerWidth - box.left - width - EDGE_PX));
    this.root.style.left = `${left}px`;
    this.root.style.top = `${at.bottom - box.top + GAP_PX}px`;
    this.root.style.maxHeight = `${Math.max(0, window.innerHeight - at.bottom - GAP_PX - EDGE_PX)}px`;
  }
}
