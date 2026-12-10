import type { EntryInfo, Item, SceneInfo, StepInfo } from "./bridge";
import { ICON, button, fit, h, put, toast } from "./dom";
import { Drafts, detachedBox, shown } from "./drafts";
import type { App } from "./main";
import { anchorOf, noteField, orphanNotes } from "./notes";
import { renderParams, renderProposals } from "./params";
import { readable } from "./state";
import { diffHtml, rename, settle, splice, wordDiff } from "./text";
import { MODULE_NAMES } from "./tunables";

type Tab = "text" | "params" | "proposals";
const TABS: readonly [Tab, string][] = [
  ["text", "Text"],
  ["params", "Parameters"],
  ["proposals", "Proposals"],
];
const STRUCTURE = /^\s*$|^\s*\[.*\]\s*$|^\s*#/;
const REFUSED = "Blank lines, [instructions], and # headings change the steps, so this field keeps them unsaved.";
const BLOCKED = "This text waits unsaved: another field has an error, or the paragraph changed on disk.";


/** Side panel: the scene's text and notes, programmatic parameters, and proposals. */
export class Inspector {
  readonly root = h("aside", "side");
  private readonly tabBar = h("div", "tabs");
  readonly pane = h("div", "pane");
  tab: Tab;
  /** Scene whose story-file text is open, keyed `entry/scene`. */
  private source: string | null = null;
  /** Unapplied text typed in this panel. */
  readonly drafts = new Drafts();
  private shown = "";
  private scrolled = "";
  /** Whether the next render comes from typing in a field of this panel. */
  private typed = false;
  /** Field whose text left its file unparsable, and that field's line range. */
  private breaker: { token: number; range: [number, number] } | null = null;
  private tokens = 0;
  /** Whether a rebuild waits for the reader to leave a field. */
  private waiting = false;
  private pressed = false;
  private readonly cards = new Map<number, HTMLElement>();
  private readonly openNotes = new Set<string>();

  constructor(
    private readonly app: App,
    tab: string,
  ) {
    this.tab = TABS.some(([t]) => t === tab) ? (tab as Tab) : "text";
    this.root.append(this.tabBar, this.pane);
    window.addEventListener("pointerdown", () => (this.pressed = true), { capture: true });
    window.addEventListener("pointerup", () => (this.pressed = false), { capture: true });
    let width = 0;
    new ResizeObserver(() => {
      if (this.pane.clientWidth === width) return;
      width = this.pane.clientWidth;
      for (const t of this.pane.querySelectorAll("textarea")) fit(t);
    }).observe(this.pane);
  }

  render(full: boolean): void {
    const p = this.app.place();
    const key = p ? `${p.entry.id}/${p.scene.id}/${this.tab}` : "";
    if ((full || key !== this.shown) && this.shown.endsWith(`/${this.tab}`) && !this.typed && this.typing()) {
      if (!this.waiting) {
        const go = (): void => this.afterClick(() => this.waiting && ((this.waiting = false), this.render(true)));
        this.pane.addEventListener("focusout", go, { once: true });
        const poll = window.setInterval(() => (!this.waiting ? clearInterval(poll) : !this.typing() && (clearInterval(poll), go())), 400);
      }
      this.waiting = true;
      return this.highlight();
    }
    if (key !== this.shown) {
      this.source = p && this.drafts.sources.has(this.app.sceneKey(p.entry, p.scene)) ? this.app.sceneKey(p.entry, p.scene) : null;
      this.scrolled = "";
      full = true;
    }
    if (this.typed) {
      this.typed = false;
      full = false;
      this.renderTabs();
    }
    if (!full) return this.highlight();
    const focus = this.focusState();
    const scroll = key === this.shown ? this.pane.scrollTop : 0;
    this.shown = key;
    this.renderTabs();
    this.pane.replaceChildren();
    this.cards.clear();
    if (!p) return void this.pane.append(h("div", "hint", "No story entries found."));
    if (this.tab === "text") this.renderText(p.entry, p.scene);
    else if (this.tab === "params") renderParams(this.app, this.pane, p.scene);
    else renderProposals(this.app, this.pane, p.entry, p.scene);
    this.pane.scrollTop = scroll;
    this.restoreFocus(focus);
    requestAnimationFrame(() => this.highlight());
  }

  /** Runs fn once a pointer press ends, so a rebuild never swallows a click. */
  private afterClick(fn: () => void): void {
    if (!this.pressed) return void setTimeout(fn);
    window.addEventListener("pointerup", () => setTimeout(fn), { once: true, capture: true });
  }

  /** Re-renders the tab bar only. */
  renderTabs(): void {
    const p = this.app.place();
    const props = p ? this.app.proposals.filter((x) => x.entry === p.entry.id && x.scene === p.scene.id).length : 0;
    const changes = this.app.tuneChanges().length;
    this.tabBar.replaceChildren(
      ...TABS.map(([t, label]) => {
        const text = t === "proposals" && props > 0 ? `${label} (${props})` : t === "params" && changes > 0 ? `${label} •` : label;
        return button(
          text,
          () => {
            this.tab = t;
            this.render(true);
            this.app.render(false);
          },
          t === this.tab ? "cur" : "",
        );
      }),
    );
  }

  /** Whether text typed in this panel waits unapplied. */
  drafting(): boolean {
    return this.drafts.pending();
  }

  private typing(): boolean {
    const a = document.activeElement;
    return !!a && this.pane.contains(a) && (a.tagName === "TEXTAREA" || a.tagName === "INPUT");
  }

  private focusState(): { key: string; from: number; to: number } | null {
    const a = document.activeElement;
    if (!(a instanceof HTMLTextAreaElement || a instanceof HTMLInputElement) || !this.pane.contains(a) || !a.dataset["key"]) return null;
    return { key: a.dataset["key"], from: a.selectionStart ?? 0, to: a.selectionEnd ?? 0 };
  }

  private restoreFocus(f: { key: string; from: number; to: number } | null): void {
    if (!f) return;
    const el = this.pane.querySelector<HTMLTextAreaElement | HTMLInputElement>(`[data-key="${CSS.escape(f.key)}"]`);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(Math.min(f.from, el.value.length), Math.min(f.to, el.value.length));
  }

  /** Marks the current step, and scrolls to it when the place changed. */
  private highlight(): void {
    const step = this.app.pos.step;
    let cur: HTMLElement | null = null;
    for (const [i, card] of this.cards) {
      card.classList.toggle("cur", i === step);
      if (i === step) cur = card;
    }
    const at = `${this.shown}/${step}`;
    if (!cur || at === this.scrolled) return;
    this.scrolled = at;
    cur.scrollIntoView({ block: "nearest" });
  }

  async settle(e: EntryInfo, c: SceneInfo, on: boolean): Promise<void> {
    if (this.drafts.sources.has(this.app.sceneKey(e, c))) return toast("Apply or cancel the scene's story-file text first");
    const result = await this.app.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? settle(text, scene.lines[0], scene.title, on, scene.implicit) : null;
    });
    if (result === "saved") toast(on ? `“${c.title}” settled` : `“${c.title}” reopened`);
    else if (result === "unsaved") toast("Marked in the editor; Save keeps the mark");
    const now = this.app.analysis.entries.find((x) => x.id === e.id)?.scenes[e.scenes.indexOf(c)];
    if (result === "refused" || !now || now.id === c.id) return;
    this.app.moveScene(this.app.sceneKey(e, c), this.app.sceneKey(e, now));
    await this.app.moveProposals(e.id, c.id, now.id);
    this.app.render();
  }

  private renderText(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    const preview = app.preview;
    if (app.broken.length > 0) this.pane.append(h("div", "error", `The story text has an error, so the preview keeps the last valid version:\n${app.analysis.errors.map(readable).join("\n")}`));
    else for (const err of app.analysis.errors) this.pane.append(h("div", "error", readable(err)));
    const drafted = this.drafts.sources.has(app.sceneKey(e, c));
    const name = Object.assign(h("input", "scene-name"), { type: "text", value: c.title, title: drafted ? "Apply or cancel the story-file text before renaming" : "Scene name; a change saves at once", readOnly: !!preview || drafted });
    name.dataset["key"] = "name";
    name.addEventListener("change", () => void this.rename(e, c, name.value.trim(), name));
    name.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") name.value = c.title;
      if (ev.key === "Enter" || ev.key === "Escape") name.blur();
    });
    const sw = put(h("label", "switch"), put(h("span", `settle${c.settled ? " yes" : ""}`), "✓"), "Settled");
    sw.title = c.settled ? "The scene is final; click to reopen it" : "Click to mark the scene as final";
    sw.addEventListener("click", () => void this.settle(e, c, !c.settled));
    const kind = h("div", `kind${c.modules.length ? "" : " std"}`);
    if (c.modules.length > 0) kind.innerHTML = `<b>Programmatic scene</b>: runs custom animation code (${c.modules.map((m) => MODULE_NAMES[m]).join(", ")}). Its settings are in the Parameters tab.`;
    else kind.innerHTML = "<b>Standard scene</b>: built only from the regular story instructions (hydra, cuts, highlights, text).";
    this.pane.append(put(h("div", "scene-head"), name, sw), kind);
    if (preview) this.pane.append(h("div", "notice", `Playing the proposal “${preview.proposal.name}”. Its text shows here and cannot be edited; “Back to current” returns to the story file.`));

    if (!preview && app.changed(e, c)) {
      const box = h("div", "changes");
      const diff = h("div", "diff");
      diff.innerHTML = diffHtml(wordDiff(app.seen[app.sceneKey(e, c)] ?? "", app.savedText(e.id, c.id) ?? ""));
      put(box, put(h("div", "changes-head"), h("span", "", "Changed since last viewed"), button("Mark seen", () => (app.markSeen(e, c), app.render()))), diff);
      this.pane.append(box);
    }

    const key = app.sceneKey(e, c);
    for (const [k, d] of this.drafts.detached(app.analysis, e.id, (entry, text) => this.textCount(entry, text) > 0)) this.pane.append(detachedBox(this.drafts, k, d, () => (app.renderTop(), this.render(true))));
    this.pane.append(noteField(app, key, "Note on this scene"));

    if (this.source === key && !preview) return this.renderSource(e, c);
    if (c.steps.length === 0) this.pane.append(h("div", "hint", "This scene has no step of its own; its heading does not follow a pause. Use “Edit story-file text”."));
    c.steps.forEach((s, k) => this.pane.append(this.stepCard(e, c, s, k, !!preview)));
    if (!preview) orphanNotes(app, this.pane, e, c, () => this.render(true));
    if (!preview) this.pane.append(put(h("div", "row"), h("span", "grow"), button("Edit story-file text", () => this.openSource(c), "", "Edit this scene as written in the story file, with its instructions")));
  }

  private stepCard(e: EntryInfo, c: SceneInfo, s: StepInfo, k: number, locked: boolean): HTMLElement {
    const app = this.app;
    const card = h("section", "step");
    this.cards.set(s.index, card);
    const no = `${e.scenes.indexOf(c) + 1}.${k + 1}`;
    const ref = `${e.title} ${no}`;
    const key = app.sceneKey(e, c);
    const noteKey = `${key}@${anchorOf(s)}`;
    const noteRef = { key: noteKey };
    const stepNote = app.note(noteKey);
    const head = put(
      h("div", "step-head"),
      button(no, () => app.go(e.id, s.index), "step-ref", `Play from ${ref}`),
      ...s.modules.map((m) => h("span", "tag prog", `◆ ${MODULE_NAMES[m]}`)),
      h("span", "grow"),
      !locked && button(ICON.note, () => (this.openNotes.has(noteKey) ? this.openNotes.delete(noteKey) : this.openNotes.add(noteKey), this.render(true)), stepNote ? "quiet on" : "quiet", "Note on this step"),
      button(ICON.play, () => app.go(e.id, s.index), "quiet", `Play from ${ref}`),
    );
    card.append(head);
    let chips: HTMLElement | null = null;
    s.items.forEach((item, i) => {
      const id = `${e.id}/${s.index}/${i}`;
      if (item.kind === "directive") {
        chips ??= h("div", "chips");
        chips.append(this.chip(e, id, item, locked));
        return;
      }
      if (chips) card.append(chips);
      chips = null;
      card.append(this.textField(e, c, id, item, locked, noteRef));
    });
    if (chips) card.append(chips);
    if (!locked && (stepNote || this.openNotes.has(noteKey))) card.append(noteField(app, noteRef, `Note on step ${ref}`, no));
    return card;
  }

  /** Returns an item's current line range, or null while its file does not parse. */
  private range(e: EntryInfo, id: string): [number, number] | null {
    if (this.app.broken.includes(e.file)) return null;
    const item = this.itemAt(id);
    return item ? [item.lines[0], item.lines[1]] : null;
  }

  /** Counts the text items of an entry that show a text. */
  private textCount(entry: string, text: string): number {
    const steps = this.app.analysis.entries.find((x) => x.id === entry)?.scenes.flatMap((c) => c.steps) ?? [];
    return steps.reduce((n, s) => n + s.items.filter((i) => i.kind === "text" && shown(i) === text).length, 0);
  }

  /** Finds a field's paragraph by its text: under its key, else the entry's only match. */
  private locate(e: EntryInfo, id: string, held: string): string | null {
    const at = this.itemAt(id);
    if (at && shown(at) === held) return id;
    const found: string[] = [];
    for (const s of this.app.analysis.entries.find((x) => x.id === e.id)?.scenes.flatMap((c) => c.steps) ?? []) s.items.forEach((item, i) => item.kind === "text" && shown(item) === held && found.push(`${e.id}/${s.index}/${i}`));
    return found.length === 1 ? found[0]! : null;
  }

  /** Returns the item a field key `entry/step/item` names in the current analysis. */
  private itemAt(id: string): Item | undefined {
    const [entry, step, i] = id.split("/");
    return this.app.analysis.entries
      .find((x) => x.id === entry)
      ?.scenes.flatMap((c) => c.steps)
      .find((s) => s.index === Number(step))?.items[Number(i)];
  }

  private textField(e: EntryInfo, c: SceneInfo, key: string, item: Item, locked: boolean, noteRef: { key: string }): HTMLElement {
    const app = this.app;
    const mine = this.drafts.field(key, item, e.id, this.textCount(e.id, shown(item)) === 1);
    let draftId = mine?.[0] ?? null;
    const draft = mine?.[1];
    const t = Object.assign(h("textarea", "text-field"), { value: draft?.typed ?? shown(item), rows: 1, spellcheck: true, readOnly: locked });
    const token = ++this.tokens;
    let id = key;
    let held = shown(item);
    let anchor = noteRef.key.slice(app.sceneKey(e, c).length + 1);
    t.dataset["key"] = id;
    const note = h("div", "error");
    const show = (reason: "structure" | "blocked" | null, error = ""): void => {
      note.replaceChildren(reason === "structure" ? REFUSED : reason === "blocked" ? BLOCKED : error);
      note.hidden = !reason && !error;
      if (reason === "structure") note.append(" ", button("Edit as story-file text", () => this.moveToSource(e, c, id, t.value, draftId), "", "Open the scene's story-file text with this paragraph as typed"));
      if (reason === "blocked") note.append(" ", button("Apply", () => t.dispatchEvent(new Event("input")), "", "Apply the text once the other error is fixed"));
    };
    show(draft?.reason ?? null);
    const hold = (reason: "structure" | "blocked"): void => {
      const was = draftId ? this.drafts.fields.get(draftId) : undefined;
      const kept = was && was.original === held ? was : { field: id, entry: e.id, scene: app.sceneKey(e, c), title: `${e.title} ${e.scenes.indexOf(c) + 1}`, original: held, typed: "", reason };
      draftId = this.drafts.keep({ ...kept, typed: t.value, reason }, was && was.original === held ? draftId : null);
      app.renderTop();
      show(reason);
    };
    t.addEventListener("input", () => {
      fit(t);
      const lines = t.value.split("\n").map((l) => l.trimEnd());
      if (lines.some((l) => STRUCTURE.test(l))) return hold("structure");
      const mine = app.broken.includes(e.file) && this.breaker?.token === token;
      const found = mine ? id : this.locate(e, id, held);
      const range = mine ? this.breaker!.range : found && this.range(e, found);
      if (!found || !range) return hold("blocked");
      if (draftId) this.drafts.fields.delete(draftId);
      draftId = null;
      id = t.dataset["key"] = found;
      this.typed = true;
      app.edit(e.file, splice(app.work[e.file] ?? "", range, lines), id);
      this.typed = false;
      held = lines.map((l) => l.trim()).join("\n");
      const after = this.anchorAt(e, id);
      if (after && after !== anchor) {
        app.moveNote(`${app.sceneKey(e, c)}@${anchor}`, `${app.sceneKey(e, c)}@${after}`, true);
        noteRef.key = `${app.sceneKey(e, c)}@${after}`;
        anchor = after;
      }
      const broken = app.broken.includes(e.file);
      this.breaker = broken ? { token, range: [range[0], range[0] + lines.length] } : null;
      show(null, broken ? `Not shown in the preview yet: ${app.analysis.errors.map(readable).join("; ")}` : "");
      app.renderTop();
    });
    requestAnimationFrame(() => fit(t));
    return put(h("div", "field"), t, note);
  }

  /** Returns the note anchor of a field's step in the current analysis, or null. */
  private anchorAt(e: EntryInfo, id: string): string | null {
    if (this.app.broken.includes(e.file)) return null;
    const step = Number(id.split("/")[1]);
    const s = this.app.analysis.entries.find((x) => x.id === e.id)?.scenes.flatMap((x) => x.steps).find((x) => x.index === step);
    return s ? anchorOf(s) : null;
  }

  /** Opens the scene's story-file text with a field's paragraph replaced by text the field refused. */
  private moveToSource(e: EntryInfo, c: SceneInfo, id: string, typed: string, draftId: string | null): void {
    const range = this.range(e, id);
    if (!range) return toast("Fix the error in the story text first");
    const text = this.app.sceneText(e, c);
    const lines = text.split("\n");
    lines.splice(range[0] - c.lines[0], range[1] - range[0], ...typed.split("\n"));
    const key = this.app.sceneKey(e, c);
    if (this.drafts.sources.has(key)) return toast("Apply or cancel the open story-file text first");
    this.drafts.sources.set(key, { entry: e.id, scene: key, title: `${e.title} ${e.scenes.indexOf(c) + 1}`, opened: text, text: lines.join("\n") });
    if (draftId) this.drafts.fields.delete(draftId);
    this.source = key;
    this.render(true);
  }

  private chip(e: EntryInfo, id: string, item: Item, locked: boolean): HTMLElement {
    const plain = item.source.slice(1, -1);
    const chip = h("span", `chip${item.module ? " prog" : ""}`, plain);
    chip.title = item.module ? `Programmatic: ${MODULE_NAMES[item.module]}${locked ? "" : " · click to edit"}` : locked ? "" : "Click to edit";
    if (locked) return chip;
    chip.addEventListener("click", () => {
      if (chip.querySelector("input")) return;
      const input = Object.assign(h("input"), { value: plain });
      input.style.width = `${Math.max(8, plain.length + 2)}ch`;
      chip.replaceChildren(input);
      input.focus();
      const close = (): void => {
        chip.classList.remove("bad");
        chip.replaceChildren(plain);
      };
      let done = false;
      /** Applies the instruction once; false when it would break the story text. */
      const commit = (): boolean => {
        const v = input.value.trim();
        if (done || v === plain) return true;
        const at = this.itemAt(id);
        const range = at?.source === item.source ? this.range(e, id) : null;
        if (!range) {
          done = true;
          toast("The instruction moved in the story text; open it again");
          return true;
        }
        const text = splice(this.app.work[e.file] ?? "", range, v ? [`[${v}]`] : []);
        const errors = this.app.errorsOf(e.file, text);
        if (errors.length > 0) {
          chip.classList.add("bad");
          toast(readable(errors[0]!));
          return false;
        }
        done = true;
        this.app.edit(e.file, text);
        return true;
      };
      input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && commit()) input.blur();
        if (ev.key === "Escape") {
          input.value = plain;
          input.blur();
        }
      });
      input.addEventListener("blur", () => {
        if (!commit()) toast("The instruction was not changed");
        close();
      });
    });
    return chip;
  }

  private openSource(c: SceneInfo): void {
    const p = this.app.place();
    if (!p) return;
    const key = this.app.sceneKey(p.entry, c);
    const text = this.app.sceneText(p.entry, c);
    if (!this.drafts.sources.has(key)) this.drafts.sources.set(key, { entry: p.entry.id, scene: key, title: `${p.entry.title} ${p.entry.scenes.indexOf(c) + 1}`, opened: text, text });
    this.source = key;
    this.render(true);
  }

  private renderSource(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    const key = app.sceneKey(e, c);
    const draft = this.drafts.sources.get(key)!;
    const t = Object.assign(h("textarea", "source"), { value: draft.text, spellcheck: false });
    t.dataset["key"] = "source";
    t.addEventListener("input", () => (draft.text = t.value));
    const note = h("div", "error");
    note.hidden = true;
    const say = (text: string): void => {
      note.hidden = false;
      note.textContent = text;
    };
    const close = (): void => {
      this.drafts.sources.delete(key);
      this.source = null;
    };
    const apply = (): void => {
      const scene = app.analysis.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      if (!scene || app.broken.includes(e.file)) return say("The scene cannot be found in the current text; fix other errors first.");
      if (app.sceneText(e, scene) !== draft.opened && !confirm("The scene changed in the story file while it was open here. Replace it with this text anyway?")) return;
      const text = splice(app.work[e.file] ?? "", scene.lines, [...t.value.replace(/\s+$/, "").split("\n"), ""]);
      const errors = app.errorsOf(e.file, text);
      if (errors.length > 0) return say(errors.map(readable).join("\n"));
      close();
      app.edit(e.file, text);
      app.seek();
    };
    const cancel = (): void => {
      if (draft.text !== draft.opened && !confirm("Discard the text typed here?")) return;
      close();
      this.render(true);
    };
    this.pane.append(
      h("div", "hint", "The scene as written in the story file. The format is described in docs/game/story.md."),
      t,
      note,
      put(h("div", "row"), h("span", "grow"), button("Cancel", cancel), button("Apply", apply, "primary", "Apply to the preview; Save writes it to the file")),
    );
    requestAnimationFrame(() => fit(t));
  }

  private async rename(e: EntryInfo, c: SceneInfo, title: string, input: HTMLInputElement): Promise<void> {
    const app = this.app;
    const j = e.scenes.indexOf(c);
    const restore = (): void => void (input.value = c.title);
    if (!title || title === c.title || !app.api || app.broken.includes(e.file)) return restore();
    const candidate = app.api.analyze({ ...app.work, [e.file]: rename(app.work[e.file] ?? "", c.lines[0], title, c.implicit) }).entries.find((x) => x.id === e.id);
    const renamed = candidate?.scenes[j];
    if (!candidate || !renamed || candidate.scenes.some((x, i) => i !== j && x.id !== e.scenes[i]?.id)) {
      restore();
      return toast(`Another scene of ${e.title} already has that name`);
    }
    const old = app.sceneKey(e, c);
    const result = await app.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? rename(text, scene.lines[0], title, scene.implicit) : null;
    });
    if (result === "refused") return restore();
    if (result === "unsaved") toast("Renamed in the editor; Save keeps the name");
    app.moveScene(old, app.sceneKey(e, renamed));
    await app.moveProposals(e.id, c.id, renamed.id);
    const now = app.analysis.entries.find((x) => x.id === e.id)?.scenes[j];
    if (now) app.markSeen(e, now);
    app.render();
  }
}
