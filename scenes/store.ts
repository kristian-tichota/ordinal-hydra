import type { FileName, Files } from "./bridge";

export interface Proposal {
  readonly entry: string;
  readonly scene: string;
  readonly name: string;
  readonly text: string;
  readonly time: number;
}

export interface Version {
  readonly id: string;
  readonly time: number;
  readonly size: number;
}

export interface Change {
  readonly object: string;
  readonly key: string;
  readonly value: number;
}

export interface SceneNote {
  text?: string;
  steps?: Record<string, { text: string; anchor: string }>;
}

export type Notes = Record<string, SceneNote>;
export type Seen = Record<string, string>;

const BASE = "/__scenes/";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(BASE + path, init);
  const body = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw Object.assign(new Error(body.error ?? `${r.status} ${r.statusText}`), { status: r.status, body });
  return body;
}

const send = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const server = {
  files: async (): Promise<Files> => (await call<{ files: Files }>("files")).files,
  /** Writes a story file; rejects with status 409 and the disk text when it no longer matches base. */
  save: (file: FileName, text: string, base: string | null): Promise<unknown> => call("save", send("POST", base === null ? { file, text } : { file, text, base })),
  tune: (changes: readonly Change[]): Promise<unknown> => call("tune", send("POST", { changes })),
  history: async (file: FileName): Promise<Version[]> => (await call<{ versions: Version[] }>(`history?file=${encodeURIComponent(file)}`)).versions,
  version: async (file: FileName, id: string): Promise<string> => (await call<{ text: string }>(`history/version?file=${encodeURIComponent(file)}&id=${encodeURIComponent(id)}`)).text,
  proposals: async (): Promise<Proposal[]> => (await call<{ proposals: Proposal[] }>("proposals")).proposals,
  dismiss: (p: Proposal): Promise<unknown> => call(`proposals?entry=${encodeURIComponent(p.entry)}&scene=${encodeURIComponent(p.scene)}&name=${encodeURIComponent(p.name)}`, { method: "DELETE" }),
  notes: (): Promise<Notes> => call<Notes>("notes"),
  putNotes: (n: Notes): Promise<unknown> => call("notes", send("PUT", n)),
  seen: (): Promise<Seen> => call<Seen>("seen"),
  putSeen: (s: Seen): Promise<unknown> => call("seen", send("PUT", s)),
  events: (fn: (e: { kind: string; file?: string }) => void): EventSource => {
    const es = new EventSource(BASE + "events");
    es.onmessage = (m) => {
      try {
        fn(JSON.parse(m.data as string) as { kind: string; file?: string });
      } catch {
        return;
      }
    };
    return es;
  },
};
