import { FILE_NAMES, type FrameApi, type Status, TOOL_KEYS } from "./bridge";
import { helpPop, renderBanners, renderList, renderStrip, renderTop, versionsPop } from "./chrome";
import { ICON, button, h, put, toast } from "./dom";
import { Inspector } from "./inspector";
import { Proposing } from "./proposals";
import type { Place } from "./state";
import { server } from "./store";

const SPEEDS = [0.25, 0.5, 1, 2, 4];
const RESEEK_MS = 650;
const PREFS = "scenes-prefs";

const readPrefs = (): Record<string, unknown> => {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
};

/** The scene maker page: scene list, preview frame, transport, and side panel. */
export class App extends Proposing {
  status: Status | null = null;
  playing = true;
  speed = 1;
  auto = false;
  dark = matchMedia("(prefers-color-scheme: dark)").matches;
  soundOn = false;
  full = false;
  folded = false;
  private ready = false;
  private reseekTimer = 0;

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
  private readonly foldBtn = button("", () => this.setFolded(!this.folded), "quiet fold", "Fold or unfold the scene list (L)");
  private readonly shell = h("div", "shell");
  private pop: HTMLElement | null = null;
  readonly inspector: Inspector;

  constructor() {
    super();
    const p = readPrefs();
    if (typeof p["dark"] === "boolean") this.dark = p["dark"];
    if (typeof p["speed"] === "number" && SPEEDS.includes(p["speed"])) this.speed = p["speed"];
    if (typeof p["auto"] === "boolean") this.auto = p["auto"];
    if (typeof p["sound"] === "boolean") this.soundOn = p["sound"];
    if (typeof p["folded"] === "boolean") this.folded = p["folded"];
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
      put(h("div", "brand"), this.foldBtn, "Scene maker"),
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
    put(this.shell, top, this.list, put(h("main", "middle"), this.stage, transport), this.inspector.root);
    document.body.append(this.shell, this.fullHint);
    this.fullHint.hidden = true;
    this.frame.src = "/scenes/frame.html";
    new ResizeObserver(() => this.layout()).observe(this.stage);
    window.addEventListener("resize", () => this.layout());
    window.addEventListener("message", (e) => {
      if (e.source === this.frame.contentWindow && (e.data as { scenes?: string } | null)?.scenes === "ready") this.attach();
    });
    window.addEventListener("keydown", (e) => this.keydown(e));
    window.addEventListener("hashchange", () => {
      const at = this.pos;
      this.fromHash();
      const to = this.pos;
      this.pos = at;
      if (to.entry !== at.entry || to.step !== at.step) this.go(to.entry, to.step);
    });
    window.addEventListener("beforeunload", (e) => {
      if (this.dirty() || this.inspector.drafting()) e.preventDefault();
    });
    window.addEventListener("focus", () => void this.loadProposals());
    window.addEventListener("pagehide", () => {
      void this.flush("notes", true);
      void this.flush("seen", true);
    });
    this.applyTheme();
    this.showControls();
    void this.load();
    server.events((e) => void this.external(e.kind, e.file));
  }

  private async load(): Promise<void> {
    const failed = (what: string) => (): null => (toast(`${what} could not be read; reload to try again`), null);
    const [files, notes, seen, proposals] = await Promise.all([server.files(), server.notes().catch(failed("Notes")), server.seen().catch(failed("Seen marks")), server.proposals().catch(() => [])]);
    this.base = { ...files };
    this.work = { ...files };
    this.notes = notes ?? {};
    this.seen = seen ?? {};
    this.seenOk = seen !== null;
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
    api.setEscape(this.full || this.pop !== null);
    const disk = api.tunables();
    const clash: string[] = [];
    for (const [obj, vals] of Object.entries(disk)) {
      for (const [key, v] of Object.entries(vals)) {
        const was = this.savedTune[obj]?.[key];
        const mine = this.workTune[obj]?.[key];
        if (!first && mine !== undefined && was !== undefined && mine !== was) {
          api.tune(obj, key, mine);
          if (v !== was) clash.push(`${obj}.${key}`);
        } else (this.workTune[obj] ??= {})[key] = v;
      }
    }
    if (clash.length > 0) toast(`The saved value of ${clash.join(", ")} changed on disk; the unsaved value here stays, and Save overwrites it`);
    this.savedTune = disk;
    this.sync();
  }

  /** Re-reads the analysis and replays the current place once both pages are ready. */
  private sync(): void {
    if (!this.ready || !this.api) return;
    this.reanalyze();
    this.reanalyzeSaved();
    if (!this.pos.entry) this.fromHash();
    this.initSeen(Object.keys(this.seen).length === 0);
    this.render();
    this.seek();
  }

  key(code: string, shift: boolean): void {
    if (code === "ArrowLeft") shift ? this.sceneBy(-1) : this.stepBy(-1);
    else if (code === "ArrowRight") shift ? this.sceneBy(1) : this.stepBy(1);
    else if (code === "KeyP") this.setPlaying(!this.playing);
    else if (code === "KeyR") this.replay();
    else if (code === "KeyA") this.setAuto(!this.auto);
    else if (code === "KeyF") this.setFull(!this.full);
    else if (code === "KeyL") this.setFolded(!this.folded);
    else if (code === "BracketLeft" || code === "BracketRight") this.setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(this.speed) + (code === "BracketLeft" ? -1 : 1)))]!);
    else if (code === "Save") void this.save();
    else if (code === "Help") this.help();
    else if (code === "Undo" && !this.undo()) toast("Nothing to undo");
    else if (code === "Close") this.pop ? this.closePop() : this.setFull(false);
  }

  private keydown(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
      e.preventDefault();
      return void this.save();
    }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ" && !typing) {
      e.preventDefault();
      if (!this.undo()) toast("Nothing to undo");
      return;
    }
    if (e.key === "Escape") {
      if (this.pop) this.closePop();
      else if (typing) t.blur();
      else if (this.full) this.setFull(false);
      else this.api?.skip();
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      return this.api?.next();
    }
    if (e.key === "?") return this.help();
    if (!TOOL_KEYS.includes(e.code)) return;
    e.preventDefault();
    this.key(e.code, e.shiftKey);
  }

  private savePrefs(): void {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ dark: this.dark, speed: this.speed, auto: this.auto, sound: this.soundOn, folded: this.folded, tab: this.inspector.tab }));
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
    this.speedSel.blur();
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

  setFolded(on: boolean): void {
    this.folded = on;
    this.showControls();
    this.layout();
    this.savePrefs();
  }

  setFull(on: boolean): void {
    this.full = on;
    this.api?.setEscape(on || this.pop !== null);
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
    this.shell.classList.toggle("folded", this.folded);
    this.foldBtn.innerHTML = this.folded ? ICON.unfold : ICON.fold;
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

  render(full = true): void {
    if (!this.api) return;
    const p = this.place();
    if (p) this.toHash(p);
    this.renderTop();
    renderList(this, this.list);
    renderStrip(this, this.strip, this.count);
    renderBanners(this, this.banner, this.endBanner);
    this.inspector.render(full);
  }

  renderTop(): void {
    renderTop(this, this.where, this.saveState);
  }

  override dirty(): boolean {
    return super.dirty() || this.inspector.drafting();
  }

  private saving: Promise<void> | null = null;

  override save(): Promise<void> {
    this.saving ??= this.saveOnce().finally(() => (this.saving = null));
    return this.saving;
  }

  private async saveOnce(): Promise<void> {
    if (this.inspector.drafting()) return void alert(`Not saved: text typed in the side panel is not applied yet, in ${this.inspector.drafts.where().join(", ")}. Apply or discard it first.`);
    return super.save();
  }

  reloadFrame(): void {
    this.frame.contentWindow?.location.reload();
  }

  private closePop(): void {
    this.pop?.remove();
    this.pop = null;
    this.api?.setEscape(this.full);
  }

  private openPop(build: (pop: HTMLElement) => void): void {
    this.closePop();
    const pop = h("div", "pop");
    build(pop);
    document.body.append(pop);
    this.pop = pop;
    this.api?.setEscape(true);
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
    const tunes = await server.history("story.ts").catch(() => []);
    this.openPop((pop) => versionsPop(this, pop, lists, tunes, () => this.closePop()));
  }

  private help(): void {
    this.openPop(helpPop);
  }
}

new App();
