import type { EntryInfo, Proposal, SceneInfo } from "./bridge";
import { toast } from "./dom";
import { type Preview, Workspace, readable } from "./state";
import { server } from "./store";
import { comparable, rename, settle, slice, splice } from "./text";

/** Identifies a proposal by its entry, scene, and name. */
export const proposalKey = (p: Proposal): string => `${p.entry}/${p.scene}/${p.name}`;

/** The workspace with proposals, and renames and settled marks that carry notes along. */
export abstract class Proposing extends Workspace {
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

  /** Returns the errors a proposal adds, or null when its scene is gone. */
  private proposalErrors(p: Proposal): string[] | null {
    const e = this.analysis.entries.find((x) => x.id === p.entry);
    const pv = this.previewOf(p);
    return e && pv ? this.errorsOf(e.file, pv.files[e.file] ?? "") : null;
  }

  startPreview(p: Proposal): void {
    const errors = this.proposalErrors(p);
    if (errors === null) return toast("The scene of this proposal no longer exists");
    if (errors.length > 0) return void alert(`This proposal does not play; the story text would have errors:\n${errors.map(readable).join("\n")}`);
    this.preview = this.previewOf(p);
    const j = this.analysis.entries.find((x) => x.id === p.entry)?.scenes.findIndex((x) => x.id === p.scene) ?? 0;
    const c = this.preview?.analysis.entries.find((x) => x.id === p.entry)?.scenes[j];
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

  /** Re-reads the proposals; a playing one follows its file, or ends when removed or broken. */
  async loadProposals(): Promise<void> {
    this.proposals = await server.proposals();
    const pv = this.preview;
    if (!pv) return this.render();
    const now = this.proposals.find((x) => proposalKey(x) === proposalKey(pv.proposal));
    if (now && now.text === pv.proposal.text) {
      this.preview = { ...pv, proposal: now };
      return this.render();
    }
    if (now && this.proposalErrors(now)?.length === 0) {
      this.preview = this.previewOf(now);
      toast(`“${now.name}” changed; the preview replays it`);
      this.render();
      return this.seek();
    }
    toast(now ? `“${now.name}” changed and has errors; back to the story file` : "The playing proposal was removed");
    this.endPreview();
  }

  async adopt(p: Proposal): Promise<void> {
    const entry = this.analysis.entries.find((e) => e.id === p.entry);
    const scene = entry?.scenes.find((x) => x.id === p.scene);
    if (!entry || !scene) return toast("The scene of this proposal no longer exists");
    const edited = comparable(this.sceneText(entry, scene)) !== this.savedText(entry.id, scene.id);
    if (edited && !confirm(`“${scene.title}” has unsaved edits. Adopting replaces them for good. Continue?`)) return;
    const result = await this.applyBoth(entry.file, (text, a) => {
      const c = a.entries.find((x) => x.id === p.entry)?.scenes.find((x) => x.id === p.scene);
      return c ? this.substitute(text, c, p) : null;
    }, true, "the adopted proposal");
    if (result === "refused") return;
    this.preview = null;
    if (result === "saved") {
      await server.dismiss(p).catch(() => undefined);
      this.proposals = this.proposals.filter((x) => proposalKey(x) !== proposalKey(p));
      const c = this.analysis.entries.find((x) => x.id === p.entry)?.scenes.find((x) => x.id === p.scene);
      if (c) this.markSeen(entry, c);
      else {
        await this.follow(entry, scene, entry.scenes.indexOf(scene));
        const now = this.analysis.entries.find((x) => x.id === p.entry)?.scenes[entry.scenes.indexOf(scene)];
        if (now) this.markSeen(entry, now);
      }
      toast(`Adopted “${p.name}”`);
    } else toast("Adopted in the editor; Save keeps it");
    this.render();
    this.seek();
  }

  async dismiss(p: Proposal): Promise<void> {
    if (this.preview && proposalKey(this.preview.proposal) === proposalKey(p)) this.endPreview();
    await server.dismiss(p).catch(() => toast("Could not dismiss"));
    this.proposals = this.proposals.filter((x) => proposalKey(x) !== proposalKey(p));
    this.render();
  }

  /** Moves a scene's proposals to its new id after a rename. */
  async moveProposals(entry: string, from: string, to: string): Promise<void> {
    if (from === to || !this.proposals.some((p) => p.entry === entry && p.scene === from)) return;
    await server.moveProposals(entry, from, to).catch(() => toast("The scene's proposals were not moved"));
    this.proposals = await server.proposals();
  }

  /** Moves notes, seen mark, and proposals of a scene whose heading changed. */
  private async follow(e: EntryInfo, c: SceneInfo, j: number): Promise<void> {
    const now = this.analysis.entries.find((x) => x.id === e.id)?.scenes[j];
    if (!now) return;
    this.moveScene(this.sceneKey(e, c), this.sceneKey(e, now), `### ${now.title}`);
    if (now.id !== c.id) await this.moveProposals(e.id, c.id, now.id);
    this.render();
  }

  async settleScene(e: EntryInfo, c: SceneInfo, on: boolean): Promise<void> {
    const result = await this.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? settle(text, scene.lines[0], scene.title, on, scene.implicit) : null;
    }, false, "the settled mark");
    if (result === "saved") toast(on ? `“${c.title}” settled` : `“${c.title}” reopened`);
    else if (result === "unsaved") toast("Marked in the editor; Save keeps the mark");
    if (result !== "refused") await this.follow(e, c, e.scenes.indexOf(c));
  }

  /** Renames a scene and saves the heading; false when refused. */
  async renameScene(e: EntryInfo, c: SceneInfo, title: string): Promise<boolean> {
    const j = e.scenes.indexOf(c);
    const cur = this.analysis.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
    if (!title || title === c.title || !this.api || !cur || this.broken.includes(e.file)) return false;
    const candidate = this.api.analyze({ ...this.work, [e.file]: rename(this.work[e.file] ?? "", cur.lines[0], title, cur.implicit) }).entries.find((x) => x.id === e.id);
    if (!candidate?.scenes[j] || candidate.scenes.some((x, i) => i !== j && x.id !== e.scenes[i]?.id)) {
      toast(`Another scene of ${e.title} already has that name`);
      return false;
    }
    const result = await this.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? rename(text, scene.lines[0], title, scene.implicit) : null;
    }, false, "the rename");
    if (result === "refused") return false;
    if (result === "unsaved") toast("Renamed in the editor; Save keeps the name");
    await this.follow(e, c, j);
    return true;
  }
}
