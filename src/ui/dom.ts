import type Decimal from "break_eternity.js";

const written = new WeakMap<Element, string>();
const keys = new WeakMap<Element, number>();
const bigKeys = new WeakMap<Element, { sign: number; layer: number; mag: number }>();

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

function rekey(node: Element, key: number | Decimal): boolean {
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

/** Sets text rendered from a key, rendering only when the key changes. */
export function setTextOf<K extends number | Decimal>(node: Element, key: K, render: (key: K) => string): void {
  if (rekey(node, key)) setText(node, render(key));
}

/** Sets html rendered from a key, rendering only when the key changes. */
export function setHtmlOf<K extends number | Decimal>(node: Element, key: K, render: (key: K) => string): void {
  if (rekey(node, key)) setHtml(node, render(key));
}

/** Sets an input's value unless the player is editing it. */
export function setValue(input: HTMLInputElement, value: number): void {
  if (document.activeElement === input || input.valueAsNumber === value) return;
  input.value = String(value);
}

export function setShown(node: HTMLElement, on: boolean): void {
  if (node.hidden === on) node.hidden = !on;
}

export function setOff(node: HTMLButtonElement, off: boolean): void {
  if (node.disabled !== off) node.disabled = off;
}

export function setClass(node: Element, cls: string, on: boolean): void {
  if (node.classList.contains(cls) !== on) node.classList.toggle(cls, on);
}
