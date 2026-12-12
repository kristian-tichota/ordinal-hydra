import katex from "katex";
import { parse } from "../math/cut";
import manuscript from "./story.md?raw";

/** Regrowth law of a scene: the counter, the root heads, or a constant. */
export type StoryLaw = "n" | "root" | number;

/** Heads a reader's cut may take: any head or a marked head. */
export type Aim = "any" | "mark";

/** Battle stop stages in order: beat index, counter value, tower, chain, arrows, layers. */
export const MARKS = ["beat", "counter", "tower", "chain", "arrows", "layers"] as const;

/** Rule highlight extent: head, index, walk to the copied knot, copied branch, or all. */
export type HighlightStage = "head" | "hat" | "knot" | "copy" | "all";

const HIGHLIGHTS: readonly HighlightStage[] = ["head", "hat", "knot", "copy", "all"];

/** Battle stop condition by beat index, counter value, or counter picture stage. */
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
  | { readonly kind: "highlight"; readonly leaf: number | null; readonly stage: HighlightStage }
  | { readonly kind: "cut"; readonly times: number; readonly grown?: boolean }
  | { readonly kind: "grow"; readonly copies: number | null }
  | { readonly kind: "fall" }
  | { readonly kind: "wait"; readonly until: "click" | "cut"; readonly aim: Aim; readonly hold?: number }
  | { readonly kind: "wait"; readonly until: "grow" }
  | { readonly kind: "wait"; readonly until: "battle"; readonly mark: BattleMark | null }
  | { readonly kind: "hold"; readonly seconds: number }
  | { readonly kind: "zoom"; readonly factor: number; readonly seconds: number }
  | { readonly kind: "zoom"; readonly tip: true; readonly seconds: number }
  | { readonly kind: "battle"; readonly seconds: number };

/** A named part of an entry for navigation; play ignores it. */
export interface StoryScene {
  readonly id: string;
  readonly title: string;
  /** First beat of the scene. */
  readonly from: number;
  readonly settled: boolean;
  /** Line of the scene heading in the parsed text, from 0. */
  readonly line: number;
}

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
  /** Beat ranges, from inclusive to exclusive, of the tutorial segments. */
  readonly lessons: readonly (readonly [number, number])[];
  readonly scenes: readonly StoryScene[];
  /** First and last line of each beat, from 0; empty for derived entries. */
  readonly spans: readonly (readonly [number, number])[];
  /** Lines of the entry in the parsed text, from its heading to the next, exclusive. */
  readonly lines: readonly [number, number];
}

export const STORY_LOOK = {
  /** Seconds between an unlock in play and its interlude. */
  delay: 1.2,
  /** Seconds of the first automatic cut, the factor per later cut, and the floor. */
  cutFirst: 1.6,
  cutRatio: 0.9,
  cutMin: 0.14,
  /** Speed of the hydra's growth and of a battle against the game's. */
  pace: 0.5,
  /** During `[cut n grown]`: growth speed of new heads and shrink speed of cut heads, each times seconds per cut, and the rate per second at which both ease. */
  grownPace: 0.13,
  dropPace: 0.08,
  paceEase: 6,
  /** Reveal rate in characters per second, fade seconds, and stops after sentences and clauses. */
  typeRate: 60,
  typeFade: 0.2,
  sentenceStop: 0.4,
  clauseStop: 0.15,
  /** Least seconds of a displayed formula's reveal. */
  mathMin: 0.6,
  zoomSeconds: 3,
  /** Depth levels counted as a hydra's tip, and the frame share a tip zoom gives them. */
  tipDepth: 3,
  tipShare: 0.5,
  /** Counter cap for regrowth on the interlude stage, so copies past it are not drawn. */
  cutCap: 64,
  /** Index cut timing: seconds between the first copies, later gap factor, and floor. */
  copyS: 1.1,
  copyRatio: 0.82,
  copyMin: 0.3,
  /** Seconds of a walk down to the copied knot, its rest, its fade, and the gap before it repeats. */
  walkS: 1.3,
  walkRest: 1.8,
  walkFade: 0.6,
  walkGap: 0.35,
  /** Battle seconds, at the battle's pace, within which its beats end. */
  battleSeconds: 68,
  /** Window height shares where the hydra's frame starts and ends, and the least it keeps below a reserved top. */
  top: 0.08,
  floor: 0.595,
  minFrame: 0.24,
  /** Window height share below which a zoomed hydra is clipped, above the text. */
  clipFloor: 0.66,
  /** Pixels between a counter picture and the hydra's frame below it. */
  reserveGap: 32,
  /** Pointer reach around a head, in head radii and at least in pixels. */
  reach: 1.6,
  reachPx: 14,
} as const;

/** Endless nest left by a lone one-head index cut past the drawn copies. */
export const NEST_LOOK = {
  /** Largest size of a copy against the one it grows on. */
  maxRatio: 0.9,
  /** Wait before the second copy, share each later wait keeps, and growth seconds. */
  growS: 0.45,
  growQuicken: 0.86,
  growInS: 0.65,
  /** Pixels from which a copy still growing holds back the next paragraph. */
  settlePx: 8,
  /** Seconds for the cut head to retract and for the nest to fold back. */
  cutS: 0.25,
  leaveS: 0.9,
  /** Seconds after the cut over which idle motion fades in. */
  liveS: 1.4,
  /** Box share kept free around the nest, and seconds the camera takes to fit it. */
  fitPad: 0.06,
  fitS: 2.5,
  /** Breathing of the copy ratio: size and turn amplitudes, and cycles per second. */
  breatheR: 0.012,
  breatheA: 0.035,
  breatheF: 0.09,
  /** Side branch sway in radians and cycles per second. */
  twigA: 0.06,
  twigF: 0.21,
  /** Head turns in radians and cycles per second, and seconds of a blink. */
  lookA: 0.12,
  lookF: 0.11,
  blinkS: 0.13,
  /** Fade of the farthest copies, and the levels over which it sets in. */
  far: 0.72,
  farLevels: 14,
} as const;

/** Solo battle pacing: whole runs sweep, then single root copies fall, faster and faster. */
export const SOLO_LOOK = {
  /** Battle seconds of the whole-run stretch, and its rate growth per beat. */
  midS: 8,
  growth: 1.45,
  /** Beats at the base rate before the whole-run stretch. */
  slowRows: 4,
  /** Root-copy stretch: battle seconds, rate growth per beat, and base-rate beats before it. */
  fallS: 5,
  fallGrowth: 1.8,
  slowFall: 2,
  /** Rate of the beats after the whole-run stretch until the root-copy stretch. */
  closeRate: 1,
  /** Window height share the battle may use, and pixels below the counter. */
  cap: 0.62,
  gap: 24,
} as const;

/** Counter pictures: each receding step of a tower, chain, arrows, or layers shrinks and fades. */
export const TOWER_LOOK = {
  /** Scale per step of a tower, a chain, an arrow run, and a layer stack. */
  level: 0.72,
  tower: 0.64,
  arrow: 0.8,
  layer: 0.64,
  /** Opacity per step. */
  fade: 0.86,
  /** Steps drawn of an endless run, and towers of a chain that keep braces. */
  depth: 24,
  braced: 5,
} as const;

const FLAG = /^yes$/i;
const MATH = /\$\$([\s\S]+?)\$\$|\$([^$]+)\$([,.;:!?]*)|(\d+-\p{L}+)/gu;
const glue = (html: string): string => `<span class="tx-g">${html}</span>`;

/** Typesets TeX in a paragraph and keeps formula punctuation and `2-head` words unbroken. */
export function typeset(text: string, line = 0): string {
  return text.replace(MATH, (_, display: string | undefined, inline: string | undefined, tail: string | undefined, word: string | undefined) => {
    if (word !== undefined) return glue(word);
    try {
      const html = katex.renderToString((display ?? inline)!.trim(), { displayMode: display !== undefined, throwOnError: true });
      const math = `<span class="tx-m${display !== undefined ? " tx-d" : ""}">${html}</span>`;
      return tail ? glue(math + tail) : math;
    } catch (e) {
      return fail(line, `bad formula: ${(e as Error).message}`);
    }
  });
}

const TEX: Readonly<Record<string, string>> = { "ω": "\\omega ", "Ω": "\\Omega ", "ψ": "\\psi ", "ε": "\\varepsilon ", "×": "\\times ", "↑": "{\\uparrow}", "≈": "\\approx ", "…": "\\dots ", "∞": "\\infty ", ",": "{,}" };
const TEX_PART = /<(\/?)(sup|sub)>|[ωΩψε×↑≈…∞,]/g;
const texMemo = new Map<string, string>();

/** Typesets ordinal or counter HTML as bold TeX whose nested scripts stop shrinking; other HTML passes through. */
export function texHtml(html: string): string {
  const memo = texMemo.get(html);
  if (memo !== undefined) return memo;
  let out = html;
  if (!/<(?!\/?su[bp]>)|[\\{}^_$&#%~]/.test(html)) {
    const tex = html.replace(TEX_PART, (m, close: string | undefined, tag: string | undefined) => (tag ? (close ? "}" : tag === "sup" ? "^{\\scriptstyle " : "_{\\scriptstyle ") : TEX[m]!));
    try {
      out = katex.renderToString(`\\boldsymbol{${tex}}`, { throwOnError: true });
    } catch {
      out = html;
    }
  }
  if (texMemo.size > 256) texMemo.clear();
  texMemo.set(html, out);
  return out;
}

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
      try {
        parse(a ?? "");
      } catch (e) {
        fail(line, `bad hydra "${a}": ${(e as Error).message}`);
      }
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
    case "highlight": {
      if (a === "off") return { kind: "highlight", leaf: null, stage: "all" };
      const leaf = a === undefined ? 0 : Math.floor(number(a, line, 1));
      const stage = b ?? "all";
      const known = HIGHLIGHTS.find((x) => x === stage);
      if (!known) fail(line, `unknown highlight "${stage}"`);
      return { kind: "highlight", leaf, stage: known };
    }
    case "fall":
      return { kind: "fall" };
    case "cut":
      if (b !== undefined && b !== "grown") fail(line, `unknown cut option "${b}"`);
      return { kind: "cut", times: a === undefined ? 1 : Math.floor(number(a, line, 1)), ...(b === "grown" ? { grown: true } : {}) };
    case "grow":
      return { kind: "grow", copies: a === undefined ? null : Math.floor(number(a, line, 1)) };
    case "wait":
      if (a === "battle") return { kind: "wait", until: a, mark: b === undefined ? null : battleMark(b, args[2], line) };
      if (a === "grow") return { kind: "wait", until: "grow" };
      if (a !== undefined && a !== "cut") fail(line, `unknown wait "${a}"`);
      if (b !== undefined && b !== "mark") fail(line, `unknown cut "${b}"`);
      if (args[2] !== undefined) return { kind: "wait", until: "cut", aim: b === "mark" ? "mark" : "any", hold: Math.floor(number(args[2], line)) };
      return { kind: "wait", until: a ?? "click", aim: b === "mark" ? "mark" : "any" };
    case "hold":
      return { kind: "hold", seconds: number(a, line) };
    case "zoom":
      if (a === "tip") return { kind: "zoom", tip: true, seconds: b === undefined ? STORY_LOOK.zoomSeconds : number(b, line) };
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

/** Reads `key: value` lines from line i on; returns the next line and the values. */
function header(lines: readonly string[], i: number, keys: readonly string[] | null): [number, Record<string, string>] {
  const out: Record<string, string> = {};
  for (; i < lines.length && lines[i]!.trim() !== "" && !lines[i]!.startsWith("## "); i++) {
    const m = /^([a-z]+):\s*(.*)$/.exec(lines[i]!.trim());
    if (!m || (keys && !keys.includes(m[1]!))) {
      if (keys) break;
      fail(i + 1, `expected "key: value", got "${lines[i]}"`);
    }
    out[m[1]!] = m[2]!.trim();
  }
  return [i, out];
}

/** Parses the manuscript: `## Title`, `key: value` lines, then text, `[directives]`, and `### Scene` headings. */
export function parseStory(text: string): StoryEntry[] {
  const out: StoryEntry[] = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length && !lines[i]!.startsWith("## ")) i++;
  while (i < lines.length) {
    const start = i;
    const title = lines[i]!.slice(3).trim();
    const [body, head] = header(lines, i + 1, null);
    i = body;
    const beats: Beat[] = [];
    const spans: (readonly [number, number])[] = [];
    const lessons: [number, number][] = [];
    const scenes: StoryScene[] = [];
    let para: string[] = [];
    let paraAt = 0;
    let lesson = -1;
    const push = (b: Beat, from: number, to = from): void => {
      beats.push(b);
      spans.push([from, to]);
    };
    const flush = (): void => {
      if (para.length > 0) push({ kind: "say", html: typeset(para.join(" "), i) }, paraAt, paraAt + para.length - 1);
      para = [];
    };
    const breakAt = (at: number): void => {
      if (beats.length > 0 && beats[beats.length - 1]!.kind !== "break") push({ kind: "break" }, at);
    };
    for (; i < lines.length && !lines[i]!.startsWith("## "); i++) {
      const line = lines[i]!.trim();
      if (line === "") {
        flush();
        breakAt(i);
      } else if (lines[i]!.startsWith("### ")) {
        if (para.length > 0 || (beats.length > 0 && beats[beats.length - 1]!.kind !== "break")) fail(i + 1, "a scene heading needs a blank line above it");
        const name = lines[i]!.slice(4).trim();
        const [next, flags] = header(lines, i + 1, ["settled"]);
        let id = slug(name) || "scene";
        for (let k = 2; scenes.some((c) => c.id === id); k++) id = `${slug(name) || "scene"}-${k}`;
        scenes.push({ id, title: name, from: beats.length, settled: FLAG.test(flags["settled"] ?? ""), line: i });
        i = next - 1;
      } else if (line.startsWith("[") && line.endsWith("]")) {
        flush();
        const body = line.slice(1, -1).trim();
        if (body === "tutorial") lesson = lesson < 0 ? beats.length : lesson;
        else if (body === "tutorial off") {
          if (lesson >= 0) lessons.push([lesson, beats.length]);
          lesson = -1;
        } else push(directive(body, i + 1), i);
      } else {
        if (para.length === 0) paraAt = i;
        para.push(line);
      }
    }
    flush();
    if (beats[beats.length - 1]?.kind === "break") {
      beats.pop();
      spans.pop();
    }
    if (lesson >= 0) lessons.push([lesson, beats.length]);
    const when = head["when"];
    if (!when) fail(i, `entry "${title}" has no "when:" line`);
    out.push({
      id: head["id"] || slug(title),
      title,
      when,
      quiet: FLAG.test(head["quiet"] ?? ""),
      draft: FLAG.test(head["draft"] ?? ""),
      beats,
      lessons: lessons.map(([a, b]) => [a, Math.min(b, beats.length)] as const).filter(([a, b]) => b > a),
      scenes: scenes.map((c) => ({ ...c, from: Math.min(c.from, beats.length) })),
      spans,
      lines: [start, i],
    });
  }
  return out;
}

const local = Object.values(import.meta.glob<string>("./story.local.md", { query: "?raw", import: "default", eager: true }));

let parsed: readonly StoryEntry[] | null = null;

/** Returns the manuscript's entries, parsed on first use. */
export function story(): readonly StoryEntry[] {
  return (parsed ??= parseStory([manuscript, ...local].join("\n")));
}
