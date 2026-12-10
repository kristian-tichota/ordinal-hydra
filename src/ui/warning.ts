import type { State } from "../game/state";
import { button, h, put, setHtml, setOff, setShown, setText } from "./dom";

const REFRESH_MS = 1000;

export interface WarnSpec {
  title: string;
  /** Lists what the action costs now; refreshed once a second while open. */
  body: (s: State) => string;
  confirm: string;
  act: () => void;
  /** Whether the action still applies; the overlay closes once it does not. */
  valid: (s: State) => boolean;
  /** Text the player must type before the confirm button acts. */
  phrase?: string;
}

export interface Warning {
  readonly root: HTMLElement;
  show(spec: WarnSpec): void;
  update(s: State): void;
}

/** Builds a blocking overlay that states an action's losses before it acts. */
export function warningOverlay(state: () => State): Warning {
  const root = h("div", "warn-backdrop");
  root.hidden = true;
  const dialog = h("div", "warn-dialog");
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-modal", "true");
  const title = h("h2", "warn-title");
  const body = h("div", "warn-body");
  const typed = h("input", "warn-phrase");
  typed.type = "text";
  typed.autocomplete = "off";
  typed.spellcheck = false;
  const prompt = h("span");
  const ask = put(h("label", "warn-ask"), prompt, typed);
  const cancel = button("Cancel", () => close());
  const go = button("", () => confirm(), "danger");
  put(root, put(dialog, title, body, ask, put(h("div", "warn-actions"), cancel, go)));
  title.id = "warn-title";
  dialog.setAttribute("aria-labelledby", title.id);

  let spec: WarnSpec | null = null;
  let shownAt = 0;

  const matches = (): boolean => !spec?.phrase || typed.value.trim().toLowerCase() === spec.phrase.toLowerCase();
  const close = (): void => {
    spec = null;
    typed.value = "";
    typed.blur();
    root.hidden = true;
  };
  const confirm = (): void => {
    if (!matches()) return;
    const act = spec?.act;
    close();
    act?.();
  };

  typed.addEventListener("input", () => setOff(go, !matches()));
  root.addEventListener("pointerdown", (e) => {
    if (e.target === root) close();
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (!spec || e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopPropagation();
      if (e.key === "Enter" && e.target === typed) return confirm();
      if (e.key !== "Escape") return;
      e.preventDefault();
      close();
    },
    { capture: true },
  );

  return {
    root,
    show: (next) => {
      spec = next;
      shownAt = performance.now();
      setText(title, next.title);
      setText(go, next.confirm);
      setHtml(body, next.body(state()));
      setShown(ask, !!next.phrase);
      typed.value = "";
      setText(prompt, `Type “${next.phrase ?? ""}” to confirm`);
      setOff(go, !matches());
      root.hidden = false;
      (next.phrase ? typed : cancel).focus();
    },
    update: (s) => {
      if (!spec) return;
      if (!spec.valid(s)) return close();
      const now = performance.now();
      if (now - shownAt < REFRESH_MS) return;
      shownAt = now;
      setHtml(body, spec.body(s));
    },
  };
}
