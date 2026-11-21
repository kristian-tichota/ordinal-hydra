const cache = new WeakMap<Element, string>();

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

export function add<T extends HTMLElement>(parent: T, ...kids: (HTMLElement | string)[]): T {
  for (const k of kids) parent.append(k);
  return parent;
}

export function setText(node: Element, value: string): void {
  if (cache.get(node) === value) return;
  cache.set(node, value);
  node.textContent = value;
}

export function setHtml(node: Element, value: string): void {
  if (cache.get(node) === value) return;
  cache.set(node, value);
  node.innerHTML = value;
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

export function button(label: string, onClick: () => void, cls = ""): HTMLButtonElement {
  const b = h("button", cls, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}
