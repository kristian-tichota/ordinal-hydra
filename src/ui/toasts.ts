import { h } from "./dom";

const MAX_TOASTS = 4;
const TOAST_MS = 4000;

export interface Toasts {
  readonly root: HTMLElement;
  show(text: string): void;
}

/** Creates the toast stack, which keeps the newest few messages. */
export function toastStack(): Toasts {
  const root = h("div", "toasts");
  root.setAttribute("role", "status");
  const show = (text: string): void => {
    const t = h("div", "toast", text);
    root.append(t);
    while (root.childElementCount > MAX_TOASTS) root.firstElementChild!.remove();
    setTimeout(() => t.remove(), TOAST_MS);
  };
  return { root, show };
}
