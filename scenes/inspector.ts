import type { EntryInfo, Item, SceneInfo, StepInfo } from "./bridge";
import { ICON, button, fit, h, put, toast } from "./dom";
import type { App } from "./main";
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
const ANCHOR = 48;

/** Returns the first words of a step's text, which key its note. */
export const anchorOf = (s: StepInfo): string => s.items.find((i) => i.kind === "text")?.source.replace(/\s+/g, " ").trim().slice(0, ANCHOR) ?? `step ${s.index + 1}`;

/** Side panel: the scene's text and notes, programmatic parameters, and proposals. */
export class Inspector {
  readonly root = h("aside", "side");
  private readonly tabBar = h("div", "tabs");
  readonly pane = h("div", "pane");
  tab: Tab;
  /** Scene whose story-file text is open, keyed `entry/scene`. */
  private source: string | null = null;
  /** Story-file text of each scene as opened and as typed, until applied or cancelled. */
  private readonly drafts = new Map<string, { opened: string; text: string }>();
  private shown = "";
  private scrolled = "";
  /** Whether the next render comes from typing in a field of this panel. */
  private typed = false;
  /** Field whose text left its file unparsable, and that field's line range. */
  private breaker: { key: string; range: [number, number] } | null = null;
  private readonly cards = new Map<number, HTMLElement>();
  private readonly openNotes = new Set<string>();

  constructor(
    private readonly app: App,
    tab: string,
  ) {
    this.tab = TABS.some(([t]) => t === tab) ? (tab as Tab) : "text";
    this.root.append(this.tabBar, this.pane);
  }

  render(full: boolean): void {
    const p = this.app.place();
    const key = p ? `${p.entry.id}/${p.scene.id}/${this.tab}` : "";
    if (key !== this.shown && this.shown.endsWith(`/${this.tab}`) && this.typing()) return void this.pane.addEventListener("focusout", () => setTimeout(() => this.render(true)), { once: true });
    if (key !== this.shown) {
      this.source = p && this.drafts.has(this.app.sceneKey(p.entry, p.scene)) ? this.app.sceneKey(p.entry, p.scene) : null;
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

  /** Whether story-file text was typed and not yet applied. */
  drafting(): boolean {
    return [...this.drafts.values()].some((d) => d.text !== d.opened);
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
    const ok = await this.app.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? settle(text, scene.lines[0], scene.title, on, scene.implicit) : null;
    });
    toast(ok ? (on ? `“${c.title}” settled` : `“${c.title}” reopened`) : "Not saved; the mark waits for Save");
  }

  private renderText(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    const preview = app.preview;
    if (app.broken.length > 0) this.pane.append(h("div", "error", `The story text has an error, so the preview keeps the last valid version:\n${app.analysis.errors.map(readable).join("\n")}`));
    else for (const err of app.analysis.errors) this.pane.append(h("div", "error", readable(err)));
    const name = Object.assign(h("input", "scene-name"), { type: "text", value: c.title, title: "Scene name; a change saves at once", readOnly: !!preview });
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
    this.pane.append(this.noteField("note", key, "Note on this scene"));

    if (this.source === key && !preview) return this.renderSource(e, c);
    if (c.steps.length === 0) this.pane.append(h("div", "hint", "This scene has no step of its own; its heading does not follow a pause. Use “Edit story-file text”."));
    c.steps.forEach((s, k) => this.pane.append(this.stepCard(e, c, s, k, !!preview)));
    this.orphanNotes(e, c);
    if (!preview) this.pane.append(put(h("div", "row"), h("span", "grow"), button("Edit story-file text", () => this.openSource(c), "", "Edit this scene as written in the story file, with its instructions")));
  }

  private noteField(key: string, placeholder: string, step?: string): HTMLElement {
    const t = Object.assign(h("textarea", "note"), { value: this.app.note(key), placeholder, rows: 1 });
    t.dataset["key"] = key;
    const state = h("span", "note-state");
    t.addEventListener("input", () => {
      fit(t);
      state.textContent = "";
      this.app.setNote(key, t.value, step, () => {
        state.textContent = "Saved";
        this.app.render(false);
      });
    });
    requestAnimationFrame(() => fit(t));
    return put(h("div", "note-box"), t, state);
  }

  private stepCard(e: EntryInfo, c: SceneInfo, s: StepInfo, k: number, locked: boolean): HTMLElement {
    const app = this.app;
    const card = h("section", "step");
    this.cards.set(s.index, card);
    const no = `${e.scenes.indexOf(c) + 1}.${k + 1}`;
    const ref = `${e.title} ${no}`;
    const key = app.sceneKey(e, c);
    const noteKey = `${key}@${anchorOf(s)}`;
    const stepNote = app.note(noteKey);
    const head = put(
      h("div", "step-head"),
      button(no, () => app.go(e.id, s.index), "step-ref", `Play from ${ref}`),
      ...s.modules.map((m) => h("span", "tag prog", `◆ ${MODULE_NAMES[m]}`)),
      h("span", "grow"),
      button(ICON.note, () => (this.openNotes.has(noteKey) ? this.openNotes.delete(noteKey) : this.openNotes.add(noteKey), this.render(true)), stepNote ? "quiet on" : "quiet", "Note on this step"),
      button(ICON.play, () => app.go(e.id, s.index), "quiet", `Play from ${ref}`),
    );
    card.append(head);
    let chips: HTMLElement | null = null;
    s.items.forEach((item, i) => {
      const id = `${s.index}/${i}`;
      if (item.kind === "directive") {
        chips ??= h("div", "chips");
        chips.append(this.chip(e, id, item, locked));
        return;
      }
      if (chips) card.append(chips);
      chips = null;
      card.append(this.textField(e, id, item, locked));
    });
    if (chips) card.append(chips);
    if (stepNote || this.openNotes.has(noteKey)) card.append(this.noteField(noteKey, `Note on step ${ref}`, no));
    return card;
  }

  /** Shows step notes whose step text changed, so no note is lost. */
  private orphanNotes(e: EntryInfo, c: SceneInfo): void {
    const key = this.app.sceneKey(e, c);
    const live = new Set(c.steps.map(anchorOf));
    for (const [anchor, note] of this.app.stepNotes(key)) {
      if (live.has(anchor)) continue;
      const box = put(
        h("div", "orphan"),
        h("div", "hint", `Note on a step that changed (was ${note.step}, “${anchor}…”)`),
        h("div", "", note.text),
        put(
          h("div", "row"),
          h("span", "grow"),
          button("Delete note", () => {
            this.app.setNote(`${key}@${anchor}`, "");
            this.render(true);
          }),
        ),
      );
      this.pane.append(box);
    }
  }

  /** Returns an item's current line range, or null while its file does not parse. */
  private range(e: EntryInfo, id: string): [number, number] | null {
    if (this.app.broken.includes(e.file)) return this.breaker?.key === id ? this.breaker.range : null;
    const [step, i] = id.split("/").map(Number);
    const item = this.app.analysis.entries.find((x) => x.id === e.id)?.scenes.flatMap((c) => c.steps).find((s) => s.index === step)?.items[i!];
    return item ? [item.lines[0], item.lines[1]] : null;
  }

  private textField(e: EntryInfo, id: string, item: Item, locked: boolean): HTMLElement {
    const t = Object.assign(h("textarea", "text-field"), { value: item.source.split("\n").map((l) => l.trim()).join("\n"), rows: 1, spellcheck: true, readOnly: locked });
    t.dataset["key"] = id;
    const note = h("div", "error");
    note.hidden = true;
    t.addEventListener("input", () => {
      fit(t);
      const lines = t.value.split("\n").map((l) => l.trimEnd());
      const range = this.range(e, id);
      const show = (text: string): void => {
        note.textContent = text;
        note.hidden = text === "";
      };
      if (lines.some((l) => STRUCTURE.test(l))) return show("Blank lines, [instructions], and # headings change the steps; use “Edit story-file text” for them.");
      if (!range) return show("Another field has an error; fix it first.");
      const text = splice(this.app.work[e.file] ?? "", range, lines);
      this.typed = true;
      this.app.edit(e.file, text, id);
      this.typed = false;
      const broken = this.app.broken.includes(e.file);
      this.breaker = broken ? { key: id, range: [range[0], range[0] + lines.length] } : null;
      show(broken ? `Not shown in the preview yet: ${this.app.analysis.errors.map(readable).join("; ")}` : "");
    });
    requestAnimationFrame(() => fit(t));
    return put(h("div", "field"), t, note);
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
      /** Applies the instruction; false, with the error shown, when it would break the story text. */
      const commit = (): boolean => {
        const v = input.value.trim();
        const range = this.range(e, id);
        if (v === plain || !range) return true;
        const text = splice(this.app.work[e.file] ?? "", range, v ? [`[${v}]`] : []);
        const errors = this.app.errorsOf(e.file, text);
        if (errors.length > 0) {
          chip.classList.add("bad");
          toast(readable(errors[0]!));
          return false;
        }
        this.app.edit(e.file, text);
        return true;
      };
      input.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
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
    if (!this.drafts.has(key)) this.drafts.set(key, { opened: text, text });
    this.source = key;
    this.render(true);
  }

  private renderSource(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    const key = app.sceneKey(e, c);
    const draft = this.drafts.get(key)!;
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
      this.drafts.delete(key);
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
    const ok = await app.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? rename(text, scene.lines[0], title, scene.implicit) : null;
    });
    if (!ok) return restore();
    app.moveScene(old, app.sceneKey(e, renamed));
    const now = app.analysis.entries.find((x) => x.id === e.id)?.scenes[j];
    if (now) app.markSeen(e, now);
    app.render();
  }
}
