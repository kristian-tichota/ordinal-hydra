import { type Analysis, type EntryInfo, FILE_NAMES, type FileName, type Files, type FrameApi, type Proposal, type SceneInfo, type StepInfo, type Tunables } from "./bridge";
import { toast } from "./dom";
import { type Note, type Notes, type Seen, server } from "./store";
import { comparable, slice, splice } from "./text";

/** Rewrites a parser error as "Line 12 of story.md: …". */
export const readable = (error: string): string => error.replace(/^(\S+): Story line (\d+): /, "Line $2 of $1: ");

export interface Place {
  readonly entry: EntryInfo;
  readonly scene: SceneInfo;
  readonly sceneNo: number;
  readonly step: StepInfo;
  readonly stepNo: number;
}

interface Preview {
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
  /** Files changed on disk while edited here. */
  conflict = new Set<FileName>();
  private notesTimer = 0;
  private seenTimer = 0;
  private readonly notesDue = new Set<string>();
  /** Whether the stored seen marks were read; without them no mark is shown or written. */
  seenOk = true;
  private retries = 0;
  private readonly seenDue = new Set<string>();
  private undos: { file: FileName; text: string; label: string; at: number }[] = [];
  /** Last working text of each file that parsed. */
  private readonly good: Record<FileName, string | null> = { "story.md": null, "story.local.md": null };

  abstract render(full?: boolean): void;
  abstract renderTop(): void;
  abstract seek(): void;
  abstract reseekSoon(): void;
  abstract go(entry: string, step: number): void;
  abstract reloadFrame(): void;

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
        this.saveSeen(k);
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

  /** Moves one note to another key unless a note is already there. */
  moveNote(from: string, to: string): void {
    const n = this.notes[from];
    if (!n || from === to || this.notes[to]) return;
    this.notes[to] = n;
    delete this.notes[from];
    this.saveNotes(from);
    this.saveNotes(to);
  }

  /** Moves a scene's notes and seen mark to a new scene key. */
  moveScene(from: string, to: string): void {
    if (from === to) return;
    for (const k of Object.keys(this.notes)) {
      if (k !== from && !k.startsWith(`${from}@`)) continue;
      const target = to + k.slice(from.length);
      const was = this.notes[target];
      this.notes[target] = was ? { ...was, text: `${was.text}\n${this.notes[k]!.text}` } : this.notes[k]!;
      delete this.notes[k];
      this.saveNotes(k);
      this.saveNotes(target);
    }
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

  /** Whether notes or seen marks still wait to be stored. */
  pending(): boolean {
    return this.notesDue.size > 0 || this.seenDue.size > 0;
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
  edit(file: FileName, text: string, label = ""): void {
    const was = this.work[file] ?? "";
    if (text === was) return;
    const last = this.undos[this.undos.length - 1];
    const now = performance.now();
    if (!last || !label || last.label !== label || last.file !== file || now - last.at > 1500) this.undos.push({ file, text: was, label, at: now });
    else last.at = now;
    if (this.undos.length > 200) this.undos.shift();
    this.replace(file, text);
  }

  /** Forgets the undo steps of a file whose text came from disk. */
  private dropUndo(file: FileName): void {
    this.undos = this.undos.filter((u) => u.file !== file);
  }

  /** Takes back the last edit made here; false when none is left. */
  undo(): boolean {
    const u = this.undos.pop();
    if (!u) return false;
    this.replace(u.file, u.text);
    return true;
  }

  private replace(file: FileName, text: string): void {
    const p = this.place();
    this.work[file] = text;
    this.reanalyze();
    if (p) this.keepPlace(p);
    this.render();
    this.reseekSoon();
  }

  /** Moves the place to the same scene and step number after the analysis changed. */
  protected keepPlace(p: Place): void {
    const e = this.entry(p.entry.id);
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
  async applyBoth(file: FileName, change: (text: string, a: Analysis) => string | null): Promise<boolean> {
    const base = this.base[file];
    if (!this.api || base === null) return false;
    if (this.broken.includes(file)) {
      toast("Fix the error in the story text first");
      return false;
    }
    const saved = change(base, this.saved);
    const work = change(this.work[file] ?? "", this.analysis);
    const errors = work === null ? [] : this.errorsOf(file, work);
    if (errors.length > 0) {
      alert(`Not applied; the story text would have errors:\n${errors.map(readable).join("\n")}`);
      return false;
    }
    if (work !== null) this.edit(file, work);
    if (saved === null) return false;
    const seen = this.current();
    try {
      await server.save(file, saved, base);
      this.base[file] = saved;
      if (this.work[file] === saved) this.conflict.delete(file);
      this.savedOwn(seen);
      this.render();
      return true;
    } catch {
      toast("Not saved: the file changed on disk");
      return false;
    }
  }

  async save(): Promise<void> {
    if (this.broken.length > 0) return void alert(`Not saved: the game could not load the story text with this error.\n${this.analysis.errors.map(readable).join("\n")}`);
    const seen = this.current();
    try {
      for (const f of FILE_NAMES) {
        const text = this.work[f];
        if (text === null || text === this.base[f]) continue;
        const ask = `${f} changed on disk while it had unsaved edits here. Overwrite the disk version with this one? It stays in Versions.`;
        if (this.conflict.has(f) && !confirm(ask)) return;
        try {
          await server.save(f, text, this.base[f]);
        } catch (e) {
          if ((e as { status?: number }).status !== 409) throw e;
          if (!confirm(ask)) return;
          await server.save(f, text, null);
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
      toast("Saved");
    } catch (e) {
      toast(`Save failed: ${(e as Error).message}`);
    }
    this.render();
  }

  protected async external(kind: string, file?: string): Promise<void> {
    if (kind === "proposals") {
      this.proposals = await server.proposals();
      return this.render();
    }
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
    for (const f of FILE_NAMES) {
      if (file && file !== f) continue;
      if (disk[f] === this.base[f]) continue;
      if (this.work[f] === this.base[f]) {
        this.work[f] = disk[f]!;
        this.dropUndo(f);
        reload = true;
      } else this.conflict.add(f);
      this.base[f] = disk[f]!;
    }
    this.reanalyzeSaved();
    this.initSeen(false);
    if (reload) {
      const p = this.place();
      this.reanalyze();
      if (p) this.keepPlace(p);
      this.render();
      this.seek();
      toast("The story file changed on disk; the preview reloaded");
    } else this.render();
  }

  /** Drops a file's working edits and takes the disk version. */
  takeDisk(file: FileName): void {
    if (this.work[file] !== this.base[file] && !confirm(`Drop the unsaved edits in ${file} for good and load the disk version?`)) return;
    this.conflict.delete(file);
    this.dropUndo(file);
    this.replace(file, this.base[file] ?? "");
    this.seek();
  }

  /** Returns a file text with a scene replaced by a proposal, keeping a missing heading. */
  private substitute(text: string, c: SceneInfo, proposal: Proposal): string {
    const own = proposal.text.replace(/\s+$/, "").split(/\r?\n/);
    const head = c.implicit || own[0]?.startsWith("### ") ? [] : slice(text, c.lines).split("\n").filter((l, i) => i === 0 || /^settled:/.test(l.trim()));
    return splice(text, c.lines, [...head, ...own, ""]);
  }

  previewOf(proposal: Proposal): Preview | null {
    const e = this.analysis.entries.find((x) => x.id === proposal.entry);
    const c = e?.scenes.find((x) => x.id === proposal.scene);
    if (!e || !c || !this.api) return null;
    const files = { ...this.work, [e.file]: this.substitute(this.work[e.file] ?? "", c, proposal) };
    return { proposal, files, analysis: this.api.analyze(files) };
  }

  startPreview(p: Proposal): void {
    const preview = this.previewOf(p);
    if (!preview) return toast("The scene of this proposal no longer exists");
    this.preview = preview;
    const e = preview.analysis.entries.find((x) => x.id === p.entry);
    const c = e?.scenes.find((x) => x.id === p.scene);
    this.go(p.entry, c?.steps[0]?.index ?? 0);
  }

  endPreview(reseek = true): void {
    if (!this.preview) return;
    const p = this.place();
    this.preview = null;
    if (p) this.keepPlace(p);
    this.render();
    if (reseek) this.seek();
  }

  async adopt(p: Proposal): Promise<void> {
    const entry = this.analysis.entries.find((e) => e.id === p.entry);
    const scene = entry?.scenes.find((x) => x.id === p.scene);
    if (!entry || !scene) return toast("The scene of this proposal no longer exists");
    const file = entry.file;
    const edited = comparable(this.sceneText(entry, scene)) !== this.savedText(entry.id, scene.id);
    if (edited && !confirm(`“${scene.title}” has unsaved edits. Adopting replaces them; Ctrl+Z takes it back. Continue?`)) return;
    const ok = await this.applyBoth(file, (text, a) => {
      const c = a.entries.find((x) => x.id === p.entry)?.scenes.find((x) => x.id === p.scene);
      return c ? this.substitute(text, c, p) : null;
    });
    this.preview = null;
    if (ok) {
      await server.dismiss(p).catch(() => undefined);
      this.proposals = this.proposals.filter((x) => x !== p);
      const e = this.analysis.entries.find((x) => x.id === p.entry);
      const c = e?.scenes.find((x) => x.id === p.scene);
      if (e && c) this.markSeen(e, c);
      toast(`Adopted “${p.name}”`);
    } else toast("Adopted in the editor; Save keeps it");
    this.render();
    this.seek();
  }

  async dismiss(p: Proposal): Promise<void> {
    if (this.preview?.proposal === p) this.endPreview();
    await server.dismiss(p).catch(() => toast("Could not dismiss"));
    this.proposals = this.proposals.filter((x) => x !== p);
    this.render();
  }

  tune(object: string, key: string, value: number): void {
    (this.workTune[object] ??= {})[key] = value;
    this.api?.tune(object, key, value);
    this.renderTop();
  }
}
