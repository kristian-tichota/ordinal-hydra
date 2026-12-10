import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { normalizePath, type Plugin } from "vite";
import { type Change, FILE_NAMES, type Proposal, type Version } from "./bridge.ts";

export const STORY_FILES: Readonly<Record<string, string>> = Object.fromEntries(FILE_NAMES.map((f) => [f, `src/config/${f}`]));
const TUNABLES = "src/config/story.ts";
const HISTORY_FILES = [...FILE_NAMES, "story.ts"];
const DATA = ".scenes";
const KEEP = 300;
const PING_MS = 20_000;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?=,)/i;
const SNAPSHOT = /^(\d+)\.txt$/;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** True for a slug path segment: letters, digits, `-` and `_`, no dots or slashes. */
export const isSegment = (s: unknown): s is string => typeof s === "string" && SEGMENT.test(s);

function tunableLine(lines: readonly string[], object: string, key: string): [number, number] {
  const start = lines.findIndex((l) => l.trimEnd() === `export const ${object} = {`);
  const end = start < 0 ? -1 : lines.findIndex((l, i) => i > start && l.trimEnd() === "} as const;");
  if (end < 0) throw new Error(`unknown tunable object ${object}`);
  const prefix = `  ${key}: `;
  for (let i = start + 1; i < end; i++) {
    const m = lines[i]!.startsWith(prefix) ? NUMBER.exec(lines[i]!.slice(prefix.length)) : null;
    if (m) return [i, prefix.length + m[0].length];
  }
  throw new Error(`unknown tunable ${object}.${key}`);
}

/** Replaces `key: <number>,` lines inside named `as const` blocks. */
export function patchTunables(source: string, changes: readonly Change[]): string {
  const lines = source.split("\n");
  for (const { object, key, value } of changes) {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${object}.${key}: ${String(value)} is not a finite number`);
    const [i, end] = tunableLine(lines, object, key);
    lines[i] = `  ${key}: ${String(value)}${lines[i]!.slice(end)}`;
  }
  return lines.join("\n");
}

export function readText(file: string): string | null {
  try {
    return readFileSync(file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

let temps = 0;

/** Writes via a temporary file in `tmp` and a rename, never leaving half a file. */
export function writeAtomic(file: string, text: string, tmp: string): void {
  mkdirSync(tmp, { recursive: true });
  const temp = path.join(tmp, `${path.basename(file)}.${process.pid}.${++temps}`);
  writeFileSync(temp, text);
  renameSync(temp, file);
}

export function versions(dir: string): Version[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .flatMap((name) => {
      const m = SNAPSHOT.exec(name);
      return m ? [{ id: m[1]!, time: Number(m[1]), size: statSync(path.join(dir, name)).size }] : [];
    })
    .sort((a, b) => b.time - a.time);
}

/** Stores `text` as the newest version in `dir`, dropping the oldest past `keep`. */
export function snapshot(dir: string, text: string, keep = KEEP): string {
  mkdirSync(dir, { recursive: true });
  const old = versions(dir);
  const id = String(Math.max(Date.now(), (old[0]?.time ?? 0) + 1));
  writeFileSync(path.join(dir, `${id}.txt`), text);
  for (const v of old.slice(Math.max(0, keep - 1))) rmSync(path.join(dir, `${v.id}.txt`), { force: true });
  return id;
}

export const version = (dir: string, id: string): string | null => (/^\d+$/.test(id) ? readText(path.join(dir, `${id}.txt`)) : null);

const subdirs = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && isSegment(d.name))
        .map((d) => d.name)
    : [];

/** Proposals stored as `<dir>/<entry>/<scene>/<name>.md`, newest first. */
export function listProposals(dir: string): Proposal[] {
  const out: Proposal[] = [];
  for (const entry of subdirs(dir)) {
    for (const scene of subdirs(path.join(dir, entry))) {
      const at = path.join(dir, entry, scene);
      for (const file of readdirSync(at)) {
        const name = file.endsWith(".md") ? file.slice(0, -3) : "";
        const full = path.join(at, file);
        const text = isSegment(name) ? readText(full) : null;
        if (text !== null) out.push({ entry, scene, name, text, time: Math.round(statSync(full).mtimeMs) });
      }
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

export function proposalFile(data: string, entry: string, scene: string, name: string): string {
  if (![entry, scene, name].every(isSegment)) throw new HttpError(400, "bad proposal path");
  return path.join(data, "proposals", entry, scene, `${name}.md`);
}

/** Moves a proposal to `<data>/archive/<entry>/<scene>/<name>.<time>.md`. */
export function archiveProposal(data: string, entry: string, scene: string, name: string): string {
  const from = proposalFile(data, entry, scene, name);
  if (!existsSync(from)) throw new HttpError(404, "no such proposal");
  const to = path.join(data, "archive", entry, scene, `${name}.${Date.now()}.md`);
  mkdirSync(path.dirname(to), { recursive: true });
  renameSync(from, to);
  return to;
}

/** Moves a scene's proposals to another scene id, skipping names already taken. */
export function moveProposals(data: string, entry: string, from: string, to: string): void {
  if (![entry, from, to].every(isSegment)) throw new HttpError(400, "bad proposal path");
  const src = path.join(data, "proposals", entry, from);
  if (!existsSync(src) || from === to) return;
  const dst = path.join(data, "proposals", entry, to);
  mkdirSync(dst, { recursive: true });
  for (const file of readdirSync(src)) if (!existsSync(path.join(dst, file))) renameSync(path.join(src, file), path.join(dst, file));
  if (readdirSync(src).length === 0) rmSync(src, { recursive: true });
}

/** Remembers the plugin's own writes; a file counts as own while its disk text matches. */
export class OwnWrites {
  private readonly want = new Map<string, string | null>();

  note(file: string, text: string | null): void {
    this.want.set(normalizePath(file), text);
  }

  has(file: string): boolean {
    const key = normalizePath(file);
    if (!this.want.has(key)) return false;
    if (readText(key) === this.want.get(key)) return true;
    this.want.delete(key);
    return false;
  }
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  let value: unknown;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "body is not JSON");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new HttpError(400, "body must be a JSON object");
  return value as Record<string, unknown>;
}

function json(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

/** Dev-server API and raw tool page for the scene-maker under `/__scenes/` and `/scenes/`. */
export default function scenes(): Plugin {
  let root = process.cwd();
  const own = new OwnWrites();
  const clients = new Set<ServerResponse>();
  const pending = new Set<string>();
  /** Last known text of each story file, kept in history when edited outside. */
  const known = new Map<string, string | null>();
  const at = (...parts: string[]): string => normalizePath(path.join(root, ...parts));
  const data = (): string => at(DATA);

  const write = (file: string, text: string): void => {
    own.note(file, text);
    writeAtomic(file, text, path.join(data(), "tmp"));
  };

  const storyPath = (file: unknown): string => {
    if (typeof file !== "string" || !Object.hasOwn(STORY_FILES, file)) throw new HttpError(400, `unknown file ${String(file)}`);
    return at(STORY_FILES[file]!);
  };

  const historyDir = (file: string): string => {
    if (!HISTORY_FILES.includes(file)) throw new HttpError(400, `unknown file ${file}`);
    return at(DATA, "history", file);
  };

  const readJson = (file: string): unknown => JSON.parse(readText(file) ?? "{}");

  const emit = (event: { kind: string; file?: string; client?: string }): void => {
    const text = JSON.stringify(event);
    if (pending.has(text)) return;
    pending.add(text);
    setTimeout(() => {
      pending.delete(text);
      for (const c of clients) c.write(`data: ${text}\n\n`);
    }, 50);
  };

  const stream = (req: IncomingMessage, res: ServerResponse): void => {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(": open\n\n");
    clients.add(res);
    const ping = setInterval(() => res.write(": ping\n\n"), PING_MS);
    req.on("close", () => {
      clearInterval(ping);
      clients.delete(res);
    });
  };

  const client = (req: IncomingMessage): string => String(req.headers["x-scenes-client"] ?? "");

  async function save(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const { file, text, base } = await body(req);
    const target = storyPath(file);
    if (typeof text !== "string") throw new HttpError(400, "text must be a string");
    if (base !== undefined && base !== null && typeof base !== "string") throw new HttpError(400, "base must be a string");
    const disk = readText(target);
    if (base !== undefined && disk !== base) return json(res, 409, { text: disk });
    if (disk !== text) {
      if (disk !== null) snapshot(historyDir(file as string), disk);
      write(target, text);
      known.set(target, text);
      emit({ kind: "files", file: file as string, client: client(req) });
    }
    json(res, 200, { ok: true });
  }

  async function tune(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const { changes } = await body(req);
    if (!Array.isArray(changes)) throw new HttpError(400, "changes must be an array");
    const file = at(TUNABLES);
    const source = readText(file);
    if (source === null) throw new HttpError(500, `${TUNABLES} is missing`);
    let next: string;
    try {
      next = patchTunables(source, changes as Change[]);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    if (next !== source) {
      snapshot(historyDir("story.ts"), source);
      write(file, next);
      known.set(file, next);
      emit({ kind: "tune", client: client(req) });
    }
    json(res, 200, { ok: true });
  }

  /** Merges `set` keys into a JSON map file and deletes `unset` keys. */
  async function patchJson(req: IncomingMessage, res: ServerResponse, name: string, kind: string): Promise<void> {
    const { set = {}, unset = [] } = (await body(req)) as { set?: unknown; unset?: unknown };
    if (typeof set !== "object" || set === null || Array.isArray(set) || !Array.isArray(unset)) throw new HttpError(400, "expected { set, unset }");
    const file = at(DATA, name);
    const map = readJson(file) as Record<string, unknown>;
    Object.assign(map, set);
    for (const k of unset) delete map[String(k)];
    write(file, `${JSON.stringify(map, null, 2)}\n`);
    emit({ kind, client: client(req) });
    json(res, 200, { ok: true });
  }

  /** Refuses writes from other sites and bodies that are not JSON. */
  const guard = (req: IncomingMessage): void => {
    if (req.method === "GET") return;
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, "cross-site request");
    if (req.method !== "DELETE" && !String(req.headers["content-type"] ?? "").startsWith("application/json")) throw new HttpError(415, "expected JSON");
  };

  async function api(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    const q = (k: string): string => url.searchParams.get(k) ?? "";
    guard(req);
    switch (`${req.method} ${url.pathname}`) {
      case "GET /files":
        return json(res, 200, { files: Object.fromEntries(Object.keys(STORY_FILES).map((k) => [k, readText(storyPath(k))])) });
      case "POST /save":
        return save(req, res);
      case "POST /tune":
        return tune(req, res);
      case "GET /history":
        return json(res, 200, { versions: versions(historyDir(q("file"))) });
      case "GET /history/version": {
        const text = version(historyDir(q("file")), q("id"));
        if (text === null) throw new HttpError(404, "no such version");
        return json(res, 200, { text });
      }
      case "GET /proposals":
        return json(res, 200, { proposals: listProposals(at(DATA, "proposals")) });
      case "DELETE /proposals":
        own.note(proposalFile(data(), q("entry"), q("scene"), q("name")), null);
        archiveProposal(data(), q("entry"), q("scene"), q("name"));
        emit({ kind: "proposals", client: client(req) });
        return json(res, 200, { ok: true });
      case "POST /proposals/move": {
        const { entry, from, to } = (await body(req)) as { entry?: unknown; from?: unknown; to?: unknown };
        moveProposals(data(), String(entry), String(from), String(to));
        emit({ kind: "proposals" });
        return json(res, 200, { ok: true });
      }
      case "GET /notes":
        return json(res, 200, readJson(at(DATA, "notes.json")));
      case "GET /seen":
        return json(res, 200, readJson(at(DATA, "seen.json")));
      case "PATCH /notes":
        return patchJson(req, res, "notes.json", "notes");
      case "PATCH /seen":
        return patchJson(req, res, "seen.json", "seen");
      case "GET /events":
        return stream(req, res);
      default:
        throw new HttpError(404, `no route ${req.method} ${url.pathname}`);
    }
  }

  return {
    name: "scenes",
    apply: "serve",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      const stories = new Map([...Object.entries(STORY_FILES).map(([name, rel]) => [at(rel), name] as const), [at(TUNABLES), "story.ts"] as const]);
      for (const file of stories.keys()) known.set(file, readText(file));
      server.watcher.on("all", (kind, raw) => {
        const file = normalizePath(raw);
        if ((kind !== "add" && kind !== "change" && kind !== "unlink") || own.has(file)) return;
        const story = stories.get(file);
        if (story) {
          const was = known.get(file);
          const now = readText(file);
          if (was && now !== was) snapshot(historyDir(story), was);
          known.set(file, now);
          if (story !== "story.ts") emit({ kind: "files", file: story });
        }
        else if (file.startsWith(`${at(DATA, "proposals")}/`)) emit({ kind: "proposals" });
        else if (file === at(DATA, "notes.json")) emit({ kind: "notes" });
      });
      server.middlewares.use("/__scenes", (req, res) => {
        api(req, res).catch((e: unknown) => {
          if (res.headersSent) return void res.end();
          json(res, e instanceof HttpError ? e.status : 500, { error: (e as Error).message });
        });
      });
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0];
        if (url === "/scenes") return void res.writeHead(301, { Location: "/scenes/" }).end();
        if (url !== "/scenes/" && url !== "/scenes/index.html") return next();
        const html = readText(at("scenes/index.html"));
        res.writeHead(html === null ? 404 : 200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
        res.end(html ?? "scenes/index.html is missing");
      });
    },
    hotUpdate: {
      order: "post",
      handler(options) {
        if (!options.file.startsWith(`${data()}/`) && !own.has(options.file) && !Object.values(STORY_FILES).some((rel) => at(rel) === normalizePath(options.file))) return;
        for (const mod of options.modules) this.environment.moduleGraph.invalidateModule(mod);
        return [];
      },
    },
  };
}
