import type { EntryInfo, Item, Lines, SceneInfo, StepInfo } from "./bridge";
import { ICON, ago, button, fit, h, put, toast } from "./dom";
import type { App } from "./main";
import { comparable, diffHtml, rename, settle, slice, splice, wordDiff } from "./text";
import { GROUPS, type Knob, type KnobGroup, MODULE_NAMES } from "./tunables";

type Tab = "text" | "params" | "proposals";
const TABS: readonly [Tab, string][] = [
  ["text", "Text"],
  ["params", "Parameters"],
  ["proposals", "Proposals"],
];

/** Side panel: the scene's text and notes, programmatic parameters, and proposals. */
export class Inspector {
  readonly root = h("aside", "side");
  private readonly tabBar = h("div", "tabs");
  private readonly pane = h("div", "pane");
  tab: Tab;
  private source = false;
  /** Whether a rebuild waits until the reader leaves a field. */
  private pending = false;
  private shown = "";
  private readonly cards = new Map<number, HTMLElement>();
  private readonly openNotes = new Set<string>();

  constructor(
    private readonly app: App,
    tab: string,
  ) {
    this.tab = TABS.some(([t]) => t === tab) ? (tab as Tab) : "text";
    this.root.append(this.tabBar, this.pane);
    this.pane.addEventListener("focusout", () =>
      setTimeout(() => {
        if (this.pending && !this.typing()) this.render(true);
      }),
    );
  }

  private typing(): boolean {
    const a = document.activeElement;
    return !!a && this.pane.contains(a) && (a.tagName === "TEXTAREA" || a.tagName === "INPUT");
  }

  render(full: boolean): void {
    const p = this.app.place();
    const key = p ? `${p.entry.id}/${p.scene.id}/${this.tab}` : "";
    if (key !== this.shown) {
      this.source = false;
      full = true;
    }
    if (full && this.typing() && key === this.shown) {
      this.pending = true;
      return this.highlight();
    }
    if (!full) return this.highlight();
    this.pending = false;
    this.shown = key;
    const scroll = this.pane.scrollTop;
    this.renderTabs();
    this.pane.replaceChildren();
    this.cards.clear();
    if (!p) return void this.pane.append(h("div", "hint", "No story entries found."));
    if (this.tab === "text") this.renderText(p.entry, p.scene);
    else if (this.tab === "params") this.renderParams(p.scene);
    else this.renderProposals(p.entry, p.scene);
    this.pane.scrollTop = scroll;
    requestAnimationFrame(() => this.highlight(true));
  }

  private renderTabs(): void {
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

  /** Marks the current step and keeps it in view. */
  private highlight(force = false): void {
    const step = this.app.pos.step;
    let cur: HTMLElement | null = null;
    for (const [i, card] of this.cards) {
      card.classList.toggle("cur", i === step);
      if (i === step) cur = card;
    }
    if (cur && (force || !this.typing())) cur.scrollIntoView({ block: "nearest", behavior: force ? "auto" : "smooth" });
  }

  async settle(e: EntryInfo, c: SceneInfo, on: boolean): Promise<void> {
    const ok = await this.app.applyBoth(e.file, (text, a) => {
      const scene = a.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      return scene ? settle(text, scene.lines[0], scene.title, on, scene.implicit) : null;
    });
    toast(ok ? (on ? `“${c.title}” settled` : `“${c.title}” reopened`) : "Marked in the editor; Save keeps it");
  }

  private renderText(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    for (const err of app.analysis.errors) this.pane.append(h("div", "error", err));
    const name = Object.assign(h("input", "scene-name"), { type: "text", value: c.title, title: "Scene name" });
    name.addEventListener("change", () => this.rename(e, c, name.value.trim()));
    name.addEventListener("keydown", (ev) => ev.key === "Enter" && name.blur());
    const sw = put(h("label", "switch"), put(h("span", `settle${c.settled ? " yes" : ""}`), "✓"), c.settled ? "Settled" : "Open");
    sw.title = c.settled ? "Click to reopen the scene" : "Click to mark the scene settled";
    sw.addEventListener("click", () => void this.settle(e, c, !c.settled));
    const kind = h("div", `kind${c.modules.length ? "" : " std"}`);
    if (c.modules.length > 0) kind.innerHTML = `Programmatic: <b>${c.modules.map((m) => MODULE_NAMES[m]).join(", ")}</b>. Its parameters are in the Parameters tab.`;
    else kind.innerHTML = "<b>Standard</b>: only standard story-file instructions over the game's hydra.";
    this.pane.append(put(h("div", "scene-head"), name, sw), kind);

    if (app.changed(e, c)) {
      const box = h("div", "changes");
      const diff = h("div", "diff");
      diff.innerHTML = diffHtml(wordDiff(app.seen[app.sceneKey(e, c)] ?? "", comparable(app.sceneText(e, c))));
      put(box, put(h("div", "changes-head"), h("span", "", "Changed since last viewed"), button("Mark seen", () => (app.markSeen(e, c), app.render()))), diff);
      this.pane.append(box);
    }

    const key = app.sceneKey(e, c);
    const note = this.noteField(app.notes[key]?.text ?? "", "Note on this scene", (v) => {
      (app.notes[key] ??= {}).text = v;
      app.saveNotes();
    });
    this.pane.append(note);

    if (this.source) return this.renderSource(e, c);
    c.steps.forEach((s, k) => this.pane.append(this.stepCard(e, c, s, k)));
    this.pane.append(put(h("div", "row"), h("span", "grow"), button("Edit story-file text", () => ((this.source = true), this.render(true)), "", "Edit this scene as written in the story file")));
  }

  private noteField(value: string, placeholder: string, save: (v: string) => void): HTMLTextAreaElement {
    const t = Object.assign(h("textarea", "note"), { value, placeholder, rows: 1 });
    t.addEventListener("input", () => {
      fit(t);
      save(t.value);
    });
    requestAnimationFrame(() => fit(t));
    return t;
  }

  private stepCard(e: EntryInfo, c: SceneInfo, s: StepInfo, k: number): HTMLElement {
    const app = this.app;
    const card = h("section", "step");
    this.cards.set(s.index, card);
    const ref = `${e.title} ${e.scenes.indexOf(c) + 1}.${k + 1}`;
    const key = app.sceneKey(e, c);
    const stepNote = app.notes[key]?.steps?.[String(k + 1)];
    const noteKey = `${key}/${k + 1}`;
    const head = put(
      h("div", "step-head"),
      button(`${e.scenes.indexOf(c) + 1}.${k + 1}`, () => app.go(e.id, s.index), "step-ref", `Play from ${ref}`),
      ...s.modules.map((m) => h("span", "tag prog", `◆ ${MODULE_NAMES[m]}`)),
      h("span", "grow"),
      button(ICON.note, () => (this.openNotes.has(noteKey) ? this.openNotes.delete(noteKey) : this.openNotes.add(noteKey), this.render(true)), stepNote?.text ? "quiet on" : "quiet", "Note on this step"),
      button(ICON.play, () => app.go(e.id, s.index), "quiet", `Play from ${ref}`),
    );
    card.append(head);
    let chips: HTMLElement | null = null;
    for (const item of s.items) {
      if (item.kind === "directive") {
        chips ??= h("div", "chips");
        chips.append(this.chip(e, item));
        continue;
      }
      if (chips) card.append(chips);
      chips = null;
      card.append(this.textField(e, item));
    }
    if (chips) card.append(chips);
    if (stepNote?.text || this.openNotes.has(noteKey)) {
      const anchor = s.items.find((i) => i.kind === "text")?.source.slice(0, 48) ?? "";
      card.append(
        this.noteField(stepNote?.text ?? "", `Note on step ${ref}`, (v) => {
          const n = (app.notes[key] ??= {});
          n.steps ??= {};
          if (v) n.steps[String(k + 1)] = { text: v, anchor };
          else delete n.steps[String(k + 1)];
          app.saveNotes();
        }),
      );
    }
    return card;
  }

  private textField(e: EntryInfo, item: Item): HTMLTextAreaElement {
    const t = Object.assign(h("textarea", "text-field"), { value: item.source.split("\n").map((l) => l.trim()).join("\n"), rows: 1, spellcheck: true });
    let range: [number, number] = [item.lines[0], item.lines[1]];
    t.addEventListener("input", () => {
      fit(t);
      const put = t.value.replace(/\n\s*\n+/g, "\n").split("\n");
      const text = splice(this.app.work[e.file] ?? "", range, put);
      range = [range[0], range[0] + put.length];
      this.app.edit(e.file, text);
    });
    requestAnimationFrame(() => fit(t));
    return t;
  }

  private chip(e: EntryInfo, item: Item): HTMLElement {
    const chip = h("span", `chip${item.module ? " prog" : ""}`, item.source.slice(1, -1));
    chip.title = item.module ? `Programmatic: ${MODULE_NAMES[item.module]} · click to edit` : "Click to edit";
    chip.addEventListener("click", () => {
      if (chip.querySelector("input")) return;
      const input = Object.assign(h("input"), { value: item.source.slice(1, -1) });
      input.style.width = `${Math.max(8, input.value.length + 2)}ch`;
      chip.replaceChildren(input);
      input.focus();
      const commit = (): void => {
        const v = input.value.trim();
        if (v === item.source.slice(1, -1)) return void this.render(true);
        this.app.edit(e.file, splice(this.app.work[e.file] ?? "", item.lines as Lines, v ? [`[${v}]`] : []));
        this.render(true);
      };
      input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") input.blur();
        if (ev.key === "Escape") {
          input.value = item.source.slice(1, -1);
          input.blur();
        }
        ev.stopPropagation();
      });
      input.addEventListener("blur", commit, { once: true });
    });
    return chip;
  }

  private renderSource(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    const t = Object.assign(h("textarea", "source"), { value: app.sceneText(e, c), spellcheck: false });
    const lines = c.lines;
    const apply = (): void => {
      const body = t.value.replace(/\s+$/, "").split("\n");
      this.source = false;
      app.edit(e.file, splice(app.work[e.file] ?? "", lines, [...body, ""]));
      app.seek();
    };
    this.pane.append(
      h("div", "hint", "The scene as written in the story file. The format is described in docs/game/story.md."),
      t,
      put(h("div", "row"), h("span", "grow"), button("Cancel", () => ((this.source = false), this.render(true))), button("Apply", apply, "primary", "Apply to the preview; Save writes it to the file")),
    );
    requestAnimationFrame(() => fit(t));
  }

  private rename(e: EntryInfo, c: SceneInfo, title: string): void {
    if (!title || title === c.title) return;
    const app = this.app;
    const old = app.sceneKey(e, c);
    app.edit(e.file, rename(app.work[e.file] ?? "", c.lines[0], title, c.implicit));
    const now = app.place();
    if (!now) return;
    const fresh = app.sceneKey(now.entry, now.scene);
    if (fresh === old) return;
    if (app.notes[old]) {
      app.notes[fresh] = app.notes[old]!;
      delete app.notes[old];
      app.saveNotes();
    }
    if (app.seen[old] !== undefined) delete app.seen[old];
    app.markSeen(now.entry, now.scene);
  }

  private renderParams(c: SceneInfo): void {
    const app = this.app;
    const here = GROUPS.filter((g) => g.modules.some((m) => c.modules.includes(m)));
    const other = GROUPS.filter((g) => g.modules.length > 0 && !here.includes(g));
    const all = GROUPS.filter((g) => g.modules.length === 0);
    this.pane.append(h("div", "hint", here.length > 0 ? "Changes apply live; releasing a slider replays the step. Save writes them into the game." : "This scene is standard: it has no parameters of its own."));
    for (const g of here) this.pane.append(this.group(g, true));
    if (other.length > 0) {
      const box = put(h("details", "group"), h("summary", "", "Other programmatic parts"));
      for (const g of other) box.append(this.group(g, false));
      this.pane.append(box);
    }
    for (const g of all) {
      const box = put(h("details", "group"), h("summary", "", g.title), h("div", "warn", "These change every scene, settled ones included."));
      for (const knob of g.knobs) box.append(this.knob(knob));
      this.pane.append(box);
    }
    if (app.tuneChanges().length > 0) this.pane.append(put(h("div", "row"), h("span", "grow"), button("Reset all to saved", () => this.resetAll()), button("Save", () => void app.save(), "primary")));
  }

  private group(g: KnobGroup, open: boolean): HTMLElement {
    const users: string[] = [];
    const settled: string[] = [];
    for (const e of this.app.analysis.entries) {
      e.scenes.forEach((c, j) => {
        if (!g.modules.some((m) => c.modules.includes(m))) return;
        users.push(`${e.title} ${j + 1}`);
        if (c.settled) settled.push(`${e.title} ${j + 1}`);
      });
    }
    const box = put(h("section", "group"), put(h("h3"), g.title, h("span", "hint", users.length > 0 ? `used in ${users.join(", ")}` : "unused")));
    if (settled.length > 0) box.append(h("div", "warn", `Also changes settled scenes: ${settled.join(", ")}.`));
    if (open) for (const knob of g.knobs) box.append(this.knob(knob));
    else {
      const more = put(h("details"), h("summary", "", "Show parameters"));
      for (const knob of g.knobs) more.append(this.knob(knob));
      box.append(more);
    }
    return box;
  }

  private knob(k: Knob): HTMLElement {
    const app = this.app;
    const saved = app.savedTune[k.object]?.[k.key];
    const value = app.workTune[k.object]?.[k.key] ?? saved ?? k.min;
    const row = h("div", "knob");
    const label = h("label", "", k.unit ? `${k.label} (${k.unit})` : k.label);
    label.title = `${k.object}.${k.key} · saved ${saved}`;
    const range = Object.assign(h("input"), { type: "range", min: String(Math.min(k.min, value)), max: String(Math.max(k.max, value)), step: String(k.step), value: String(value) });
    const num = Object.assign(h("input"), { type: "number", step: String(k.step), value: String(value) });
    const reset = button("↺", () => set(saved ?? value, true), "reset", `Back to the saved ${saved}`);
    const mark = (v: number): void => {
      const changed = v !== saved;
      row.classList.toggle("changed", changed);
      reset.style.visibility = changed ? "visible" : "hidden";
    };
    const set = (v: number, replay: boolean): void => {
      if (!Number.isFinite(v)) return;
      range.value = num.value = String(v);
      app.tune(k.object, k.key, v);
      mark(v);
      if (replay) app.replay();
      this.renderTabs();
    };
    range.addEventListener("input", () => set(Number(range.value), false));
    range.addEventListener("change", () => set(Number(range.value), true));
    num.addEventListener("change", () => set(Number(num.value), true));
    mark(value);
    put(row, label, range, num, reset);
    return row;
  }

  private resetAll(): void {
    for (const c of this.app.tuneChanges()) this.app.tune(c.object, c.key, this.app.savedTune[c.object]![c.key]!);
    this.app.replay();
    this.render(true);
  }

  private renderProposals(e: EntryInfo, c: SceneInfo): void {
    const app = this.app;
    const list = app.proposals.filter((x) => x.entry === e.id && x.scene === c.id);
    if (list.length === 0) {
      this.pane.append(h("div", "hint", "No proposals for this scene. Alternative versions prepared on request appear here at once."));
    }
    const current = comparable(app.sceneText(e, c));
    for (const p of list) {
      const playing = app.preview?.proposal === p;
      const diff = h("div", "diff");
      const body = p.text.startsWith("### ") ? p.text : `${slice(app.sceneText(e, c), [0, 1])}\n${p.text}`;
      diff.innerHTML = diffHtml(wordDiff(current, comparable(body)));
      this.pane.append(
        put(
          h("section", "proposal"),
          put(h("div", "row"), h("b", "grow", p.name), h("span", "hint", ago(p.time))),
          diff,
          put(
            h("div", "row"),
            playing ? button("Back to current", () => app.endPreview()) : button(`${ICON.play} Play`, () => app.startPreview(p), "", "Play this version in the preview"),
            h("span", "grow"),
            button("Dismiss", () => void app.dismiss(p), "quiet", "Archive this proposal"),
            button("Adopt", () => void app.adopt(p), "primary", "Write this version into the story file"),
          ),
        ),
      );
    }
    const others = app.proposals.filter((x) => !(x.entry === e.id && x.scene === c.id));
    if (others.length > 0) {
      this.pane.append(h("div", "hint", "Proposals for other scenes:"));
      for (const p of others) {
        const entry = app.analysis.entries.find((x) => x.id === p.entry);
        const scene = entry?.scenes.find((x) => x.id === p.scene);
        const j = entry && scene ? entry.scenes.indexOf(scene) + 1 : 0;
        this.pane.append(put(h("div", "row"), h("span", "grow", `${entry?.title ?? p.entry} ${j || "?"} · ${scene?.title ?? p.scene} · ${p.name}`), button("Open", () => scene?.steps[0] && app.go(p.entry, scene.steps[0].index))));
      }
    }
  }
}
