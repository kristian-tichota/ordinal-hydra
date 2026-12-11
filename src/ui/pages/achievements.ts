import { ACHIEVEMENT_ROWS, VERSE } from "../../config";
import { achievementId, nextLevelOrd, ordinalLevel } from "../../game/records";
import { base } from "../../game/rules";
import type { State } from "../../game/state";
import { termHtml } from "../../math/buchholz";
import { VERSE_LEVEL_TERMS } from "../../math/psi";
import { button, h, put, setClass, setHtml, setHtmlOf, setShown, setText } from "../dom";
import { boldHtml, ordinalHtml, prose } from "../format";
import { type View, faint, line, section } from "../kit";

const ACHIEVEMENT_TOTAL = ACHIEVEMENT_ROWS.reduce((n, row) => n + row.items.length, 0);
const EXPONENT = /^(\([^()]*\)|[^\s()^·<]+(?:<sup>.*?<\/sup>)?)/;

/** Renders an achievement tip with short numbers and right-nested exponents raised. */
function tipHtml(tip: string): string {
  let html = prose(tip);
  for (let at = html.lastIndexOf("^"); at >= 0; at = html.lastIndexOf("^")) {
    const m = EXPONENT.exec(html.slice(at + 1));
    if (!m) break;
    const exp = m[1].startsWith("(") ? m[1].slice(1, -1) : m[1];
    html = `${html.slice(0, at)}<sup>${exp}</sup>${html.slice(at + 1 + m[1].length)}`;
  }
  return html;
}

/** Names the mark past the main Ordinal Level table, or a dash at the last level. */
function beyondHtml(level: number): string {
  const t = VERSE_LEVEL_TERMS[level - VERSE.levels[0]];
  return t ? termHtml(t) : "—";
}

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
  let hovered = false;
  const show = (name: string, tip: string): void => {
    detailName.textContent = name;
    setHtml(detailTip, ` · ${tipHtml(tip)}`);
  };
  const pick = (name: string, tip: string): void => {
    hovered = true;
    show(name, tip);
  };

  const rows: Row[] = ACHIEVEMENT_ROWS.map((spec, row) => {
    const el = h("div", "achievements");
    const head = h("div", "head");
    const count = h("span", "faint");
    put(head, h("span", "", spec.name), count);
    const strip = h("div", "cells");
    const cells = spec.items.map((item, col) => {
      const b = button("", () => pick(item.name, item.tip));
      b.setAttribute("aria-label", item.name);
      b.addEventListener("pointerenter", () => pick(item.name, item.tip));
      b.addEventListener("focus", () => pick(item.name, item.tip));
      strip.append(b);
      return { id: achievementId(row, col), b };
    });
    put(el, head, strip);
    list.box.append(el);
    return { el, count, cells };
  });
  const nextRow = faint(line(list.box, "Next row"));

  let records: State["records"] | null = null;
  let owned = -1;
  let unlocked = -1;
  let nextOrd = NaN;
  let nextBase = NaN;
  let nextLevel = NaN;

  const updateNext = (s: State): void => {
    const x = nextLevelOrd(s);
    const b = base(s);
    const level = Number.isFinite(x) ? 0 : ordinalLevel(s);
    if (x === nextOrd && b === nextBase && level === nextLevel) return;
    nextOrd = x;
    nextBase = b;
    nextLevel = level;
    setHtml(next.value, `<b>${level ? beyondHtml(level) : ordinalHtml(x, b)}</b>`);
  };

  const updateRows = (s: State): void => {
    const r = s.records;
    if (r === records && r.achievements.length === owned && r.rows.length === unlocked) return;
    records = r;
    owned = r.achievements.length;
    unlocked = r.rows.length;
    setText(list.value, achievementCountText(owned));
    let target = "";
    let need = "";
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const open = r.rows.includes(i + 1);
      setShown(row.el, open);
      if (!open) {
        need ||= ACHIEVEMENT_ROWS[i].need;
        continue;
      }
      let n = 0;
      for (let col = 0; col < row.cells.length; col++) {
        const { id, b } = row.cells[col];
        const won = r.achievements.includes(id);
        if (won) n++;
        else if (!target && !hovered) {
          target = ACHIEVEMENT_ROWS[i].items[col].name;
          show(target, ACHIEVEMENT_ROWS[i].items[col].tip);
        }
        setClass(b, "won", won);
      }
      setText(row.count, `${n} / ${row.cells.length}`);
    }
    setShown(nextRow.el, need !== "");
    setText(nextRow.value, need);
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
