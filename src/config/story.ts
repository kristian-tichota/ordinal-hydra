import manuscript from "./story.md?raw";

/** Regrowth law of a scene: the counter, the root heads, or a constant. */
export type StoryLaw = "n" | "root" | number;

/** Battle counter stages in order: a value, then pictures of a tower, a chain of towers, arrows, layers. */
export const MARKS = ["counter", "tower", "chain", "arrows", "layers"] as const;

/** A battle moment: the counter reaching a value, or its picture first showing a stage of at least a size. */
export interface BattleMark {
  readonly stage: (typeof MARKS)[number];
  readonly at: number;
}

export type Beat =
  | { readonly kind: "say"; readonly html: string }
  | { readonly kind: "break" }
  | { readonly kind: "hydra"; readonly spec: string }
  | { readonly kind: "law"; readonly law: StoryLaw }
  | { readonly kind: "counter"; readonly n: number | null }
  | { readonly kind: "ordinal"; readonly on: boolean }
  | { readonly kind: "count"; readonly on: boolean }
  | { readonly kind: "cut"; readonly times: number }
  | { readonly kind: "wait"; readonly until: "click" | "cut" }
  | { readonly kind: "wait"; readonly until: "battle"; readonly mark: BattleMark | null }
  | { readonly kind: "hold"; readonly seconds: number }
  | { readonly kind: "zoom"; readonly factor: number; readonly seconds: number }
  | { readonly kind: "battle"; readonly seconds: number };

export interface StoryEntry {
  readonly id: string;
  readonly title: string;
  /** Gate that unlocks the entry, as named in `src/game/story.ts`. */
  readonly when: string;
  /** Unlocks into the Journal with a notice instead of playing full screen. */
  readonly quiet: boolean;
  /** Hidden from play; the Journal lists it while debug tools are on. */
  readonly draft: boolean;
  readonly beats: readonly Beat[];
}

export const STORY_LOOK = {
  /** Seconds between an unlock in play and its interlude. */
  delay: 1.2,
  /** Seconds of the first automatic cut, the factor per later cut, and the floor. */
  cutFirst: 0.9,
  cutRatio: 0.82,
  cutMin: 0.06,
  zoomSeconds: 3,
  /** Seconds within which the beats of a battle end. */
  battleSeconds: 36,
  /** Window height shares where the hydra's frame starts and ends. */
  top: 0.08,
  floor: 0.6,
  /** Pointer reach around a head, in head radii and at least in pixels. */
  reach: 1.6,
  reachPx: 14,
} as const;

const FLAG = /^yes$/i;

function fail(line: number, text: string): never {
  throw new Error(`Story line ${line}: ${text}`);
}

function number(word: string | undefined, line: number, min = 0): number {
  const v = Number(word);
  if (word === undefined || !Number.isFinite(v) || v < min) fail(line, `expected a number ≥ ${min}, got "${word ?? ""}"`);
  return v;
}

function battleMark(stage: string, at: string | undefined, line: number): BattleMark {
  const m = MARKS.find((k) => k === stage);
  if (!m) fail(line, `unknown battle mark "${stage}"`);
  return { stage: m, at: at === undefined ? 0 : number(at, line) };
}

function directive(body: string, line: number): Beat {
  const [word = "", ...args] = body.trim().split(/\s+/);
  const [a, b] = args;
  switch (word) {
    case "hydra":
      return { kind: "hydra", spec: a ?? "" };
    case "law":
      if (a === "n" || a === "root") return { kind: "law", law: a };
      return { kind: "law", law: Math.floor(number(a, line)) };
    case "counter":
      return { kind: "counter", n: a === "off" ? null : Math.floor(number(a, line)) };
    case "ordinal":
      return { kind: "ordinal", on: a !== "off" };
    case "count":
      return { kind: "count", on: a !== "off" };
    case "cut":
      return { kind: "cut", times: a === undefined ? 1 : Math.floor(number(a, line, 1)) };
    case "wait":
      if (a === "battle") return { kind: "wait", until: a, mark: b === undefined ? null : battleMark(b, args[2], line) };
      if (a !== undefined && a !== "cut") fail(line, `unknown wait "${a}"`);
      return { kind: "wait", until: a ?? "click" };
    case "hold":
      return { kind: "hold", seconds: number(a, line) };
    case "zoom":
      return { kind: "zoom", factor: number(a, line, 1e-6), seconds: b === undefined ? STORY_LOOK.zoomSeconds : number(b, line) };
    case "battle":
      return { kind: "battle", seconds: a === undefined ? STORY_LOOK.battleSeconds : number(a, line, 1) };
    default:
      return fail(line, `unknown directive "[${body}]"`);
  }
}

const slug = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Parses the manuscript: `## Title`, `key: value` lines, then blocks of text and `[directives]`. */
export function parseStory(text: string): StoryEntry[] {
  const out: StoryEntry[] = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length && !lines[i]!.startsWith("## ")) i++;
  while (i < lines.length) {
    const title = lines[i]!.slice(3).trim();
    const head: Record<string, string> = {};
    for (i++; i < lines.length && lines[i]!.trim() !== "" && !lines[i]!.startsWith("## "); i++) {
      const m = /^([a-z]+):\s*(.*)$/.exec(lines[i]!.trim());
      if (!m) fail(i + 1, `expected "key: value", got "${lines[i]}"`);
      head[m[1]!] = m[2]!.trim();
    }
    const beats: Beat[] = [];
    let para: string[] = [];
    const flush = (): void => {
      if (para.length > 0) beats.push({ kind: "say", html: para.join(" ") });
      para = [];
    };
    for (; i < lines.length && !lines[i]!.startsWith("## "); i++) {
      const line = lines[i]!.trim();
      if (line === "") {
        flush();
        if (beats.length > 0 && beats[beats.length - 1]!.kind !== "break") beats.push({ kind: "break" });
      } else if (line.startsWith("[") && line.endsWith("]")) {
        flush();
        beats.push(directive(line.slice(1, -1), i + 1));
      } else para.push(line);
    }
    flush();
    if (beats[beats.length - 1]?.kind === "break") beats.pop();
    const when = head["when"];
    if (!when) fail(i, `entry "${title}" has no "when:" line`);
    out.push({ id: head["id"] || slug(title), title, when, quiet: FLAG.test(head["quiet"] ?? ""), draft: FLAG.test(head["draft"] ?? ""), beats });
  }
  return out;
}

export const STORY: readonly StoryEntry[] = parseStory(manuscript);
