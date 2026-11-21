import type { State } from "../game/state";
import { h } from "./dom";

const VEIL_MS = 1800;

export interface Transition {
  update(s: State): void;
}

/** Plays a short fade when the Incrementyverse opens; quiet on load and import. */
export function portalTransition(): Transition {
  let verse: State["verse"] | null = null;
  let active = false;
  return {
    update: (s) => {
      const v = s.verse;
      const opened = v === verse && v.active && !active;
      verse = v;
      active = v.active;
      if (!opened) return;
      const veil = h("div", "portal");
      veil.addEventListener("animationend", () => veil.remove());
      setTimeout(() => veil.remove(), VEIL_MS);
      document.body.append(veil);
    },
  };
}
