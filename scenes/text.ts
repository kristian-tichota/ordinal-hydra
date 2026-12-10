import type { Lines } from "./bridge";

const SETTLED = /^settled:\s*/;
/** A `key: value` header line, as under an entry heading. */
export const HEADER = /^[a-z]+:\s*\S/;

export const lines = (text: string): string[] => text.split(/\r?\n/);

/** Replaces a line range of a text with new lines. */
export function splice(text: string, [a, b]: Lines, put: readonly string[]): string {
  const all = lines(text);
  all.splice(a, b - a, ...put);
  return all.join("\n");
}

export function slice(text: string, [a, b]: Lines): string {
  return lines(text).slice(a, b).join("\n");
}

/** Returns a scene's text without its settled line, as compared for changes. */
export function comparable(text: string): string {
  return lines(text)
    .filter((l) => !SETTLED.test(l.trim()))
    .join("\n")
    .trim();
}

/** Sets the settled line under the heading at line h, adding a heading if implicit. */
export function settle(text: string, h: number, title: string, on: boolean, implicit: boolean): string {
  const all = lines(text);
  if (implicit) {
    all.splice(h, 0, `### ${title}`, ...(on ? ["settled: yes"] : []));
    return all.join("\n");
  }
  let i = h + 1;
  while (i < all.length && HEADER.test(all[i]!.trim()) && !SETTLED.test(all[i]!.trim())) i++;
  const has = i < all.length && SETTLED.test(all[i]!.trim());
  if (has && !on) all.splice(i, 1);
  else if (!has && on) all.splice(h + 1, 0, "settled: yes");
  return all.join("\n");
}

/** Renames the heading at line h, or adds one for an implicit scene. */
export function rename(text: string, h: number, title: string, implicit: boolean): string {
  const all = lines(text);
  if (implicit) all.splice(h, 0, `### ${title}`);
  else all[h] = `### ${title}`;
  return all.join("\n");
}

type Op = { kind: "same" | "ins" | "del"; text: string };

/** Returns a word diff of two texts by longest common subsequence. */
export function wordDiff(before: string, after: string): Op[] {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const n = a.length;
  const m = b.length;
  const dp = new Uint32Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * (m + 1) + j] = a[i] === b[j] ? dp[(i + 1) * (m + 1) + j + 1]! + 1 : Math.max(dp[(i + 1) * (m + 1) + j]!, dp[i * (m + 1) + j + 1]!);
  const out: Op[] = [];
  const push = (kind: Op["kind"], text: string): void => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("same", a[i]!);
      i++;
      j++;
    } else if (dp[(i + 1) * (m + 1) + j]! >= dp[i * (m + 1) + j + 1]!) push("del", a[i++]!);
    else push("ins", b[j++]!);
  }
  while (i < n) push("del", a[i++]!);
  while (j < m) push("ins", b[j++]!);
  return out;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Returns a diff as HTML, keeping a few words of context around each change. */
export function diffHtml(ops: readonly Op[], context = 12): string {
  return ops
    .map((op, k) => {
      if (op.kind === "ins") return `<ins>${esc(op.text)}</ins>`;
      if (op.kind === "del") return `<del>${esc(op.text)}</del>${ops[k + 1]?.kind === "ins" ? " " : ""}`;
      const words = op.text.split(/(\s+)/);
      if (words.length <= context * 4) return esc(op.text);
      const head = k > 0 ? words.slice(0, context * 2).join("") : "";
      const tail = k < ops.length - 1 ? words.slice(-context * 2).join("") : "";
      return `${esc(head)}<span class="gap"> … </span>${esc(tail)}`;
    })
    .join("");
}

/** Merges an outside change into edits here by scene; both lists scenes kept from here. */
export function mergeScenes(base: string, disk: string, work: string, ranges: readonly ReadonlyMap<string, Lines>[]): { text: string; outside: string[]; both: string[] } | null {
  const [rb, rd, rw] = ranges as [ReadonlyMap<string, Lines>, ReadonlyMap<string, Lines>, ReadonlyMap<string, Lines>];
  const keys = [...rb.keys()];
  if (keys.length !== rd.size || keys.length !== rw.size || keys.some((k) => !rd.has(k) || !rw.has(k))) return null;
  const rest = (text: string, r: ReadonlyMap<string, Lines>): string => lines(text).filter((_, i) => ![...r.values()].some(([a, b]) => i >= a && i < b)).join("\n");
  const [xb, xd, xw] = [rest(base, rb), rest(disk, rd), rest(work, rw)];
  if (xw !== xb && xd !== xb && xw !== xd) return null;
  const pick = new Map<string, string>();
  const outside: string[] = [];
  const both: string[] = [];
  for (const k of keys) {
    const [b, d, w] = [slice(base, rb.get(k)!), slice(disk, rd.get(k)!), slice(work, rw.get(k)!)];
    if (w === b || w === d) pick.set(k, d);
    else if (d === b) pick.set(k, w);
    else {
      pick.set(k, w);
      both.push(k);
    }
    if (d !== b && w === b) outside.push(k);
  }
  const [from, r] = xw === xb ? [disk, rd] : [work, rw];
  let text = from;
  for (const [k, range] of [...r].sort((a, b) => b[1][0] - a[1][0])) text = splice(text, range, lines(pick.get(k)!));
  return { text, outside, both };
}
