import type { Change, FileName, Files, Proposal, Version } from "./bridge";

/** A note on a scene (key `entry/scene`) or on a step (key `entry/scene@first words`). */
export interface Note {
  readonly text: string;
  /** Step reference when a step note was written, such as "8.3". */
  readonly step?: string;
}

export type Notes = Record<string, Note>;
export type Seen = Record<string, string>;

const BASE = "/__scenes/";

/** Identifies this page in change events, so it skips its own. */
export const CLIENT = Math.random().toString(36).slice(2);

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(BASE + path, { ...init, headers: { ...init?.headers, "x-scenes-client": CLIENT } });
  const body = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw Object.assign(new Error(body.error ?? `${r.status} ${r.statusText}`), { status: r.status, body });
  return body;
}

const send = (method: string, body: unknown, keepalive = false): RequestInit => ({ method, keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const server = {
  files: async (): Promise<Files> => (await call<{ files: Files }>("files")).files,
  /** Writes a story file; rejects with status 409 when the disk differs from base. */
  save: (file: FileName, text: string, base: string | null): Promise<unknown> => call("save", send("POST", base === null ? { file, text } : { file, text, base })),
  tune: (changes: readonly Change[]): Promise<unknown> => call("tune", send("POST", { changes })),
  history: async (file: FileName | "story.ts"): Promise<Version[]> => (await call<{ versions: Version[] }>(`history?file=${encodeURIComponent(file)}`)).versions,
  version: async (file: FileName | "story.ts", id: string): Promise<string> => (await call<{ text: string }>(`history/version?file=${encodeURIComponent(file)}&id=${encodeURIComponent(id)}`)).text,
  proposals: async (): Promise<Proposal[]> => (await call<{ proposals: Proposal[] }>("proposals")).proposals,
  dismiss: (p: Proposal): Promise<unknown> => call(`proposals?entry=${encodeURIComponent(p.entry)}&scene=${encodeURIComponent(p.scene)}&name=${encodeURIComponent(p.name)}`, { method: "DELETE" }),
  moveProposals: (entry: string, from: string, to: string): Promise<unknown> => call("proposals/move", send("POST", { entry, from, to })),
  notes: (): Promise<Notes> => call<Notes>("notes"),
  seen: (): Promise<Seen> => call<Seen>("seen"),
  /** Merges keys into a stored map; null values delete keys. */
  patch: (map: "notes" | "seen", values: Record<string, unknown>, keepalive = false): Promise<unknown> => {
    const set = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null));
    const unset = Object.keys(values).filter((k) => values[k] === null);
    return call(map, send("PATCH", { set, unset }, keepalive));
  },
  events: (fn: (e: { kind: string; file?: FileName; client?: string }) => void): EventSource => {
    const es = new EventSource(`${BASE}events`);
    es.onmessage = (m) => {
      try {
        const e = JSON.parse(m.data as string) as { kind: string; file?: FileName; client?: string };
        if (e.client !== CLIENT) fn(e);
      } catch {
        return;
      }
    };
    return es;
  },
};
