import type { Analysis, Item } from "./bridge";
import { button, h, put, toast } from "./dom";

/** Text typed into a text field that the field could not apply yet. */
export interface FieldDraft {
  /** Key `entry/step/item` of the field it was typed in. */
  readonly field: string;
  readonly entry: string;
  readonly scene: string;
  readonly title: string;
  /** The field's text when the draft began; the draft shows only there. */
  readonly original: string;
  typed: string;
  reason: "structure" | "blocked";
}

/** Story-file text of a scene, as opened and as typed. */
export interface SourceDraft {
  readonly entry: string;
  readonly scene: string;
  readonly title: string;
  readonly opened: string;
  text: string;
}

/** Returns a text item as its field shows it. */
export const shown = (item: Item): string =>
  item.source
    .split("\n")
    .map((l) => l.trim())
    .join("\n");

/** Unapplied text of the side panel, kept until applied or discarded. */
export class Drafts {
  /** Field drafts by their own id. */
  readonly fields = new Map<string, FieldDraft>();
  private ids = 0;

  /** Stores a field draft under a fresh or given id; returns the id. */
  keep(d: FieldDraft, id: string | null): string {
    const key = id ?? `d${++this.ids}`;
    this.fields.set(key, d);
    return key;
  }
  /** Story-file drafts by scene key. */
  readonly sources = new Map<string, SourceDraft>();

  pending(): boolean {
    return this.fields.size > 0 || [...this.sources.values()].some((d) => d.text !== d.opened);
  }

  /** Names the scenes where unapplied text waits. */
  where(): string[] {
    const fields = [...this.fields.values()].map((d) => `${d.title} (a text field)`);
    const sources = [...this.sources.values()].filter((d) => d.text !== d.opened).map((d) => `${d.title} (story-file text)`);
    return [...new Set([...fields, ...sources])];
  }

  /** Returns the draft typed over a paragraph, in this field or matched by text. */
  field(key: string, item: Item, entry: string, unique: boolean): [string, FieldDraft] | undefined {
    const all = [...this.fields].filter(([, d]) => d.entry === entry && d.original === shown(item));
    return all.find(([, d]) => d.field === key) ?? (unique && all.length === 1 ? all[0] : undefined);
  }

  /** Returns the drafts of an entry, or of a vanished entry, that lost their place. */
  detached(a: Analysis, entry: string, has: (entry: string, text: string) => boolean): [string, FieldDraft | SourceDraft][] {
    const entries = new Set(a.entries.map((e) => e.id));
    const scenes = new Set(a.entries.flatMap((e) => e.scenes.map((c) => `${e.id}/${c.id}`)));
    const out: [string, FieldDraft | SourceDraft][] = [];
    const ours = (d: { entry: string }): boolean => d.entry === entry || !entries.has(d.entry);
    for (const [k, d] of this.fields) if (ours(d) && !has(d.entry, d.original)) out.push([k, d]);
    for (const [k, d] of this.sources) if (ours(d) && !scenes.has(k) && d.text !== d.opened) out.push([k, d]);
    return out;
  }
}

/** Returns a box showing unapplied text that lost its place, with Copy and Discard. */
export function detachedBox(drafts: Drafts, key: string, d: FieldDraft | SourceDraft, done: () => void): HTMLElement {
  const text = "typed" in d ? d.typed : d.text;
  const copy = button("Copy", () => void navigator.clipboard?.writeText(text).then(() => toast("Copied")));
  const drop = button("Discard", () => {
    if (!confirm("Discard this unapplied text for good?")) return;
    if ("typed" in d) drafts.fields.delete(key);
    else drafts.sources.delete(key);
    done();
  });
  return put(h("div", "orphan"), h("div", "hint", `Unapplied text from “${d.title}” whose place in the story changed`), h("pre", "", text), put(h("div", "row"), h("span", "grow"), drop, copy));
}
