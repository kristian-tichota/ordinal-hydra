import type Decimal from "break_eternity.js";
import type { OmegaNum } from "../math/hyper";
import { formatEpoch } from "../math/magnitude";

export type Key = number | Decimal | OmegaNum;

const written = new WeakMap<Element, string>();
const keys = new WeakMap<Element, number>();
const bigKeys = new WeakMap<Element, { sign: number; layer: number; mag: number }>();
const hugeKeys = new WeakMap<Element, { sign: number; array: number[] }>();
const epochs = new WeakMap<Element, number>();
const bound = new Map<Element, () => string>();
const boundTitles = new Map<HTMLElement, () => string>();

function stale(node: Element): boolean {
  const now = formatEpoch();
  if (epochs.get(node) === now) return false;
  epochs.set(node, now);
  return true;
}

function sameArray(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
}

function rekeyHuge(node: Element, key: OmegaNum): boolean {
  const last = hugeKeys.get(node);
  if (last && last.sign === key.sign && sameArray(last.array, key.array)) return false;
  hugeKeys.set(node, { sign: key.sign, array: key.array.slice() });
  return true;
}

/** Creates an element with an optional class and text. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/** Appends children to a parent and returns the parent. */
export function put<T extends HTMLElement>(parent: T, ...kids: Node[]): T {
  for (const k of kids) parent.append(k);
  return parent;
}

/** Creates a button with an optional class and keyboard hint. */
export function button(label: string, onClick: () => void, cls = "", hint = ""): HTMLButtonElement {
  const b = h("button", cls, label);
  b.type = "button";
  if (hint) b.title = hint;
  b.addEventListener("click", onClick);
  return b;
}

export function setText(node: Element, value: string): void {
  if (written.get(node) === value) return;
  written.set(node, value);
  node.textContent = value;
}

export function setHtml(node: Element, value: string): void {
  if (written.get(node) === value) return;
  written.set(node, value);
  node.innerHTML = value;
}

function rekey(node: Element, key: Key): boolean {
  if (typeof key !== "number" && "array" in key) return rekeyHuge(node, key);
  if (typeof key === "number") {
    if (Object.is(keys.get(node), key)) return false;
    keys.set(node, key);
    return true;
  }
  const last = bigKeys.get(node);
  if (last && last.sign === key.sign && last.layer === key.layer && Object.is(last.mag, key.mag)) return false;
  if (last) {
    last.sign = key.sign;
    last.layer = key.layer;
    last.mag = key.mag;
  } else bigKeys.set(node, { sign: key.sign, layer: key.layer, mag: key.mag });
  return true;
}

/** Sets text rendered from a key, rendering when the key or the notation changes. */
export function setTextOf<K extends Key>(node: Element, key: K, render: (key: K) => string): void {
  const changed = rekey(node, key);
  if (stale(node) || changed) setText(node, render(key));
}

/** Sets html rendered from a key, rendering when the key or the notation changes. */
export function setHtmlOf<K extends Key>(node: Element, key: K, render: (key: K) => string): void {
  const changed = rekey(node, key);
  if (stale(node) || changed) setHtml(node, render(key));
}

/** Sets fixed html that holds formatted numbers and renders it again on a notation change. */
export function bindHtml(node: Element, render: () => string): void {
  bound.set(node, render);
  setHtml(node, render());
}

/** Sets a hover title that holds formatted numbers and renders it again on a notation change. */
export function bindTitle(node: HTMLElement, render: () => string): void {
  boundTitles.set(node, render);
  node.title = render();
}

/** Renders every bound html and hover title again. */
export function refreshBound(): void {
  for (const [node, render] of bound) {
    const html = render();
    written.set(node, html);
    node.innerHTML = html;
  }
  for (const [node, render] of boundTitles) node.title = render();
}

/** Sets an input's value unless the player is editing it. */
export function setValue(input: HTMLInputElement, value: number): void {
  if (document.activeElement === input || input.valueAsNumber === value) return;
  input.value = String(value);
}

export function setShown(node: HTMLElement, on: boolean): void {
  if (node.hidden === on) node.hidden = !on;
}

const heldWidths = new WeakMap<HTMLElement, number>();

/** While on, keeps a node at least as wide as it has been, so changing text never moves its neighbours; off releases it. */
export function holdWidth(node: HTMLElement, on: boolean): void {
  const held = heldWidths.get(node) ?? 0;
  if (!on) {
    if (held === 0) return;
    heldWidths.delete(node);
    node.style.minWidth = "";
    return;
  }
  const w = node.offsetWidth;
  if (w <= held) return;
  heldWidths.set(node, w);
  node.style.minWidth = `${w}px`;
}

export function setTitle(node: HTMLElement, text: string): void {
  if (node.title !== text) node.title = text;
}

export function setDescription(node: HTMLElement, text: string): void {
  if ((node.getAttribute("aria-description") ?? "") === text) return;
  if (text) node.setAttribute("aria-description", text);
  else node.removeAttribute("aria-description");
}

export function setOff(node: HTMLButtonElement, off: boolean): void {
  if (node.disabled !== off) node.disabled = off;
}

const endOneShot = (e: AnimationEvent): void => {
  if (e.currentTarget instanceof Element) e.currentTarget.classList.remove(e.animationName);
};

/** Restarts a one-shot animation class named like its keyframes, dropping it after. */
export function replay(node: HTMLElement, cls: string): void {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
  node.addEventListener("animationend", endOneShot);
}

export function setClass(node: Element, cls: string, on: boolean): void {
  if (node.classList.contains(cls) !== on) node.classList.toggle(cls, on);
}
