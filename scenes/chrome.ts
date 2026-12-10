import type { FileName, Version } from "./bridge";
import { ago, button, h, put, toast } from "./dom";
import type { App } from "./main";
import { server } from "./store";
import { comparable, slice } from "./text";
import { GROUPS, MODULE_NAMES, readTunables } from "./tunables";

/** Shows the step reference, the scene, and the save state in the top bar. */
export function renderTop(app: App, where: HTMLElement, saveState: HTMLElement): void {
  const p = app.place();
  where.replaceChildren();
  if (p) {
    const ref = h("span", "ref", app.ref(p));
    ref.title = "Copy the step reference";
    ref.addEventListener("click", () => {
      void navigator.clipboard?.writeText(app.ref(p));
      toast(`Copied “${app.ref(p)}”`);
    });
    const mods = p.scene.modules.map((m) => MODULE_NAMES[m]).join(", ");
    put(where, ref, h("span", "ref-scene", p.scene.title), mods ? h("span", "tag prog", `◆ ${mods}`) : h("span", "tag", "standard"), p.scene.settled ? h("span", "tag", "✓ settled") : null);
  }
  saveState.replaceChildren();
  const conflicts = [...app.conflict].map(([f, both]) => {
    const text = `${f}: an outside edit also changed ${[...both].join(", ")}`;
    return put(Object.assign(h("span", "dirty", text), { title: text }), button("Load it", () => app.takeDisk(f), "", "Drop the edits here and load the disk version"));
  });
  if (app.dirty()) put(saveState, ...conflicts, h("span", "dirty", "Unsaved changes"), button("Save", () => void app.save(), "primary", "Save to the story files (Ctrl+S)"));
  else put(saveState, ...conflicts, h("span", "saved", "Saved"));
}

/** Lists each entry and its scenes with their marks, and the legend. */
export function renderList(app: App, list: HTMLElement): void {
  const view = app.view();
  const p = app.place();
  list.replaceChildren();
  for (const e of view.entries) {
    const head = put(h("div", "entry-head"), e.title, h("span", "entry-short", e.title.slice(0, 3)));
    if (e.file === "story.local.md") put(head, h("span", "tag", "local"));
    if (e.draft) put(head, h("span", "tag", "draft"));
    list.append(head);
    e.scenes.forEach((c, j) => {
      const row = h("div", "scene-row");
      if (p && p.entry.id === e.id && p.scene.id === c.id) row.classList.add("cur");
      if (c.settled) row.classList.add("settled");
      if (c.modules.length > 0) row.classList.add("prog");
      const tick = button("✓", () => void app.inspector.settle(e, c, !c.settled), `settle${c.settled ? " yes" : ""}`, c.settled ? "Settled; click to reopen" : "Open; click to mark settled");
      const marks = h("span", "scene-marks");
      if (app.changed(e, c)) put(marks, Object.assign(h("span", "dot"), { title: "Changed since last viewed" }));
      if (app.note(app.sceneKey(e, c)) || app.stepNotes(app.sceneKey(e, c)).length > 0) put(marks, Object.assign(h("span", "", "✎"), { title: "Has notes" }));
      const props = app.proposals.filter((x) => x.entry === e.id && x.scene === c.id).length;
      if (props > 0) put(marks, Object.assign(h("span", "count-badge", String(props)), { title: `${props} proposal${props > 1 ? "s" : ""} for this scene` }));
      if (c.modules.length > 0) put(marks, Object.assign(h("span", "mark-prog", "◆"), { title: `Programmatic: ${c.modules.map((m) => MODULE_NAMES[m]).join(", ")}` }));
      put(row, tick, h("span", "scene-no", String(j + 1)), h("span", "scene-title", c.title), marks);
      row.title = `${c.title} · ${c.steps.length} step${c.steps.length === 1 ? "" : "s"}`;
      row.addEventListener("click", () => c.steps[0] && app.go(e.id, c.steps[0].index));
      list.append(row);
    });
  }
  const at = p ? `${p.entry.id}/${p.scene.id}` : "";
  if (list.dataset["at"] !== at) requestAnimationFrame(() => list.querySelector(".cur")?.scrollIntoView({ block: "nearest" }));
  list.dataset["at"] = at;
  const legend = put(
    h("div", "legend"),
    put(h("div"), h("b", "", "◆ Programmatic"), " scenes run bespoke animation code with parameters to tune."),
    put(h("div"), h("b", "", "Standard"), " scenes use only the story file's standard instructions over the game's hydra."),
    put(h("div"), h("b", "", "✓ Settled"), " scenes are final; open scenes may change."),
    put(h("div"), h("b", "", "● Blue dot"), ": changed since last viewed; ", h("b", "", "✎"), ": has notes; a blue number counts proposals."),
  );
  list.append(legend);
}

/** Shows one segment per step of the entry, scenes apart. */
export function renderStrip(app: App, strip: HTMLElement, count: HTMLElement): void {
  const p = app.place();
  strip.replaceChildren();
  if (!p) return;
  for (const [j, c] of p.entry.scenes.entries()) {
    for (const [k, s] of c.steps.entries()) {
      const seg = h("button", "seg");
      if (s.index < app.pos.step) seg.classList.add("past");
      if (s.index === p.step.index) seg.classList.add("cur");
      if (s.modules.length > 0) seg.classList.add("prog");
      if (k === 0 && j > 0) seg.classList.add("scene-start");
      const first = s.items.find((i) => i.kind === "text")?.source.replace(/\s+/g, " ").slice(0, 60) ?? "";
      seg.title = `${p.entry.title} ${j + 1}.${k + 1} · ${c.title}${first ? `\n${first}…` : ""}`;
      seg.addEventListener("click", () => app.go(p.entry.id, s.index));
      strip.append(seg);
    }
  }
  count.textContent = `${p.sceneNo}.${p.stepNo}`;
}

/** Shows the proposal banner while one plays and the end banner. */
export function renderBanners(app: App, banner: HTMLElement, endBanner: HTMLElement): void {
  const pv = app.preview;
  banner.hidden = !pv;
  if (pv) {
    banner.replaceChildren(
      h("span", "", `Proposal “${pv.proposal.name}”`),
      button("Adopt", () => void app.adopt(pv.proposal), "primary", "Write this version into the story file"),
      button("Back to current", () => app.endPreview(), "", "Play the story file's version again"),
    );
  }
  const e = app.entry();
  endBanner.replaceChildren(
    h("span", "", "End of the entry"),
    button("Replay entry", () => e && app.go(e.id, 0)),
    button("Replay last step", () => e && app.go(e.id, e.steps - 1)),
  );
}

/** Returns the titles of saved scenes that a version of a file words differently. */
function differs(app: App, f: FileName, text: string): string[] {
  if (!app.api) return [];
  const old = app.api.analyze({ ...app.base, [f]: text });
  const out = new Set<string>();
  for (const e of app.saved.entries.filter((x) => x.file === f)) {
    for (const c of e.scenes) {
      const was = old.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
      if (!was || comparable(slice(text, was.lines)) !== app.savedText(e.id, c.id)) out.add(c.title);
    }
  }
  for (const e of old.entries.filter((x) => x.file === f)) for (const c of e.scenes) if (app.savedText(e.id, c.id) === null) out.add(`${c.title} (not in the saved file)`);
  return [...out];
}

/** Lists saved parameter versions with their differences; Use loads one as unsaved values. */
function tunesPop(app: App, pop: HTMLElement, list: readonly Version[], close: () => void): void {
  pop.append(h("h3", "", "Parameters"));
  if (list.length === 0) pop.append(h("div", "hint", "No earlier versions yet."));
  for (const v of list.slice(0, 30)) {
    const what = h("span", "hint", "…");
    const use = button("Use", () => undefined, "", "Load these values as unsaved parameters");
    use.disabled = true;
    pop.append(put(h("div", "version"), put(h("span", ""), `In use until ${new Date(v.time).toLocaleString()} · ${ago(v.time)}`, h("br"), what), use));
    void server.version("story.ts", v.id).then((source) => {
      const old = readTunables(source);
      const knobs = GROUPS.flatMap((g) => g.knobs).filter((k) => old[k.object]?.[k.key] !== undefined);
      const diff = knobs.filter((k) => old[k.object]![k.key] !== app.savedTune[k.object]?.[k.key]);
      what.textContent = diff.length === 0 ? "Same values as saved" : `Differs in ${diff.map((k) => `${k.label} (${app.savedTune[k.object]?.[k.key]} → ${old[k.object]![k.key]})`).join(", ")}`;
      use.disabled = knobs.every((k) => old[k.object]![k.key] === app.workTune[k.object]?.[k.key]);
      use.onclick = (): void => {
        for (const k of knobs) app.tune(k.object, k.key, old[k.object]![k.key]!);
        close();
        app.replay();
        app.render();
        toast("Loaded the earlier parameter values as unsaved");
      };
    });
  }
}

/** Lists saved versions with the scenes they word differently; Load puts one into the editor. */
export function versionsPop(app: App, pop: HTMLElement, lists: readonly (readonly [FileName, Version[]])[], tunes: readonly Version[], close: () => void): void {
  pop.append(h("div", "hint", "Each save keeps the version it replaces. Load plays a version in the preview as unsaved edits; Save keeps it, Ctrl+Z takes it back. Unsaved edits are saved first."));
  for (const [f, list] of lists) {
    if (app.base[f] === null) continue;
    pop.append(h("h3", "", f === "story.md" ? "Story (public)" : "Local drafts"));
    if (list.length === 0) pop.append(h("div", "hint", "No earlier versions yet."));
    list.forEach((v, i) => {
      const what = h("span", "hint", i < 30 ? "…" : "");
      const row = put(h("div", "version"), put(h("span", ""), `In use until ${new Date(v.time).toLocaleString()} · ${ago(v.time)}`, h("br"), what));
      if (i < 30)
        void server.version(f, v.id).then((text) => {
          const d = differs(app, f, text);
          what.textContent = d.length === 0 ? "Same wording as the saved file" : `Differs in ${d.join(", ")}`;
        });
      row.append(
        button(
          "Load",
          async () => {
            if (app.work[f] !== app.base[f]) {
              if (!confirm("There are unsaved edits. Save all of them first (story files and parameters), so they stay in Versions, and then load?")) return;
              await app.save();
              if (app.work[f] !== app.base[f]) return;
            }
            const text = await server.version(f, v.id);
            close();
            app.edit(f, text, "", "the loaded version");
            app.seek();
            toast("Loaded the earlier version as unsaved edits");
          },
          "",
          "Play this version in the preview as unsaved edits",
        ),
      );
      pop.append(row);
    });
  }
  tunesPop(app, pop, tunes, close);
}

/** Lists the keys and explains step references and parameters. */
export function helpPop(pop: HTMLElement): void {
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
    ["L", "Fold or unfold the scene list"],
    ["Ctrl S", "Save"],
    ["Ctrl Z", "Undo the last edit made here (outside text fields)"],
    ["Esc", "Skip the entry, as in the game; first closes a popup or full view"],
  ];
  for (const [k, v] of rows) put(keys, h("kbd", "", k), h("span", "", v));
  pop.append(keys, h("h3", "", "Step references"), h("div", "hint", "“Intro 7.3” is step 3 of scene 7 of the Intro. The address bar keeps it, so a reload returns to the same step."));
  pop.append(h("h3", "", "Parameters"), h("div", "hint", `Programmatic scenes expose their animation parameters in the Parameters tab: ${GROUPS.filter((g) => g.modules.length > 0).map((g) => g.title).join(", ")}.`));
}
