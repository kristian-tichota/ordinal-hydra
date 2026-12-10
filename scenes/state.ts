import type { Analysis, EntryInfo, FileName, Files, FrameApi, SceneInfo, StepInfo, Tunables } from "./bridge";
import { toast } from "./dom";
import { type Notes, type Proposal, type Seen, server } from "./store";
import { comparable, slice, splice } from "./text";

export const FILE_NAMES: readonly FileName[] = ["story.md", "story.local.md"];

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

/** The story files as saved and as edited, their analysis, notes, seen marks, proposals, and tunables. */
export abstract class Workspace {
  base: Record<FileName, string | null> = { "story.md": "", "story.local.md": null };
  work: Record<FileName, string | null> = { "story.md": "", "story.local.md": null };
  analysis: Analysis = { entries: [], errors: [] };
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

  abstract render(full?: boolean): void;
  abstract renderTop(): void;
  abstract seek(): void;
  abstract reseekSoon(): void;
  abstract go(entry: string, step: number): void;

  files(): Files {
    return this.preview?.files ?? this.work;
  }

  view(): Analysis {
    return this.preview?.analysis ?? this.analysis;
  }

  reanalyze(): void {
    if (!this.api) return;
    this.analysis = this.api.analyze(this.work);
    if (this.preview) this.preview = this.previewOf(this.preview.proposal);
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

  /** Whether a scene differs from the version last marked as seen. */
  changed(e: EntryInfo, c: SceneInfo): boolean {
    const was = this.seen[this.sceneKey(e, c)];
    return was !== undefined && was !== comparable(this.sceneText(e, c));
  }

  markSeen(e: EntryInfo, c: SceneInfo): void {
    this.seen[this.sceneKey(e, c)] = comparable(this.sceneText(e, c));
    this.saveSeen();
  }

  protected initSeen(): void {
    let fresh = false;
    for (const e of this.analysis.entries) {
      for (const c of e.scenes) {
        const k = this.sceneKey(e, c);
        if (this.seen[k] !== undefined) continue;
        this.seen[k] = comparable(this.sceneText(e, c));
        fresh = true;
      }
    }
    if (fresh) this.saveSeen();
  }

  saveSeen(): void {
    clearTimeout(this.seenTimer);
    this.seenTimer = window.setTimeout(() => void server.putSeen(this.seen).catch(() => toast("Seen marks were not saved")), 400);
  }

  saveNotes(): void {
    clearTimeout(this.notesTimer);
    this.notesTimer = window.setTimeout(() => void server.putNotes(this.notes).catch(() => toast("Notes were not saved")), 500);
  }

  dirty(): boolean {
    return FILE_NAMES.some((f) => this.work[f] !== this.base[f]) || this.tuneChanges().length > 0;
  }

  tuneChanges(): { object: string; key: string; value: number }[] {
    const out: { object: string; key: string; value: number }[] = [];
    for (const [object, vals] of Object.entries(this.workTune)) for (const [key, value] of Object.entries(vals)) if (this.savedTune[object]?.[key] !== value) out.push({ object, key, value });
    return out;
  }

  /** Replaces the working text of a file, keeping the place by scene, and replays the step soon. */
  edit(file: FileName, text: string, own = true): void {
    const p = this.place();
    const fresh = own && p !== null && !this.changed(p.entry, p.scene);
    this.work[file] = text;
    this.reanalyze();
    if (p) this.keepPlace(p);
    const now = this.place();
    if (fresh && now) this.markSeen(now.entry, now.scene);
    this.initSeen();
    this.render();
    this.reseekSoon();
  }

  /** Moves the place to the same scene and step number after the analysis changed. */
  protected keepPlace(p: Place): void {
    const e = this.entry(p.entry.id) ?? this.view().entries[0];
    if (!e) return;
    const c = e.scenes.find((x) => x.id === p.scene.id) ?? e.scenes[Math.min(p.sceneNo, e.scenes.length) - 1];
    const s = c?.steps[Math.min(p.stepNo, c.steps.length) - 1];
    this.pos = { entry: e.id, step: s?.index ?? Math.min(this.pos.step, e.steps - 1) };
  }

  /** Applies a change to the saved text and saves it, and to the working text, so unsaved edits stay unsaved. */
  async applyBoth(file: FileName, change: (text: string, a: Analysis) => string | null): Promise<boolean> {
    const api = this.api;
    const base = this.base[file];
    if (!api || base === null) return false;
    const saved = change(base, api.analyze({ ...this.base, [file]: base }));
    const work = change(this.work[file] ?? "", this.analysis);
    if (work !== null) this.edit(file, work);
    if (saved === null) return false;
    try {
      await server.save(file, saved, base);
      this.base[file] = saved;
      this.renderTop();
      return true;
    } catch {
      toast("Not saved: the file changed on disk");
      return false;
    }
  }

  async save(): Promise<void> {
    if (this.analysis.errors.length > 0 && !confirm(`The story has errors:\n${this.analysis.errors.join("\n")}\n\nSave anyway?`)) return;
    try {
      for (const f of FILE_NAMES) {
        const text = this.work[f];
        if (text === null || text === this.base[f]) continue;
        try {
          await server.save(f, text, this.conflict.has(f) ? null : this.base[f]);
        } catch (e) {
          if ((e as { status?: number }).status !== 409) throw e;
          if (!confirm(`${f} changed on disk since it was loaded here. Overwrite it with this version?`)) return;
          await server.save(f, text, null);
        }
        this.base[f] = text;
        this.conflict.delete(f);
      }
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
    if (kind === "notes") {
      this.notes = await server.notes();
      return this.render();
    }
    if (kind !== "files") return;
    const disk = await server.files();
    let reload = false;
    for (const f of FILE_NAMES) {
      if (file && file !== f) continue;
      if (disk[f] === this.base[f]) continue;
      if (this.work[f] === this.base[f]) {
        this.work[f] = disk[f]!;
        reload = true;
      } else this.conflict.add(f);
      this.base[f] = disk[f]!;
    }
    if (reload) {
      const p = this.place();
      this.reanalyze();
      if (p) this.keepPlace(p);
      this.initSeen();
      this.render();
      this.seek();
      toast("The story file changed on disk; the preview reloaded");
    } else this.render();
  }

  /** Drops the working edits of a file that changed on disk and takes the disk version. */
  takeDisk(file: FileName): void {
    this.conflict.delete(file);
    this.edit(file, this.base[file] ?? "", false);
    this.seek();
  }

  /** Returns a file text with a scene replaced by a proposal, keeping the heading when the proposal has none. */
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
    const file = this.analysis.entries.find((e) => e.id === p.entry)?.file;
    if (!file) return toast("The scene of this proposal no longer exists");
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
