import type { State } from "../game/state";
import { button, setOff } from "./dom";
import { PROMPT } from "./toasts";

const ARM_MS = 2500;
const ARM_GAP_MS = 300;

/** What a reset of the run clears. */
export const RUN_RESET = "the ordinal, OP, Factors, Shifts, and Incrementy";

export interface Guarded {
  readonly el: HTMLButtonElement;
  press(): void;
  update(s: State): void;
}

export interface GuardSpec {
  name: string;
  act: () => void;
  enabled?: (s: State) => boolean;
  cls?: string;
  hint?: string;
  /** What the action resets, or empty when it resets nothing now; such an action asks only while reset confirmation is on, and its prompt names this. */
  resets?: string | ((s: State) => string);
}

/** Arms a guarded button on the first press and acts on the second; an action that resets the run says what it resets. */
export class Confirm {
  private armed: HTMLButtonElement | null = null;
  private armedAt = 0;

  constructor(
    private readonly toast: (text: string, key?: string, action?: { label: string; act: () => void }) => void,
    private readonly state: () => State,
    private readonly stopAsking: () => void,
  ) {}

  /** Creates a guarded button; a hidden button toasts its name when armed. */
  button(label: string, spec: GuardSpec): Guarded {
    const fixed = typeof spec.resets === "string" ? spec.resets : "";
    const el = button(label, () => press(), spec.cls, fixed ? `${spec.hint ? `${spec.hint} · ` : ""}Resets ${fixed}` : spec.hint);
    const enabled = spec.enabled ?? (() => true);
    const press = (): void => {
      const s = this.state();
      if (!enabled(s)) return;
      const resets = typeof spec.resets === "function" ? spec.resets(s) : spec.resets;
      if (resets === "" || (resets && !s.settings.confirmResets)) {
        this.disarm();
        return spec.act();
      }
      const now = performance.now();
      if (this.armed === el) {
        if (now - this.armedAt < ARM_GAP_MS) return;
        this.disarm();
        return spec.act();
      }
      this.disarm();
      this.armed = el;
      this.armedAt = now;
      el.classList.add("arm");
      if (resets) this.toast(`${spec.name} resets ${resets} · press again`, PROMPT, { label: "Don't ask again", act: this.stopAsking });
      else if (!el.offsetParent) this.toast(`${spec.name}?`, PROMPT);
    };
    return { el, press, update: (s) => setOff(el, !enabled(s)) };
  }

  /** Expires a stale arm. */
  update(): void {
    if (this.armed && (this.armed.disabled || performance.now() - this.armedAt > ARM_MS)) this.disarm();
  }

  private disarm(): void {
    this.armed?.classList.remove("arm");
    this.armed = null;
  }
}
