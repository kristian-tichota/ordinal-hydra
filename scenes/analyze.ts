import { type StoryEntry, parseStory } from "../src/config/story";
import { storyModules, storySteps } from "../src/game/story";
import { HEADER } from "./text";
import { type Analysis, type EntryInfo, FILE_NAMES, type FileName, type Files, type Item, type Lines, type Module, type SceneInfo, type StepInfo } from "./bridge";

const DIRECTIVE = /^\[.*\]$/;

/** Parses every story file; entries keep the file they come from. */
export function parseFiles(files: Files): { entries: Map<string, { entry: StoryEntry; file: FileName; text: string[] }>; errors: string[] } {
  const entries = new Map<string, { entry: StoryEntry; file: FileName; text: string[] }>();
  const errors: string[] = [];
  for (const file of FILE_NAMES) {
    const text = files[file];
    if (text === null) continue;
    try {
      for (const entry of parseStory(text)) {
        if (entries.has(entry.id)) errors.push(`${file}: entry id "${entry.id}" appears twice`);
        else entries.set(entry.id, { entry, file, text: text.split(/\r?\n/) });
      }
    } catch (e) {
      errors.push(`${file}: ${(e as Error).message}`);
    }
  }
  return { entries, errors };
}

/** Returns the line after a heading and its `key: value` lines; a scene has only `settled:`. */
function afterHeader(text: readonly string[], line: number, scene = false): number {
  let i = line + 1;
  while (i < text.length && (scene ? /^settled:\s*\S/ : HEADER).test(text[i]!.trim())) i++;
  return i;
}

function items(text: readonly string[], [a, b]: Lines, beatAt: ReadonlyMap<number, number>, modules: readonly (Module | null)[]): Item[] {
  const out: Item[] = [];
  let para = -1;
  const close = (end: number): void => {
    if (para >= 0) out.push({ kind: "text", lines: [para, end], source: text.slice(para, end).join("\n"), module: null });
    para = -1;
  };
  for (let i = a; i < b; i++) {
    const line = text[i]!.trim();
    if (line === "" || line.startsWith("#") || (/^settled:\s*\S/.test(line) && text[i - 1]?.startsWith("### "))) close(i);
    else if (DIRECTIVE.test(line)) {
      close(i);
      const beat = beatAt.get(i);
      out.push({ kind: "directive", lines: [i, i + 1], source: line, module: beat === undefined ? null : (modules[beat] ?? null) });
    } else if (para < 0) para = i;
  }
  close(b);
  return out;
}

/** Splits an entry into scenes and steps with their source lines and bespoke modules. */
export function analyzeEntry(e: StoryEntry, file: FileName, text: readonly string[], errors: string[]): EntryInfo {
  const steps = storySteps(e);
  const modules = storyModules(e);
  const beatAt = new Map<number, number>();
  e.spans.forEach(([from], i) => beatAt.set(from, i));
  const [entryFrom, entryTo] = e.lines;
  let bodyFrom = afterHeader(text, entryFrom);
  while (bodyFrom < entryTo && text[bodyFrom]!.trim() === "") bodyFrom++;
  const heads = e.scenes.map((c) => ({ ...c, body: afterHeader(text, c.line, true) }));
  const starts = steps.map((s, k) => (k === 0 ? bodyFrom : e.spans[s - 1]![1] + 1));
  const stepLines: [number, number][] = starts.map((a, k) => [a, starts[k + 1] ?? entryTo]);
  stepLines.forEach((range, k) => {
    for (const c of heads) {
      if (c.line < range[0] || c.line >= range[1]) continue;
      if (steps[k]! >= c.from) range[0] = Math.max(range[0], c.body);
    }
  });
  const stepInfo = (k: number): StepInfo => {
    const to = steps[k + 1] ?? e.beats.length;
    const mods = new Set<Module>();
    for (let b = steps[k]!; b < to; b++) if (modules[b]) mods.add(modules[b]!);
    return { index: k, lines: stepLines[k]!, items: items(text, stepLines[k]!, beatAt, modules), modules: [...mods] };
  };
  const scenes: SceneInfo[] = [];
  const firstFrom = heads[0]?.from ?? e.beats.length;
  if (heads.length === 0 || firstFrom > 0) heads.unshift({ id: heads.length === 0 ? "entry" : "opening", title: heads.length === 0 ? e.title : "Opening", from: 0, settled: false, line: -1, body: bodyFrom });
  heads.forEach((c, j) => {
    const next = heads[j + 1];
    const ks = steps.flatMap((s, k) => (s >= c.from && (!next || s < next.from) ? [k] : []));
    if (ks.length === 0 || steps[ks[0]!] !== c.from) errors.push(`${file}: scene "${c.title}" of "${e.title}" does not start at a reader pause`);
    const list = ks.map(stepInfo);
    const from = c.line >= 0 ? c.line : bodyFrom;
    scenes.push({ id: c.id, title: c.title, settled: c.settled, implicit: c.line < 0, lines: [from, next ? next.line : entryTo], steps: list, modules: [...new Set(list.flatMap((s) => s.modules))] });
  });
  return { id: e.id, title: e.title, file, draft: e.draft, when: e.when, lines: [entryFrom, entryTo], scenes, steps: steps.length };
}

export function analyze(files: Files): { analysis: Analysis; entries: Map<string, StoryEntry> } {
  const { entries, errors } = parseFiles(files);
  const out: EntryInfo[] = [];
  const byId = new Map<string, StoryEntry>();
  for (const [id, { entry, file, text }] of entries) {
    out.push(analyzeEntry(entry, file, text, errors));
    byId.set(id, entry);
  }
  return { analysis: { entries: out, errors }, entries: byId };
}
