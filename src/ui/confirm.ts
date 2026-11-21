import type { State } from "../game/state";
import { button, setOff } from "./dom";
import { PROMPT } from "./toasts";

const ARM_MS = 2500;
const ARM_GAP_MS = 300;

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
}

/** Arms a guarded button on the first press and acts on the second. */
export class Confirm {
  private armed: HTMLButtonElement | null = null;
  private armedAt = 0;

  constructor(
    private readonly toast: (text: string, key?: string) => void,
    private readonly state: () => State,
  ) {}

  /** Creates a guarded button; a hidden button toasts its name when armed. */
  button(label: string, spec: GuardSpec): Guarded {
    const el = button(label, () => press(), spec.cls, spec.hint);
    const enabled = spec.enabled ?? (() => true);
    const press = (): void => {
      if (!enabled(this.state())) return;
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
      if (!el.offsetParent) this.toast(`${spec.name}?`, PROMPT);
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
