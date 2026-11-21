import { ACHIEVEMENT_ROWS } from "../../config";
import { achievementId, nextLevelOrd, ordinalLevel } from "../../game/records";
import { base } from "../../game/rules";
import type { State } from "../../game/state";
import { button, h, put, setClass, setHtml, setHtmlOf, setShown, setText } from "../dom";
import { boldHtml, ordinalHtml } from "../format";
import { type View, line, section } from "../kit";

const ACHIEVEMENT_TOTAL = ACHIEVEMENT_ROWS.reduce((n, row) => n + row.items.length, 0);

export const achievementCountText = (n: number): string => `${n} / ${ACHIEVEMENT_TOTAL}`;

interface Row {
  el: HTMLElement;
  count: HTMLElement;
  cells: { id: number; b: HTMLButtonElement }[];
}

/** Creates the Achievements view: Ordinal Level, the count, and a cell strip per row. */
export function achievementsView(): View {
  const root = h("div");
  const level = section(root, "Ordinal Level");
  const best = line(level.box, "Best");
  const next = line(level.box, "Next");

  const list = section(root, "Achievements");
  const detail = h("p", "note detail");
  const detailName = h("b");
  const detailTip = h("span");
  put(detail, detailName, detailTip);
  list.box.append(detail);
  const show = (name: string, tip: string): void => {
    detailName.textContent = name;
    detailTip.textContent = ` · ${tip}`;
  };

  const rows: Row[] = ACHIEVEMENT_ROWS.map((spec, row) => {
    const el = h("div", "achievements");
    const head = h("div", "head");
    const count = h("span", "faint");
    put(head, h("span", "", spec.name), count);
    const strip = h("div", "cells");
    const cells = spec.items.map((item, col) => {
      const b = button("", () => show(item.name, item.tip));
      b.setAttribute("aria-label", item.name);
      b.addEventListener("pointerenter", () => show(item.name, item.tip));
      b.addEventListener("focus", () => show(item.name, item.tip));
      strip.append(b);
      return { id: achievementId(row, col), b };
    });
    put(el, head, strip);
    list.box.append(el);
    return { el, count, cells };
  });

  let records: State["records"] | null = null;
  let owned = -1;
  let unlocked = -1;
  let nextOrd = NaN;
  let nextBase = NaN;

  const updateNext = (s: State): void => {
    const x = nextLevelOrd(s);
    const b = base(s);
    if (x === nextOrd && b === nextBase) return;
    nextOrd = x;
    nextBase = b;
    setHtml(next.value, ordinalHtml(x, b));
  };

  const updateRows = (s: State): void => {
    const r = s.records;
    if (r === records && r.achievements.length === owned && r.rows.length === unlocked) return;
    records = r;
    owned = r.achievements.length;
    unlocked = r.rows.length;
    setText(list.value, achievementCountText(owned));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const open = r.rows.includes(i + 1);
      setShown(row.el, open);
      if (!open) continue;
      let n = 0;
      for (const { id, b } of row.cells) {
        const won = r.achievements.includes(id);
        if (won) n++;
        setClass(b, "won", won);
      }
      setText(row.count, `${n} / ${row.cells.length}`);
    }
  };

  return {
    root,
    update: (s) => {
      setHtmlOf(level.value, ordinalLevel(s), boldHtml);
      setHtmlOf(best.value, s.records.bestLevel, boldHtml);
      updateNext(s);
      updateRows(s);
    },
  };
}
