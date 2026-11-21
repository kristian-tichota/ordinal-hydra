import type { State } from "../game/state";
import { button, setOff } from "./dom";

const ARM_MS = 2500;
const ARM_GAP_MS = 300;

export interface Guarded {
  readonly el: HTMLButtonElement;
  press(): void;
}

interface Guard {
  readonly el: HTMLButtonElement;
  readonly enabled: (s: State) => boolean;
}

/** Arms a guarded button on the first press and acts on the second. */
export class Confirm {
  private armed: HTMLButtonElement | null = null;
  private armedAt = 0;
  private readonly guards: Guard[] = [];

  constructor(private readonly toast: (text: string) => void) {}

  /** Creates a guarded button; a hidden button toasts its name when armed. */
  button(label: string, cls: string, name: string, act: () => void, enabled?: (s: State) => boolean, hint = ""): Guarded {
    const press = (): void => {
      if (el.disabled) return;
      const now = performance.now();
      if (this.armed === el) {
        if (now - this.armedAt < ARM_GAP_MS) return;
        this.disarm();
        return act();
      }
      this.disarm();
      this.armed = el;
      this.armedAt = now;
      el.classList.add("arm");
      if (!el.offsetParent) this.toast(`${name}?`);
    };
    const el = button(label, press, cls, hint);
    if (enabled) this.guards.push({ el, enabled });
    return { el, press };
  }

  /** Expires a stale arm, then enables guarded buttons from the state. */
  update(s: State): void {
    if (this.armed && (this.armed.disabled || performance.now() - this.armedAt > ARM_MS)) this.disarm();
    for (const g of this.guards) setOff(g.el, !g.enabled(s));
  }

  private disarm(): void {
    this.armed?.classList.remove("arm");
    this.armed = null;
  }
}
