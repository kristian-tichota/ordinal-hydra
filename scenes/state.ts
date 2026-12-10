import { type Analysis, type EntryInfo, FILE_NAMES, type FileName, type Files, type FrameApi, type Lines, type Proposal, type SceneInfo, type StepInfo, type Tunables } from "./bridge";
import { toast } from "./dom";
import { type Note, type Notes, type Seen, server } from "./store";
import { comparable, mergeScenes, slice } from "./text";

/** Rewrites a parser error as "Line 12 of story.md: …". */
export const readable = (error: string): string => error.replace(/^(\S+): Story line (\d+): /, "Line $2 of $1: ");

export interface Place {
  readonly entry: EntryInfo;
  readonly scene: SceneInfo;
  readonly sceneNo: number;
  readonly step: StepInfo;
  readonly stepNo: number;
}

export interface Preview {
  readonly proposal: Proposal;
  readonly files: Files;
  readonly analysis: Analysis;
}

/** Saved and edited story files, their analysis, notes, seen marks, proposals, and tunables. */
export abstract class Workspace {
  base: Record<FileName, string | null> = { "story.md": "", "story.local.md": null };
  work: Record<FileName, string | null> = { "story.md": "", "story.local.md": null };
  analysis: Analysis = { entries: [], errors: [] };
  /** Analysis of the saved files, against which seen marks compare. */
  saved: Analysis = { entries: [], errors: [] };
  /** Files whose working text does not parse; their entries keep the last valid analysis. */
  broken: FileName[] = [];
  api: FrameApi | null = null;
  pos = { entry: "", step: 0 };
  savedTune: Tunables = {};
  workTune: Tunables = {};
  notes: Notes = {};
  seen: Seen = {};
  proposals: Proposal[] = [];
  preview: Preview | null = null;
  /** Files changed on disk while edited here, with the scenes both sides changed. */
  conflict = new Map<FileName, Set<string>>();
  private notesTimer = 0;
  private seenTimer = 0;
  private readonly notesDue = new Set<string>();
  /** Saved text each unparsable file had when the disk changed, to merge once it parses. */
  private readonly later = new Map<FileName, string>();
  /** Whether the stored seen marks were read; without them no mark is shown or written. */
  seenOk = true;
  private retries = 0;
  private readonly seenDue = new Set<string>();
  private undos: ({ file: FileName; text: string; label: string; at: number; moves: [string, string][]; where: string } | { barrier: string })[] = [];
  /** Last working text of each file that parsed. */
  private readonly good: Record<FileName, string | null> = { "story.md": null, "story.local.md": null };

  abstract render(full?: boolean): void;
  abstract renderTop(): void;
  abstract seek(): void;
  abstract reseekSoon(): void;
  abstract go(entry: string, step: number): void;
  abstract reloadFrame(): void;
  abstract previewOf(p: Proposal): Preview | null;
  abstract loadProposals(): Promise<void>;

  /** Returns the files the preview plays, unparsable ones at their last valid text. */
  files(): Files {
    if (this.preview) return this.preview.files;
    const out = { ...this.work };
    for (const f of this.broken) out[f] = this.good[f];
    return out;
  }

  view(): Analysis {
    return this.preview?.analysis ?? this.analysis;
  }

  reanalyze(): void {
    if (!this.api) return;
    const next = this.api.analyze(this.work);
    this.broken = FILE_NAMES.filter((f) => next.errors.some((e) => e.startsWith(`${f}:`)) && !next.entries.some((e) => e.file === f));
    const keep = (f: FileName): readonly EntryInfo[] => (this.broken.includes(f) ? this.analysis : next).entries.filter((e) => e.file === f);
    this.analysis = { entries: FILE_NAMES.flatMap(keep), errors: next.errors };
    for (const f of FILE_NAMES) if (!this.broken.includes(f)) this.good[f] = this.work[f];
    for (const [f, old] of this.later) {
      if (this.broken.includes(f) || !this.parses(f, this.base[f] ?? "")) continue;
      this.later.delete(f);
      const m = this.merge(f, old, this.base[f] ?? "", this.work[f] ?? "");
      const both = m ? m.both : ["the whole file"];
      if (both.length > 0) this.conflict.set(f, new Set([...(this.conflict.get(f) ?? []), ...both]));
      if (!m) continue;
      this.work[f] = m.text;
      this.dropUndo(f);
      if (m.outside.length > 0) toast(`Merged the outside change to ${m.outside.join(", ")} with the unsaved edits here`);
      return this.reanalyze();
    }
    if (this.preview) this.preview = this.previewOf(this.preview.proposal);
  }

  /** Re-reads the analysis of the saved files. */
  protected reanalyzeSaved(): void {
    if (this.api) this.saved = this.api.analyze(this.base);
  }

  entry(id = this.pos.entry): EntryInfo | undefined {
    return this.view().entries.find((e) => e.id === id);
  }

  /** Returns the scene and step of a step index of an entry. */
  place(entry = this.entry(), step = this.pos.step): Place | null {
    if (!entry) return null;
    let last: Place | null = null;
    for (const [j, scene] of entry.scenes.entries()) {
      for (const [k, s] of scene.steps.entries()) {
        last = { entry, scene, sceneNo: j + 1, step: s, stepNo: k + 1 };
        if (s.index >= step) return last;
      }
    }
    return last;
  }

  ref(p: Place): string {
    return `${p.entry.title} ${p.sceneNo}.${p.stepNo}`;
  }

  sceneKey(e: EntryInfo, c: SceneInfo): string {
    return `${e.id}/${c.id}`;
  }

  sceneText(e: EntryInfo, c: SceneInfo): string {
    return slice(this.work[e.file] ?? "", c.lines);
  }

  /** Returns a scene's saved text as compared for changes, or null when unsaved. */
  savedText(entry: string, scene: string): string | null {
    const e = this.saved.entries.find((x) => x.id === entry);
    const c = e?.scenes.find((x) => x.id === scene);
    return e && c ? comparable(slice(this.base[e.file] ?? "", c.lines)) : null;
  }

  /** Whether a scene's saved text differs from the version last marked as seen. */
  changed(e: EntryInfo, c: SceneInfo): boolean {
    const was = this.seen[this.sceneKey(e, c)];
    const now = this.savedText(e.id, c.id);
    return this.seenOk && was !== undefined && now !== null && was !== now;
  }

  markSeen(e: EntryInfo, c: SceneInfo): void {
    const now = this.savedText(e.id, c.id);
    if (now === null) return;
    this.seen[this.sceneKey(e, c)] = now;
    this.saveSeen(this.sceneKey(e, c));
  }

  /** Returns the keys of saved scenes whose seen mark is current. */
  private current(): Set<string> {
    const out = new Set<string>();
    for (const e of this.saved.entries) for (const c of e.scenes) if (this.seen[this.sceneKey(e, c)] === this.savedText(e.id, c.id)) out.add(this.sceneKey(e, c));
    return out;
  }

  /** Re-reads the saved analysis after an own save; scenes seen before stay seen. */
  private savedOwn(seen: Set<string>): void {
    this.reanalyzeSaved();
    for (const e of this.saved.entries) {
      for (const c of e.scenes) {
        const k = this.sceneKey(e, c);
        if (!seen.has(k) || this.seen[k] === this.savedText(e.id, c.id)) continue;
        this.seen[k] = this.savedText(e.id, c.id)!;
        this.saveSeen(k);
      }
    }
    this.initSeen(true);
  }

  /** Marks unmarked scenes seen when quiet, else empty, so they show as changed. */
  protected initSeen(quiet: boolean): void {
    if (!this.seenOk) return;
    for (const e of this.saved.entries) {
      for (const c of e.scenes) {
        const k = this.sceneKey(e, c);
        if (this.seen[k] !== undefined) continue;
        this.seen[k] = quiet ? this.savedText(e.id, c.id)! : "";
        if (quiet) this.saveSeen(k);
      }
    }
  }

  note(key: string): string {
    return this.notes[key]?.text ?? "";
  }

  /** Stores a note, or deletes it when empty; done runs once stored. */
  setNote(key: string, text: string, step?: string, done?: () => void): void {
    if (text) this.notes[key] = step === undefined ? { text } : { text, step };
    else delete this.notes[key];
    this.saveNotes(key, done);
  }

  /** Returns the step notes of a scene by the first words of their step. */
  stepNotes(scene: string): [string, Note][] {
    return Object.entries(this.notes).flatMap(([k, n]) => (k.startsWith(`${scene}@`) ? [[k.slice(scene.length + 1), n] as [string, Note]] : []));
  }

  /** Moves a note to a free key; undoable ties the move to the last edit. */
  moveNote(from: string, to: string, undoable = false): void {
    const n = this.notes[from];
    if (!n || from === to || this.notes[to]) return;
    const top = this.undos[this.undos.length - 1];
    if (undoable && top && !("barrier" in top)) top.moves.push([from, to]);
    this.notes[to] = n;
    delete this.notes[from];
    this.saveNotes(from);
    this.saveNotes(to);
  }

  /** Moves a scene's notes and seen mark to a new scene key. */
  moveScene(from: string, to: string, heading = ""): void {
    for (const k of from === to ? [] : Object.keys(this.notes)) {
      if (k !== from && !k.startsWith(`${from}@`)) continue;
      const target = to + k.slice(from.length);
      const was = this.notes[target];
      this.notes[target] = was ? { ...was, text: `${was.text}\n${this.notes[k]!.text}` } : this.notes[k]!;
      delete this.notes[k];
      this.saveNotes(k);
      this.saveNotes(target);
    }
    const was = this.seen[from];
    if (was !== undefined && heading) {
      const rest = !was.startsWith("### ") ? was : was.includes("\n") ? was.slice(was.indexOf("\n") + 1) : "";
      this.seen[to] = was === "" ? "" : [heading, rest].filter(Boolean).join("\n");
      this.saveSeen(to);
    }
    if (from === to) return;
    delete this.seen[from];
    this.saveSeen(from);
  }

  saveSeen(key: string): void {
    if (!this.seenOk) return;
    this.seenDue.add(key);
    clearTimeout(this.seenTimer);
    this.seenTimer = window.setTimeout(() => void this.flush("seen"), 400);
  }

  /** Stores a scene's note soon; done runs once it is stored. */
  private saveNotes(key: string, done: () => void = () => undefined): void {
    this.notesDue.add(key);
    clearTimeout(this.notesTimer);
    this.notesTimer = window.setTimeout(() => void this.flush("notes").then((ok) => ok && done()), 500);
  }

  /** Sends pending notes or seen marks; keepalive lets the request outlive the page. */
  flush(map: "notes" | "seen", keepalive = false): Promise<boolean> {
    const due = map === "notes" ? this.notesDue : this.seenDue;
    if (due.size === 0) return Promise.resolve(true);
    const values: Record<string, unknown> = {};
    for (const k of due) values[k] = (map === "notes" ? this.notes[k] : this.seen[k]) ?? null;
    due.clear();
    return server.patch(map, values, keepalive).then(
      () => {
        this.retries = 0;
        return true;
      },
      () => {
        for (const k of Object.keys(values)) due.add(k);
        const again = !keepalive && ++this.retries <= 5;
        toast(`${map === "notes" ? "Notes were" : "Seen marks were"} not saved${again ? "; retrying" : ""}`);
        if (again) setTimeout(() => void this.flush(map), 3000 * this.retries);
        return false;
      },
    );
  }

  dirty(): boolean {
    return FILE_NAMES.some((f) => this.work[f] !== this.base[f]) || this.tuneChanges().length > 0;
  }

  tuneChanges(): { object: string; key: string; value: number }[] {
    const out: { object: string; key: string; value: number }[] = [];
    for (const [object, vals] of Object.entries(this.workTune)) for (const [key, value] of Object.entries(vals)) if (this.savedTune[object]?.[key] !== value) out.push({ object, key, value });
    return out;
  }

  /** Replaces a file's working text and replays the step soon; label groups typing for undo. */
  edit(file: FileName, text: string, label = "", where: string = file): void {
    const was = this.work[file] ?? "";
    if (text === was) return;
    const last = this.undos[this.undos.length - 1];
    const now = performance.now();
    if (!last || "barrier" in last || !label || last.label !== label || last.file !== file || now - last.at > 1500) this.undos.push({ file, text: was, label, at: now, moves: [], where });
    else last.at = now;
    if (this.undos.length > 200) this.undos.shift();
    this.replace(file, text);
  }

  /** Forgets the undo steps of a file whose text came from disk. */
  private dropUndo(file: FileName): void {
    this.undos = this.undos.filter((u) => "barrier" in u || u.file !== file);
  }

  /** Takes back the last edit made here; false when none is left. */
  undo(): boolean {
    const u = this.undos.pop();
    if (!u) return false;
    if ("barrier" in u) {
      toast(`Ctrl+Z cannot take back ${u.barrier}; press it again to undo the edit before`);
      return true;
    }
    for (const [from, to] of u.moves.reverse()) this.moveNote(to, from);
    this.replace(u.file, u.text);
    toast(`Undid an edit in ${u.where}`);
    return true;
  }

  /** Marks an action Ctrl+Z cannot take back, so undo stops there once. */
  barrier(what: string): void {
    const top = this.undos[this.undos.length - 1];
    if (!top || !("barrier" in top) || top.barrier !== what) this.undos.push({ barrier: what });
  }

  private replace(file: FileName, text: string, replay = true): void {
    const p = this.place();
    this.work[file] = text;
    if (text === this.base[file]) this.conflict.delete(file);
    this.reanalyze();
    if (p) this.keepPlace(p);
    this.render();
    if (replay) this.reseekSoon();
  }

  /** Moves the place to the same scene and step number after the analysis changed. */
  protected keepPlace(p: Place): void {
    const list = this.view().entries;
    const e = this.entry(p.entry.id) ?? list.filter((x) => x.file === p.entry.file)[0] ?? list[0];
    if (!e) return;
    const c = e.scenes.find((x) => x.id === p.scene.id) ?? e.scenes[Math.min(p.sceneNo, e.scenes.length) - 1];
    const s = c?.steps[Math.min(p.stepNo, c.steps.length) - 1];
    this.pos = { entry: e.id, step: s?.index ?? Math.min(this.pos.step, e.steps - 1) };
  }

  /** Returns the errors a file text adds over the working files. */
  errorsOf(file: FileName, text: string): string[] {
    if (!this.api) return [];
    const was = new Set(this.analysis.errors);
    return this.api.analyze({ ...this.work, [file]: text }).errors.filter((e) => e.startsWith(`${file}:`) && !was.has(e));
  }

  /** Applies a change to the saved and working texts, saving only it; false when unsaved. */
  async applyBoth(file: FileName, change: (text: string, a: Analysis) => string | null, replay = true, what = "a saved change"): Promise<"saved" | "unsaved" | "refused"> {
    const base = this.base[file];
    if (!this.api || base === null) return "refused";
    if (this.broken.includes(file)) {
      toast("Fix the error in the story text first");
      return "refused";
    }
    const saved = change(base, this.saved);
    const work = change(this.work[file] ?? "", this.analysis);
    const errors = work === null ? [] : this.errorsOf(file, work);
    if (errors.length > 0) {
      alert(`Not applied; the story text would have errors:\n${errors.map(readable).join("\n")}`);
      return "refused";
    }
    if (work !== null) {
      this.dropUndo(file);
      this.barrier(what);
      this.replace(file, work, replay);
    }
    if (saved === null) return work === null ? "refused" : "unsaved";
    const seen = this.current();
    try {
      await server.save(file, saved, base);
      this.base[file] = saved;
      if (this.work[file] === saved) this.conflict.delete(file);
      this.savedOwn(seen);
      this.render();
      return "saved";
    } catch {
      toast("Not saved: the file changed on disk");
      return "unsaved";
    }
  }

  async save(): Promise<void> {
    const seen = this.current();
    const skipped = FILE_NAMES.filter((f) => this.broken.includes(f) && this.work[f] !== this.base[f]);
    if (skipped.length > 0) alert(`Not saved: ${skipped.join(", ")}; the game could not load it with this error.\n${this.analysis.errors.map(readable).join("\n")}`);
    try {
      for (const f of FILE_NAMES) {
        const text = this.work[f];
        if (text === null || text === this.base[f] || this.broken.includes(f)) continue;
        const both = [...(this.conflict.get(f) ?? [])].join(", ") || "some scenes";
        const ask = `${f} changed on disk while it had unsaved edits here, and both changed ${both}. Save keeps the version here of those; the disk version stays in Versions. Continue?`;
        if (this.conflict.has(f) && !confirm(ask)) {
          this.savedOwn(seen);
          return this.render();
        }
        try {
          await server.save(f, text, this.base[f]);
        } catch (e) {
          if ((e as { status?: number }).status !== 409) throw e;
          this.savedOwn(seen);
          await this.external("files", f);
          return toast(`${f} had changed on disk and was merged here; check it, then save again`);
        }
        this.base[f] = text;
        this.conflict.delete(f);
      }
      this.savedOwn(seen);
      const changes = this.tuneChanges();
      if (changes.length > 0) {
        await server.tune(changes);
        for (const c of changes) (this.savedTune[c.object] ??= {})[c.key] = c.value;
      }
      if (skipped.length === 0) toast("Saved");
    } catch (e) {
      toast(`Save failed: ${(e as Error).message}`);
    }
    this.render();
  }

  protected async external(kind: string, file?: string): Promise<void> {
    if (kind === "proposals") return this.loadProposals();
    if (kind === "notes" || kind === "seen") {
      const fresh = await (kind === "notes" ? server.notes() : server.seen());
      const due = kind === "notes" ? this.notesDue : this.seenDue;
      const mine = kind === "notes" ? this.notes : this.seen;
      for (const k of due) (fresh as Record<string, unknown>)[k] = mine[k];
      if (kind === "notes") this.notes = fresh as Notes;
      else this.seen = fresh as Seen;
      return this.render();
    }
    if (kind === "tune") return this.reloadFrame();
    if (kind !== "files") return;
    const disk = await server.files();
    let reload = false;
    let notice = "The story file changed on disk";
    for (const f of FILE_NAMES) {
      if (file && file !== f) continue;
      if (disk[f] === this.base[f]) continue;
      if (this.work[f] !== this.base[f] && (this.broken.includes(f) || this.later.has(f) || !this.parses(f, disk[f] ?? ""))) {
        if (!this.later.has(f)) this.later.set(f, this.base[f] ?? "");
        this.base[f] = disk[f]!;
        continue;
      }
      const merged = this.work[f] === this.base[f] ? { text: disk[f]!, outside: [], both: [] } : this.merge(f, this.base[f] ?? "", disk[f] ?? "", this.work[f] ?? "");
      if (merged) {
        if (merged.outside.length > 0 && this.work[f] !== this.base[f]) notice = `Merged the outside change to ${merged.outside.join(", ")} with the unsaved edits here`;
        this.work[f] = merged.text;
        this.dropUndo(f);
        reload = true;
      }
      const both = !merged ? ["the whole file"] : merged.both;
      if (both.length > 0) this.conflict.set(f, new Set([...(this.conflict.get(f) ?? []), ...both]));
      this.base[f] = disk[f]!;
    }
    this.reanalyzeSaved();
    this.initSeen(false);
    const p = this.place();
    const played = (): string => {
      const e = this.entry();
      return e ? slice(this.files()[e.file] ?? "", e.lines) : "";
    };
    const before = played();
    this.reanalyze();
    if (p) this.keepPlace(p);
    this.render();
    if (played() !== before || !this.entry()) this.seek();
    if (reload) toast(notice);
  }

  /** Whether a file text parses, so the game could load it. */
  private parses(f: FileName, text: string): boolean {
    return !this.api || !/^## /m.test(text) || this.api.analyze({ ...this.work, [f]: text }).entries.some((e) => e.file === f);
  }

  /** Merges an outside change into the unsaved edits by scene; null when impossible. */
  private merge(f: FileName, base: string, disk: string, work: string): { text: string; outside: string[]; both: string[] } | null {
    if (!this.api) return null;
    const ranges: Map<string, Lines>[] = [];
    for (const text of [base, disk, work]) {
      const a = this.api.analyze({ ...this.work, [f]: text });
      if (!a.entries.some((e) => e.file === f)) return null;
      ranges.push(new Map(a.entries.filter((e) => e.file === f).flatMap((e) => e.scenes.map((c) => [`${e.id}/${c.id}`, c.lines] as const))));
    }
    const merged = mergeScenes(base, disk, work, ranges);
    if (!merged) return null;
    const after = this.api.analyze({ ...this.work, [f]: merged.text }).entries;
    const titles = new Map<string, string>(after.flatMap((e) => e.scenes.map((c) => [`${e.id}/${c.id}`, `${e.title} ${e.scenes.indexOf(c) + 1}`] as const)));
    return { text: merged.text, outside: merged.outside.map((k) => titles.get(k) ?? k), both: merged.both.map((k) => titles.get(k) ?? k) };
  }

  /** Drops a file's working edits and takes the disk version. */
  takeDisk(file: FileName): void {
    if (this.work[file] !== this.base[file] && !confirm(`Drop the unsaved edits in ${file} for good and load the disk version?`)) return;
    this.conflict.delete(file);
    this.dropUndo(file);
    this.replace(file, this.base[file] ?? "");
    this.seek();
  }

  tune(object: string, key: string, value: number): void {
    (this.workTune[object] ??= {})[key] = value;
    this.barrier("parameter changes");
    this.api?.tune(object, key, value);
    this.renderTop();
  }
}
