const written = new WeakMap<Element, string>();
const keys = new WeakMap<Element, number>();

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

function rekey(node: Element, key: number): boolean {
  if (Object.is(keys.get(node), key)) return false;
  keys.set(node, key);
  return true;
}

/** Sets text rendered from a number, rendering only when the number changes. */
export function setTextOf(node: Element, key: number, render: (key: number) => string): void {
  if (rekey(node, key)) setText(node, render(key));
}

/** Sets html rendered from a number, rendering only when the number changes. */
export function setHtmlOf(node: Element, key: number, render: (key: number) => string): void {
  if (rekey(node, key)) setHtml(node, render(key));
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
