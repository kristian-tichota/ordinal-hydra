import type { Analysis, EntryInfo, FileName, Files, FrameApi, SceneInfo, Status, StepInfo, Tunables } from "./bridge";
import { ICON, ago, button, h, put, toast } from "./dom";
import { Inspector } from "./inspector";
import { type Notes, type Proposal, type Seen, server } from "./store";
import { comparable, slice, splice } from "./text";
import { GROUPS, MODULE_NAMES } from "./tunables";

const FILE_NAMES: readonly FileName[] = ["story.md", "story.local.md"];
const SPEEDS = [0.25, 0.5, 1, 2, 4];
const RESEEK_MS = 650;
const PREFS = "scenes-prefs";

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

const readPrefs = (): Record<string, unknown> => {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
};

export class App {
  base: Record<FileName, string | null> = { "story.md": "", "story.local.md": null };
  work: Record<FileName, string | null> = { "story.md": "", "story.local.md": null };
  analysis: Analysis = { entries: [], errors: [] };
  api: FrameApi | null = null;
  pos = { entry: "", step: 0 };
  status: Status | null = null;
  playing = true;
  speed = 1;
  auto = false;
  dark = matchMedia("(prefers-color-scheme: dark)").matches;
  soundOn = false;
  full = false;
  savedTune: Tunables = {};
  workTune: Tunables = {};
  notes: Notes = {};
  seen: Seen = {};
  proposals: Proposal[] = [];
  preview: Preview | null = null;
  /** Files changed on disk while edited here. */
  conflict = new Set<FileName>();
  private ready = false;
  private reseekTimer = 0;
  private notesTimer = 0;
  private seenTimer = 0;

  readonly frame = h("iframe");
  private readonly screen = put(h("div", "screen"), this.frame);
  private readonly stage = put(h("div", "stage"), this.screen);
  private readonly busy = h("div", "busy", "Seeking…");
  private readonly banner = h("div", "banner");
  private readonly endBanner = h("div", "banner end");
  private readonly fullHint = h("div", "full-hint", "Full view · F returns");
  private readonly list = h("nav", "list");
  private readonly where = h("div", "where");
  private readonly saveState = h("div", "row");
  private readonly strip = h("div", "strip");
  private readonly count = h("span", "count");
  private readonly playBtn = button(ICON.play, () => this.setPlaying(!this.playing), "play", "Play or pause (P)");
  private readonly autoBtn = button("Auto", () => this.setAuto(!this.auto), "", "Continue and cut by itself after a pause (A)");
  private readonly speedSel = h("select");
  private readonly soundBtn = button("", () => this.setSound(!this.soundOn), "quiet", "Sound");
  private readonly themeBtn = button("", () => this.setDark(!this.dark), "quiet", "Light or dark");
  private pop: HTMLElement | null = null;
  readonly inspector: Inspector;

  constructor() {
    const p = readPrefs();
    if (typeof p["dark"] === "boolean") this.dark = p["dark"];
    if (typeof p["speed"] === "number" && SPEEDS.includes(p["speed"])) this.speed = p["speed"];
    if (typeof p["auto"] === "boolean") this.auto = p["auto"];
    if (typeof p["sound"] === "boolean") this.soundOn = p["sound"];
    this.inspector = new Inspector(this, typeof p["tab"] === "string" ? p["tab"] : "text");
    this.frame.title = "Scene preview";
    this.stage.append(this.busy, this.banner, this.endBanner);
    this.busy.hidden = this.banner.hidden = this.endBanner.hidden = true;
    for (const s of SPEEDS) put(this.speedSel, Object.assign(h("option", "", `${s}×`), { value: String(s) }));
    this.speedSel.value = String(this.speed);
    this.speedSel.title = "Speed ([ and ])";
    this.speedSel.addEventListener("change", () => this.setSpeed(Number(this.speedSel.value)));
    const top = put(
      h("header", "top"),
      h("div", "brand", "Scene maker"),
      this.where,
      this.saveState,
      button("Versions", () => void this.versions(), "quiet", "Earlier saved versions of the story files"),
      this.soundBtn,
      this.themeBtn,
      button("?", () => this.help(), "quiet", "Keys and marks"),
    );
    const transport = put(
      h("div", "transport"),
      button(ICON.prev, () => this.sceneBy(-1), "quiet", "Previous scene (Shift+←)"),
      button(ICON.back, () => this.stepBy(-1), "quiet", "Previous step (←)"),
      this.playBtn,
      button(ICON.forward, () => this.stepBy(1), "quiet", "Next step (→)"),
      button(ICON.next, () => this.sceneBy(1), "quiet", "Next scene (Shift+→)"),
      button(ICON.replay, () => this.replay(), "quiet", "Replay the step (R)"),
      this.strip,
      this.count,
      this.speedSel,
      this.autoBtn,
      button(ICON.full, () => this.setFull(!this.full), "quiet", "Full view at game size (F)"),
    );
    const shell = put(h("div", "shell"), top, this.list, put(h("main", "middle"), this.stage, transport), this.inspector.root);
    document.body.append(shell, this.fullHint);
    this.fullHint.hidden = true;
    this.frame.src = "/scenes/frame.html";
    new ResizeObserver(() => this.layout()).observe(this.stage);
    window.addEventListener("resize", () => this.layout());
    window.addEventListener("message", (e) => {
      if (e.source === this.frame.contentWindow && (e.data as { scenes?: string } | null)?.scenes === "ready") this.attach();
    });
    window.addEventListener("keydown", (e) => this.keydown(e));
    window.addEventListener("beforeunload", (e) => {
      if (this.dirty()) e.preventDefault();
    });
    this.applyTheme();
    this.showControls();
    void this.load();
    server.events((e) => void this.external(e.kind, e.file));
  }

  private async load(): Promise<void> {
    const [files, notes, seen, proposals] = await Promise.all([server.files(), server.notes().catch(() => ({})), server.seen().catch(() => ({})), server.proposals().catch(() => [])]);
    this.base = { ...files };
    this.work = { ...files };
    this.notes = notes;
    this.seen = seen;
    this.proposals = proposals;
    this.ready = true;
    this.sync();
  }

  /** Takes the preview page's interface once it has booted or reloaded. */
  private attach(): void {
    const api = (this.frame.contentWindow as (Window & { scenes?: FrameApi }) | null)?.scenes;
    if (!api) return;
    const first = this.api === null;
    this.api = api;
    api.listen(
      (s) => this.onStatus(s),
      (code, shift) => this.key(code, shift),
    );
    api.setTheme(this.dark);
    api.setSpeed(this.speed);
    api.setAuto(this.auto);
    api.setSound(this.soundOn);
    api.setPlaying(this.playing);
    const disk = api.tunables();
    for (const [obj, vals] of Object.entries(disk)) {
      for (const [key, v] of Object.entries(vals)) {
        const was = this.savedTune[obj]?.[key];
        const mine = this.workTune[obj]?.[key];
        if (!first && mine !== undefined && was !== undefined && mine !== was) api.tune(obj, key, mine);
        else (this.workTune[obj] ??= {})[key] = v;
      }
    }
    this.savedTune = disk;
    this.sync();
  }

  /** Re-reads the analysis and replays the current place once both pages are ready. */
  private sync(): void {
    if (!this.ready || !this.api) return;
    this.reanalyze();
    if (!this.pos.entry) this.fromHash();
    this.initSeen();
    this.render();
    this.seek();
  }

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

  key(code: string, shift: boolean): void {
    if (code === "ArrowLeft") shift ? this.sceneBy(-1) : this.stepBy(-1);
    else if (code === "ArrowRight") shift ? this.sceneBy(1) : this.stepBy(1);
    else if (code === "KeyP") this.setPlaying(!this.playing);
    else if (code === "KeyR") this.replay();
    else if (code === "KeyA") this.setAuto(!this.auto);
    else if (code === "KeyF") this.setFull(!this.full);
    else if (code === "BracketLeft" || code === "BracketRight") this.setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(this.speed) + (code === "BracketLeft" ? -1 : 1)))]!);
    else if (code === "Save") void this.save();
  }

  private keydown(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
      e.preventDefault();
      return void this.save();
    }
    if (e.key === "Escape") {
      if (this.pop) this.closePop();
      else if (typing) t.blur();
      else if (this.full) this.setFull(false);
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      return this.api?.next();
    }
    if (e.key === "?") return this.help();
    if (!["ArrowLeft", "ArrowRight", "KeyP", "KeyR", "KeyA", "KeyF", "BracketLeft", "BracketRight"].includes(e.code)) return;
    e.preventDefault();
    this.key(e.code, e.shiftKey);
  }

  private savePrefs(): void {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ dark: this.dark, speed: this.speed, auto: this.auto, sound: this.soundOn, tab: this.inspector.tab }));
    } catch {
      return;
    }
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    this.api?.setPlaying(on);
    this.showControls();
  }

  setSpeed(rate: number): void {
    this.speed = rate;
    this.speedSel.value = String(rate);
    this.api?.setSpeed(rate);
    this.savePrefs();
  }

  setAuto(on: boolean): void {
    this.auto = on;
    this.api?.setAuto(on);
    this.showControls();
    this.savePrefs();
  }

  setSound(on: boolean): void {
    this.soundOn = on;
    this.api?.setSound(on);
    this.showControls();
    this.savePrefs();
  }

  setDark(on: boolean): void {
    this.dark = on;
    this.api?.setTheme(on);
    this.applyTheme();
    this.savePrefs();
  }

  setFull(on: boolean): void {
    this.full = on;
    document.body.classList.toggle("full", on);
    this.fullHint.hidden = !on;
    this.fullHint.classList.remove("gone");
    if (on) requestAnimationFrame(() => requestAnimationFrame(() => this.fullHint.classList.add("gone")));
    this.layout();
    this.frame.focus();
  }

  private applyTheme(): void {
    document.documentElement.dataset["theme"] = this.dark ? "dark" : "light";
    this.themeBtn.innerHTML = this.dark ? ICON.sun : ICON.moon;
  }

  private showControls(): void {
    this.playBtn.innerHTML = this.playing ? ICON.pause : ICON.play;
    this.autoBtn.classList.toggle("on", this.auto);
    this.soundBtn.innerHTML = this.soundOn ? ICON.soundOn : ICON.soundOff;
  }

  /** Scales the preview, sized like this window, to fit the stage. */
  private layout(): void {
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    this.screen.style.width = `${w}px`;
    this.screen.style.height = `${hgt}px`;
    const r = this.stage.getBoundingClientRect();
    const s = Math.min(r.width / w, r.height / hgt);
    this.screen.style.transform = `scale(${s})`;
    this.screen.style.left = `${(r.width - w * s) / 2}px`;
    this.screen.style.top = `${(r.height - hgt * s) / 2}px`;
  }

  go(entry: string, step: number): void {
    if (this.preview && entry !== this.pos.entry) this.endPreview(false);
    this.pos = { entry, step };
    this.render();
    this.seek();
  }

  seek(): void {
    if (!this.api || !this.pos.entry) return;
    clearTimeout(this.reseekTimer);
    void this.api.seek(this.files(), this.pos.entry, this.pos.step);
  }

  /** Replays the current step after edits settle. */
  reseekSoon(): void {
    clearTimeout(this.reseekTimer);
    this.reseekTimer = window.setTimeout(() => this.seek(), RESEEK_MS);
  }

  replay(): void {
    this.seek();
  }

  stepBy(d: number): void {
    const e = this.entry();
    if (!e) return;
    const to = this.pos.step + d;
    if (to >= 0 && to < e.steps) return this.go(e.id, to);
    const list = this.view().entries;
    const i = list.indexOf(e) + Math.sign(d);
    const other = list[i];
    if (other) this.go(other.id, d > 0 ? 0 : other.steps - 1);
  }

  sceneBy(d: number): void {
    const p = this.place();
    if (!p) return;
    const scenes = p.entry.scenes;
    const j = p.sceneNo - 1;
    if (d < 0 && p.stepNo > 1) return this.go(p.entry.id, p.scene.steps[0]!.index);
    const next = scenes[j + d];
    if (next?.steps[0]) return this.go(p.entry.id, next.steps[0].index);
    const list = this.view().entries;
    const other = list[list.indexOf(p.entry) + d];
    const target = d > 0 ? other?.scenes[0] : other?.scenes[other.scenes.length - 1];
    if (other && target?.steps[0]) this.go(other.id, target.steps[0].index);
  }

  private onStatus(s: Status): void {
    const moved = !s.seeking && s.entry === this.pos.entry && s.step !== this.pos.step;
    this.status = s;
    if (moved) this.pos = { entry: s.entry, step: s.step };
    if (s.sound !== this.soundOn) {
      this.soundOn = s.sound;
      this.showControls();
      this.savePrefs();
    }
    this.busy.hidden = !s.seeking;
    this.endBanner.hidden = !s.ended || s.seeking;
    if (moved) this.render(false);
  }

  private fromHash(): void {
    const m = /^#([^/]+)\/(\d+)\.(\d+)$/.exec(decodeURIComponent(location.hash));
    const entries = this.analysis.entries;
    const e = (m && entries.find((x) => x.id === m[1])) || entries[0];
    if (!e) return;
    const scene = m ? e.scenes[Number(m[2]) - 1] : undefined;
    const step = scene?.steps[Math.min(scene.steps.length, Number(m![3])) - 1];
    this.pos = { entry: e.id, step: step?.index ?? 0 };
  }

  private toHash(p: Place): void {
    const hash = `#${p.entry.id}/${p.sceneNo}.${p.stepNo}`;
    if (location.hash !== hash) history.replaceState(null, "", hash);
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

  private initSeen(): void {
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
  private keepPlace(p: Place): void {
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

  private async external(kind: string, file?: string): Promise<void> {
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

  render(full = true): void {
    if (!this.api) return;
    const p = this.place();
    if (p) this.toHash(p);
    this.renderTop();
    this.renderList();
    this.renderStrip();
    this.renderBanner();
    this.inspector.render(full);
  }

  renderTop(): void {
    const p = this.place();
    this.where.replaceChildren();
    if (p) {
      const ref = h("span", "ref", this.ref(p));
      ref.title = "Copy the step reference";
      ref.addEventListener("click", () => {
        void navigator.clipboard?.writeText(this.ref(p));
        toast(`Copied “${this.ref(p)}”`);
      });
      const mods = p.scene.modules.map((m) => MODULE_NAMES[m]).join(", ");
      put(this.where, ref, h("span", "ref-scene", p.scene.title), mods ? h("span", "tag prog", `◆ ${mods}`) : h("span", "tag", "standard"), p.scene.settled ? h("span", "tag", "✓ settled") : null);
    }
    this.saveState.replaceChildren();
    const conflicts = [...this.conflict].map((f) => put(h("span", "dirty", `${f} changed on disk `), button("Load it", () => this.takeDisk(f), "", "Drop the edits here and load the disk version")));
    if (this.dirty()) put(this.saveState, ...conflicts, h("span", "dirty", "Unsaved changes"), button("Save", () => void this.save(), "primary", "Save to the story files (Ctrl+S)"));
    else put(this.saveState, ...conflicts, h("span", "saved", "Saved"));
  }

  private renderList(): void {
    const view = this.view();
    const p = this.place();
    this.list.replaceChildren();
    for (const e of view.entries) {
      const head = put(h("div", "entry-head"), e.title);
      if (e.file === "story.local.md") put(head, h("span", "tag", "local"));
      if (e.draft) put(head, h("span", "tag", "draft"));
      this.list.append(head);
      e.scenes.forEach((c, j) => {
        const row = h("div", "scene-row");
        if (p && p.entry.id === e.id && p.scene.id === c.id) row.classList.add("cur");
        const tick = button("✓", () => void this.inspector.settle(e, c, !c.settled), `settle${c.settled ? " yes" : ""}`, c.settled ? "Settled; click to reopen" : "Open; click to mark settled");
        const marks = h("span", "scene-marks");
        if (this.changed(e, c)) put(marks, Object.assign(h("span", "dot"), { title: "Changed since last viewed" }));
        if (this.notes[this.sceneKey(e, c)]?.text || Object.keys(this.notes[this.sceneKey(e, c)]?.steps ?? {}).length > 0) put(marks, Object.assign(h("span", "", "✎"), { title: "Has notes" }));
        const props = this.proposals.filter((x) => x.entry === e.id && x.scene === c.id).length;
        if (props > 0) put(marks, Object.assign(h("span", "tag", `${props} proposal${props > 1 ? "s" : ""}`), { title: "Proposals for this scene" }));
        if (c.modules.length > 0) put(marks, Object.assign(h("span", "mark-prog", "◆"), { title: `Programmatic: ${c.modules.map((m) => MODULE_NAMES[m]).join(", ")}` }));
        put(row, tick, h("span", "scene-no", String(j + 1)), h("span", "scene-title", c.title), marks);
        row.title = `${c.title} · ${c.steps.length} steps`;
        row.addEventListener("click", () => c.steps[0] && this.go(e.id, c.steps[0].index));
        this.list.append(row);
      });
    }
    const legend = put(
      h("div", "legend"),
      put(h("div"), h("b", "", "◆ Programmatic"), " scenes run bespoke animation code with parameters to tune."),
      put(h("div"), h("b", "", "Standard"), " scenes use only the story file's standard instructions over the game's hydra."),
      put(h("div"), h("b", "", "✓ Settled"), " scenes are final; open scenes may change."),
      put(h("div"), h("b", "", "● Blue dot"), ": changed since last viewed."),
    );
    this.list.append(legend);
  }

  private renderStrip(): void {
    const p = this.place();
    this.strip.replaceChildren();
    if (!p) return;
    for (const [j, c] of p.entry.scenes.entries()) {
      for (const [k, s] of c.steps.entries()) {
        const seg = h("button", "seg");
        if (s.index < this.pos.step) seg.classList.add("past");
        if (s.index === p.step.index) seg.classList.add("cur");
        if (s.modules.length > 0) seg.classList.add("prog");
        if (k === 0 && j > 0) seg.classList.add("scene-start");
        const first = s.items.find((i) => i.kind === "text")?.source.replace(/\s+/g, " ").slice(0, 60) ?? "";
        seg.title = `${p.entry.title} ${j + 1}.${k + 1} · ${c.title}${first ? `\n${first}…` : ""}`;
        seg.addEventListener("click", () => this.go(p.entry.id, s.index));
        this.strip.append(seg);
      }
    }
    this.count.textContent = `${p.sceneNo}.${p.stepNo}`;
  }

  private renderBanner(): void {
    const pv = this.preview;
    this.banner.hidden = !pv;
    if (pv) {
      this.banner.replaceChildren(
        h("span", "", `Proposal “${pv.proposal.name}”`),
        button("Adopt", () => void this.adopt(pv.proposal), "primary", "Write this version into the story file"),
        button("Back to current", () => this.endPreview(), "", "Play the story file's version again"),
      );
    }
    const e = this.entry();
    this.endBanner.replaceChildren(
      h("span", "", "End of the entry"),
      button("Replay entry", () => e && this.go(e.id, 0)),
      button("Replay last step", () => e && this.go(e.id, e.steps - 1)),
    );
  }

  private closePop(): void {
    this.pop?.remove();
    this.pop = null;
  }

  private openPop(build: (pop: HTMLElement) => void): void {
    this.closePop();
    const pop = h("div", "pop");
    build(pop);
    document.body.append(pop);
    this.pop = pop;
    setTimeout(() => {
      const away = (ev: PointerEvent): void => {
        if (pop.contains(ev.target as Node)) return;
        if (this.pop === pop) this.closePop();
        window.removeEventListener("pointerdown", away, true);
      };
      window.addEventListener("pointerdown", away, true);
    });
  }

  private async versions(): Promise<void> {
    const lists = await Promise.all(FILE_NAMES.map(async (f) => [f, await server.history(f).catch(() => [])] as const));
    this.openPop((pop) => {
      for (const [f, list] of lists) {
        if (this.base[f] === null) continue;
        pop.append(h("h3", "", f === "story.md" ? "Story (public)" : "Local drafts"));
        if (list.length === 0) pop.append(h("div", "hint", "No earlier versions yet. Each save keeps the version it replaces."));
        for (const v of list.slice(0, 60)) {
          const when = new Date(v.time);
          const row = put(h("div", "version"), h("span", "", `${when.toLocaleString()} · ${ago(v.time)}`));
          row.append(
            button(
              "Load",
              async () => {
                const text = await server.version(f, v.id);
                this.closePop();
                this.edit(f, text, false);
                this.seek();
                toast("Loaded the earlier version; Save keeps it");
              },
              "",
              "Load this version into the editor; Save writes it to the file",
            ),
          );
          pop.append(row);
        }
      }
    });
  }

  private help(): void {
    this.openPop((pop) => {
      pop.append(h("h3", "", "Keys"));
      const keys = h("div", "keys");
      const rows: [string, string][] = [
        ["Space, Enter", "Continue the story (as in the game)"],
        ["P", "Play or pause"],
        ["← →", "Previous or next step"],
        ["Shift ← →", "Previous or next scene"],
        ["R", "Replay the step"],
        ["A", "Auto: continue and cut by itself"],
        ["[ ]", "Slower or faster"],
        ["F", "Full view at game size"],
        ["Ctrl S", "Save"],
        ["Esc", "Inside the preview: Skip, as in the game"],
      ];
      for (const [k, v] of rows) put(keys, h("kbd", "", k), h("span", "", v));
      pop.append(keys, h("h3", "", "Step references"), h("div", "hint", "“Intro 7.3” is step 3 of scene 7 of the Intro. The address bar keeps it, so a reload returns to the same step."));
      pop.append(h("h3", "", "Parameters"), h("div", "hint", `Programmatic scenes expose their animation parameters in the Parameters tab: ${GROUPS.filter((g) => g.modules.length > 0).map((g) => g.title).join(", ")}.`));
    });
  }
}

new App();
