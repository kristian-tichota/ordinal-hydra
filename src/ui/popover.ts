import type { State } from "../game/state";
import { h, setClass, setText } from "./dom";
import type { View } from "./kit";

const GAP_PX = 6;
const EDGE_PX = 8;

interface Tip {
  render: (s: State) => string;
  unlocked: ((s: State) => boolean) | undefined;
}

const tips = new WeakMap<HTMLElement, Tip>();

export const hasLiveTip = (el: HTMLElement): boolean => tips.has(el);

export function liveTip(el: HTMLElement, render: Tip["render"], unlocked?: Tip["unlocked"]): void {
  el.title = "";
  tips.set(el, { render, unlocked });
}

export function buildTips(): (s: State, live: State) => void {
  const tip = document.body.appendChild(h("div", "card live-tip"));
  tip.id = "live-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  let active: HTMLElement | null = null;
  const clear = (): void => {
    if (tip.hidden) return;
    tip.hidden = true;
    active?.removeAttribute("aria-describedby");
    setText(tip, "");
  };
  const hide = (): void => {
    clear();
    active = null;
  };
  const pick = (e: Event): void => {
    let node = e.target instanceof Element ? e.target : null;
    while (node && !(node instanceof HTMLElement && (tips.has(node) || node.title))) node = node.parentElement;
    if (node === active) return;
    hide();
    if (node instanceof HTMLElement && tips.has(node)) active = node;
  };
  document.addEventListener("pointerover", pick, true);
  document.addEventListener("focusin", pick);
  document.addEventListener("focusout", hide);
  document.addEventListener("pointerout", (e) => {
    if (!e.relatedTarget && e.pointerType !== "touch") hide();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });
  window.addEventListener("blur", hide);
  window.addEventListener("scroll", (e) => {
    if (!active) return;
    if (!active.matches(":focus-visible")) return hide();
    const box = active.getBoundingClientRect();
    const frame = e.target instanceof Element ? e.target.getBoundingClientRect() : null;
    if (box.bottom <= (frame?.top ?? 0) || box.top >= (frame?.bottom ?? window.innerHeight)) hide();
  }, true);

  return (s, live) => {
    if (!active) return;
    if (active.closest("[hidden], [inert]")) return hide();
    const { unlocked, render } = tips.get(active)!;
    if (active.closest('[aria-disabled="true"], .locked, .vacant') || (unlocked && !unlocked(live))) return clear();
    const box = active.getBoundingClientRect();
    if (!box.width || !box.height) return hide();
    const text = render(s);
    if (!text) return clear();
    const reset = active.closest<HTMLElement>(".loop-reset")?.dataset["reset"];
    setText(tip, reset ? `${text}\n${reset}` : text);
    if (tip.hidden) {
      tip.hidden = false;
      active.setAttribute("aria-describedby", tip.id);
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
