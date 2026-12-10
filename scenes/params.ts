import type { EntryInfo, SceneInfo } from "./bridge";
import { ICON, ago, button, h, put } from "./dom";
import type { App } from "./main";
import { proposalKey } from "./proposals";
import { comparable, diffHtml, wordDiff } from "./text";
import { GROUPS, type Knob, type KnobGroup } from "./tunables";

/** Fills the Parameters tab; the scene's own groups open, the others folded. */
export function renderParams(app: App, pane: HTMLElement, c: SceneInfo): void {
  const here = GROUPS.filter((g) => g.modules.some((m) => c.modules.includes(m)));
  const other = GROUPS.filter((g) => g.modules.length > 0 && !here.includes(g));
  const all = GROUPS.filter((g) => g.modules.length === 0);
  pane.append(h("div", "hint", here.length > 0 ? "Changes apply live; releasing a slider replays the step. Save writes them into the game." : "This scene is standard: it has no settings of its own."));
  for (const g of here) pane.append(group(app, g, true));
  if (other.length > 0) {
    const box = put(h("details", "group"), h("summary", "", "Other programmatic parts"));
    for (const g of other) box.append(group(app, g, false));
    pane.append(box);
  }
  for (const g of all) {
    const box = put(h("details", "group"), h("summary", "", g.title), h("div", "warn", "These change every scene, settled ones included."));
    for (const k of g.knobs) box.append(knob(app, k));
    pane.append(box);
  }
  syncActions(app, pane);
}

/** Shows the reset and save row while tunables differ from the saved ones. */
function syncActions(app: App, pane: HTMLElement): void {
  const row = pane.querySelector(".tune-actions");
  if (app.tuneChanges().length === 0) return void row?.remove();
  if (!row) pane.append(put(h("div", "row tune-actions"), h("span", "grow"), button("Reset all to saved", () => resetAll(app)), button("Save", () => void app.save(), "primary")));
}

function group(app: App, g: KnobGroup, open: boolean): HTMLElement {
  const users: string[] = [];
  const settled: string[] = [];
  for (const e of app.analysis.entries) {
    e.scenes.forEach((c, j) => {
      if (!g.modules.some((m) => c.modules.includes(m))) return;
      users.push(`${e.title} ${j + 1}`);
      if (c.settled) settled.push(`${e.title} ${j + 1}`);
    });
  }
  const box = put(h("section", "group"), put(h("h3"), g.title, h("span", "hint", users.length > 0 ? `used in ${users.join(", ")}` : "unused")));
  if (settled.length > 0) box.append(h("div", "warn", `Also changes settled scenes: ${settled.join(", ")}.`));
  if (open) for (const k of g.knobs) box.append(knob(app, k));
  else {
    const more = put(h("details"), h("summary", "", "Show settings"));
    for (const k of g.knobs) more.append(knob(app, k));
    box.append(more);
  }
  return box;
}

function knob(app: App, k: Knob): HTMLElement {
  const saved = app.savedTune[k.object]?.[k.key];
  const value = app.workTune[k.object]?.[k.key] ?? saved ?? k.min;
  const row = h("div", "knob");
  const label = h("label", "", k.label);
  label.title = `${k.object}.${k.key}, saved value ${saved}`;
  const range = Object.assign(h("input"), { type: "range", min: String(Math.min(k.min, value)), max: String(Math.max(k.max, value)), step: String(k.step), value: String(value) });
  range.setAttribute("aria-label", k.label);
  const num = Object.assign(h("input"), { type: "number", step: String(k.step), value: String(value) });
  num.setAttribute("aria-label", k.label);
  const set = (raw: number, replay: boolean): void => {
    if (!Number.isFinite(raw)) return;
    const digits = (String(k.step).split(".")[1] ?? "").length;
    const v = Math.min(k.max, Math.max(k.min, Number((Math.round(raw / k.step) * k.step).toFixed(digits))));
    range.value = num.value = String(v);
    app.tune(k.object, k.key, v);
    mark(v);
    if (replay) app.replay();
    app.inspector.renderTabs();
    syncActions(app, app.inspector.pane);
  };
  const reset = button("↺", () => set(saved ?? value, true), "reset", `Back to the saved ${saved}`);
  const mark = (v: number): void => {
    row.classList.toggle("changed", v !== saved);
    reset.style.visibility = v !== saved ? "visible" : "hidden";
  };
  range.addEventListener("input", () => set(Number(range.value), false));
  range.addEventListener("change", () => set(Number(range.value), true));
  range.addEventListener("pointerup", () => range.blur());
  num.addEventListener("change", () => (num.value.trim() === "" ? (num.value = range.value) : set(Number(num.value), true)));
  mark(value);
  return put(row, label, range, put(h("span", "knob-value"), num, h("span", "unit", k.unit)), reset);
}

function resetAll(app: App): void {
  for (const c of app.tuneChanges()) app.tune(c.object, c.key, app.savedTune[c.object]![c.key]!);
  app.replay();
  app.render();
}

/** Fills the Proposals tab with the scene's proposals, then those of other scenes. */
export function renderProposals(app: App, pane: HTMLElement, e: EntryInfo, c: SceneInfo): void {
  const list = app.proposals.filter((x) => x.entry === e.id && x.scene === c.id);
  if (list.length === 0) pane.append(h("div", "hint", "No proposals for this scene. Alternative versions prepared on request appear here at once."));
  const real = app.analysis.entries.find((x) => x.id === e.id)?.scenes.find((x) => x.id === c.id);
  const now = real ? app.sceneText(e, real) : "";
  const current = comparable(now);
  const heading = real && !real.implicit ? `${now.split("\n")[0]}\n` : "";
  for (const p of list) {
    const playing = !!app.preview && proposalKey(app.preview.proposal) === proposalKey(p);
    const text = h("pre", "", p.text.trim());
    const diff = h("div", "diff");
    diff.innerHTML = diffHtml(wordDiff(current, comparable(p.text.startsWith("### ") ? p.text : heading + p.text)));
    const changes = put(h("details"), h("summary", "", "Show changes"), diff);
    pane.append(
      put(
        h("section", `proposal${playing ? " cur" : ""}`),
        put(h("div", "row"), h("b", "grow", p.name), h("span", "hint", ago(p.time))),
        text,
        changes,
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
  if (others.length === 0) return;
  pane.append(h("div", "hint", "Proposals for other scenes:"));
  for (const p of others) {
    const entry = app.analysis.entries.find((x) => x.id === p.entry);
    const scene = entry?.scenes.find((x) => x.id === p.scene);
    const j = entry && scene ? entry.scenes.indexOf(scene) + 1 : 0;
    const row = put(h("div", "row"), h("span", "grow", `${entry?.title ?? p.entry} ${j || "?"} · ${scene?.title ?? `${p.scene} (no longer exists)`} · ${p.name}`));
    if (scene) row.append(button("Open", () => scene.steps[0] && app.go(p.entry, scene.steps[0].index)));
    else {
      if (p.entry === e.id) row.append(button("Move to this scene", () => void app.moveProposals(e.id, p.scene, c.id).then(() => app.render())));
      row.append(button("Dismiss", () => void app.dismiss(p), "quiet"));
    }
    pane.append(row);
  }
}
