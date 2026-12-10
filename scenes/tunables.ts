import type { Module } from "./bridge";

export interface Knob {
  readonly object: string;
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface KnobGroup {
  readonly title: string;
  /** Modules that use the group; empty for parameters of every scene. */
  readonly modules: readonly Module[];
  readonly knobs: readonly Knob[];
}

const k = (object: string, key: string, label: string, unit: string, min: number, max: number, step: number): Knob => ({ object, key, label, unit, min, max, step });

export const MODULE_NAMES: Readonly<Record<Module, string>> = { battle: "battle", fall: "fall", nest: "endless nest", zoom: "zoom" };

export const GROUPS: readonly KnobGroup[] = [
  {
    title: "Battle pacing",
    modules: ["battle"],
    knobs: [
      k("STORY_LOOK", "battleSeconds", "Battle length (default)", "s", 10, 200, 1),
      k("SOLO_LOOK", "slowRows", "Beats before the sweep stretch", "beats", 0, 20, 1),
      k("SOLO_LOOK", "midS", "Sweep stretch length", "s", 1, 30, 0.5),
      k("SOLO_LOOK", "growth", "Sweep speed-up per beat", "×", 1, 3, 0.05),
      k("SOLO_LOOK", "closeRate", "Rate between the stretches", "×", 0.25, 4, 0.05),
      k("SOLO_LOOK", "slowFall", "Beats before the root-copy stretch", "beats", 0, 10, 1),
      k("SOLO_LOOK", "fallS", "Root-copy stretch length", "s", 1, 30, 0.5),
      k("SOLO_LOOK", "fallGrowth", "Root-copy speed-up per beat", "×", 1, 3, 0.05),
      k("SOLO_LOOK", "cap", "Battle height share", "", 0.3, 0.9, 0.01),
      k("SOLO_LOOK", "gap", "Gap under the counter", "px", 0, 80, 1),
    ],
  },
  {
    title: "Counter picture",
    modules: ["battle", "fall"],
    knobs: [
      k("TOWER_LOOK", "level", "Exponent size per level", "×", 0.4, 1, 0.01),
      k("TOWER_LOOK", "tower", "Tower size per step", "×", 0.3, 1, 0.01),
      k("TOWER_LOOK", "arrow", "Arrow size per step", "×", 0.3, 1, 0.01),
      k("TOWER_LOOK", "layer", "Layer size per step", "×", 0.3, 1, 0.01),
      k("TOWER_LOOK", "fade", "Opacity per step", "×", 0.5, 1, 0.01),
      k("TOWER_LOOK", "depth", "Steps drawn of an endless run", "steps", 4, 60, 1),
      k("TOWER_LOOK", "braced", "Towers with braces", "towers", 0, 20, 1),
    ],
  },
  {
    title: "Endless nest",
    modules: ["nest"],
    knobs: [
      k("NEST_LOOK", "maxRatio", "Largest copy size ratio", "×", 0.5, 0.98, 0.01),
      k("NEST_LOOK", "growS", "Wait before the second copy", "s", 0.1, 3, 0.05),
      k("NEST_LOOK", "growQuicken", "Each later wait", "×", 0.5, 0.98, 0.01),
      k("NEST_LOOK", "growInS", "Copy growth time", "s", 0.1, 3, 0.05),
      k("NEST_LOOK", "cutS", "Cut head retract time", "s", 0.05, 2, 0.05),
      k("NEST_LOOK", "leaveS", "Fold-back time", "s", 0.2, 4, 0.05),
      k("NEST_LOOK", "liveS", "Idle motion fade-in", "s", 0.1, 5, 0.1),
      k("NEST_LOOK", "fitS", "Camera fit time", "s", 0.2, 8, 0.1),
      k("NEST_LOOK", "fitPad", "Margin around the nest", "", 0, 0.3, 0.01),
      k("NEST_LOOK", "breatheR", "Breathing size", "", 0, 0.05, 0.001),
      k("NEST_LOOK", "breatheA", "Breathing turn", "rad", 0, 0.2, 0.005),
      k("NEST_LOOK", "breatheF", "Breathing rate", "Hz", 0, 0.5, 0.01),
      k("NEST_LOOK", "twigA", "Branch sway", "rad", 0, 0.3, 0.005),
      k("NEST_LOOK", "twigF", "Branch sway rate", "Hz", 0, 1, 0.01),
      k("NEST_LOOK", "lookA", "Head turn", "rad", 0, 0.5, 0.01),
      k("NEST_LOOK", "lookF", "Head turn rate", "Hz", 0, 1, 0.01),
      k("NEST_LOOK", "blinkS", "Blink length", "s", 0, 0.5, 0.01),
      k("NEST_LOOK", "far", "Fade of the farthest copies", "", 0, 1, 0.01),
      k("NEST_LOOK", "farLevels", "Levels until the far fade", "levels", 1, 60, 1),
    ],
  },
  {
    title: "Zoom",
    modules: ["zoom"],
    knobs: [
      k("STORY_LOOK", "zoomSeconds", "Zoom time (default)", "s", 0.2, 20, 0.1),
      k("STORY_LOOK", "tipDepth", "Levels counted as the tip", "levels", 1, 8, 1),
      k("STORY_LOOK", "tipShare", "Frame share of the tip", "", 0.1, 1, 0.01),
    ],
  },
  {
    title: "Every scene",
    modules: [],
    knobs: [
      k("STORY_LOOK", "pace", "Growth and battle speed", "×", 0.1, 2, 0.05),
      k("STORY_LOOK", "typeRate", "Typing speed", "chars/s", 10, 200, 1),
      k("STORY_LOOK", "typeFade", "Letter fade-in", "s", 0, 1, 0.01),
      k("STORY_LOOK", "sentenceStop", "Stop after a sentence", "s", 0, 2, 0.05),
      k("STORY_LOOK", "clauseStop", "Stop after a clause", "s", 0, 1, 0.01),
      k("STORY_LOOK", "mathMin", "Shortest formula reveal", "s", 0, 3, 0.05),
      k("STORY_LOOK", "cutFirst", "First automatic cut", "s", 0.1, 5, 0.05),
      k("STORY_LOOK", "cutRatio", "Each later automatic cut", "×", 0.5, 1, 0.01),
      k("STORY_LOOK", "cutMin", "Fastest automatic cut", "s", 0.02, 1, 0.01),
      k("STORY_LOOK", "top", "Hydra frame top", "", 0, 0.5, 0.005),
      k("STORY_LOOK", "floor", "Hydra frame bottom", "", 0.3, 0.9, 0.005),
    ],
  },
];

/** Reads the numeric tunables of every `export const NAME = { … } as const;` block of a source. */
export function readTunables(source: string): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const m of source.matchAll(/^export const (\w+) = \{\n([\s\S]*?)^\} as const;/gm)) {
    const values: Record<string, number> = {};
    for (const l of m[2]!.matchAll(/^ {2}(\w+): (-?[\d.]+(?:e[+-]?\d+)?),$/gim)) values[l[1]!] = Number(l[2]);
    out[m[1]!] = values;
  }
  return out;
}
