import type { Proposal, SceneInfo } from "./bridge";
import { toast } from "./dom";
import { type Preview, Workspace, readable } from "./state";
import { server } from "./store";
import { comparable, slice, splice } from "./text";

/** Identifies a proposal by its entry, scene, and name. */
export const proposalKey = (p: Proposal): string => `${p.entry}/${p.scene}/${p.name}`;

/** The workspace with proposals: preview, adopt, dismiss, and moving them with a renamed scene. */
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

  /** Returns the errors a proposal adds to the story text, or null when its scene is gone. */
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
    const c = this.preview?.analysis.entries.find((x) => x.id === p.entry)?.scenes.find((x) => x.id === p.scene);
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
  protected async loadProposals(): Promise<void> {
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
    if (edited && !confirm(`“${scene.title}” has unsaved edits. Adopting replaces them; Ctrl+Z takes it back. Continue?`)) return;
    const result = await this.applyBoth(entry.file, (text, a) => {
      const c = a.entries.find((x) => x.id === p.entry)?.scenes.find((x) => x.id === p.scene);
      return c ? this.substitute(text, c, p) : null;
    });
    if (result === "refused") return;
    this.preview = null;
    if (result === "saved") {
      await server.dismiss(p).catch(() => undefined);
      this.proposals = this.proposals.filter((x) => proposalKey(x) !== proposalKey(p));
      const c = this.analysis.entries.find((x) => x.id === p.entry)?.scenes.find((x) => x.id === p.scene);
      if (c) this.markSeen(entry, c);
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
}
