import { button, h } from "./dom";

const MAX_TOASTS = 3;
const TOAST_MS = 4000;
export const PROMPT = "confirm";

export interface Toasts {
  readonly root: HTMLElement;
  /** Shows a message; a message with a key replaces the live message with the same key; an action adds a button that runs it and closes the message. */
  show(text: string, key?: string, action?: { label: string; act: () => void }): void;
}

/** Creates the toast stack, which keeps the newest few messages; onShow sees each new unkeyed or non-prompt toast. */
export function toastStack(onShow: (toast: HTMLElement) => void): Toasts {
  const root = h("div", "toasts");
  root.setAttribute("role", "status");
  const keyed = new Map<string, HTMLElement>();
  const drop = (t: HTMLElement): void => {
    t.remove();
    const key = t.dataset["key"];
    if (key !== undefined && keyed.get(key) === t) keyed.delete(key);
  };
  const show = (text: string, key?: string, action?: { label: string; act: () => void }): void => {
    const t = h("div", "toast", text);
    if (action) {
      const b = t.appendChild(button(action.label, () => {
        action.act();
        drop(t);
      }, "toast-act"));
      b.type = "button";
    }
    if (key !== undefined) {
      const live = keyed.get(key);
      if (live) drop(live);
      t.dataset["key"] = key;
      keyed.set(key, t);
    }
    root.append(t);
    while (root.childElementCount > MAX_TOASTS) drop(root.firstElementChild as HTMLElement);
    if (key !== PROMPT) onShow(t);
    setTimeout(() => drop(t), TOAST_MS);
  };
  return { root, show };
}
