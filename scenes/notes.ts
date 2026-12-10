import type { EntryInfo, SceneInfo, StepInfo } from "./bridge";
import { button, fit, h, put, toast } from "./dom";
import type { App } from "./main";

const ANCHOR = 48;

/** Returns the first words of a step's text, which key its note. */
export const anchorOf = (s: StepInfo): string => s.items.find((i) => i.kind === "text")?.source.replace(/\s+/g, " ").trim().slice(0, ANCHOR) ?? `step ${s.index + 1}`;

/** Returns a note box that stores its text under key as it is typed. */
export function noteField(app: App, key: string | { key: string }, placeholder: string, step?: string): HTMLElement {
  const ref = typeof key === "string" ? { key } : key;
  const t = Object.assign(h("textarea", "note"), { value: app.note(ref.key), placeholder, rows: 1 });
  t.dataset["key"] = ref.key;
  const state = h("span", "note-state");
  t.addEventListener("input", () => {
    fit(t);
    state.textContent = "";
    app.setNote(ref.key, t.value, step, () => {
      state.textContent = "Saved";
      app.render(false);
    });
  });
  requestAnimationFrame(() => fit(t));
  return put(h("div", "note-box"), t, state);
}

function box(title: string, text: string, attach: [string, () => void] | null, drop: () => void): HTMLElement {
  const del = button("Delete", () => confirm(`Delete this note for good?\n\n${text}`) && drop());
  return put(h("div", "orphan"), h("div", "hint", title), h("div", "", text), put(h("div", "row"), h("span", "grow"), del, attach && button(attach[0], attach[1])));
}

/** Appends notes whose step, scene, or entry is gone, with Attach and Delete. */
export function orphanNotes(app: App, pane: HTMLElement, e: EntryInfo, c: SceneInfo, done: () => void): void {
  const key = app.sceneKey(e, c);
  const here = c.steps.find((x) => x.index === app.pos.step) ?? c.steps[0];
  const live = new Set(c.steps.map(anchorOf));
  for (const [anchor, note] of app.stepNotes(key)) {
    if (live.has(anchor) || !here) continue;
    const moved = e.scenes.find((x) => x.steps.some((s) => anchorOf(s) === anchor));
    const target = moved ? `${app.sceneKey(e, moved)}@${anchor}` : `${key}@${anchorOf(here)}`;
    const at = moved ? `${e.scenes.indexOf(moved) + 1}.${moved.steps.findIndex((s) => anchorOf(s) === anchor) + 1}` : `${e.scenes.indexOf(c) + 1}.${c.steps.indexOf(here) + 1}`;
    const attach = (): void => {
      if (app.note(target)) return toast(`Step ${at} already has a note`);
      app.moveNote(`${key}@${anchor}`, target);
      done();
    };
    const title = moved ? `Note on a step now in scene “${moved.title}” (was ${note.step ?? "?"})` : `Note on a step whose opening changed (was ${note.step ?? "?"}, “${anchor}…”)`;
    pane.append(box(title, note.text, [`${moved ? "Move" : "Attach"} to ${at}`, attach], () => (app.setNote(`${key}@${anchor}`, ""), done())));
  }
  const entries = new Set(app.analysis.entries.map((x) => x.id));
  const ids = new Set(e.scenes.map((x) => x.id));
  const scenes = new Set<string>();
  for (const k of Object.keys(app.notes)) {
    const scene = k.split("@")[0]!;
    const [entry = "", id = ""] = scene.split("/");
    if ((entry === e.id && !ids.has(id)) || (!entries.has(entry) && app.broken.length === 0)) scenes.add(scene);
  }
  for (const old of scenes) {
    const text = [app.note(old), ...app.stepNotes(old).map(([, n]) => `${n.step ?? "?"}: ${n.text}`)].filter(Boolean).join("\n");
    const drop = (): void => {
      for (const k of Object.keys(app.notes)) if (k === old || k.startsWith(`${old}@`)) app.setNote(k, "");
      done();
    };
    pane.append(box(`Notes on a scene that no longer exists (“${old}”)`, text, ["Attach to this scene", () => (app.moveScene(old, key), done())], drop));
  }
}
