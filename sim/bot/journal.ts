export interface Entry {
  ms: number;
  kind: string;
  detail: string;
}

export function clock(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const h = String(Math.floor(sec / 3600)).padStart(3);
  return `${h}:${String(Math.floor(sec / 60) % 60).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

/** Records bot events and the first time each milestone happens. */
export class Journal {
  readonly entries: Entry[] = [];
  readonly firsts = new Map<string, number>();
  onFirst: ((key: string) => void) | null = null;

  constructor(private readonly echo: boolean) {}

  note(ms: number, kind: string, detail = ""): void {
    this.entries.push({ ms, kind, detail });
    if (this.echo) console.log(`${clock(ms)}  ${kind.padEnd(16)} ${detail}`);
  }

  first(ms: number, key: string, detail = ""): void {
    if (this.firsts.has(key)) return;
    this.firsts.set(key, ms);
    this.note(ms, key, detail);
    this.onFirst?.(key);
  }

  at(key: string): number | undefined {
    return this.firsts.get(key);
  }

  count(kind: string): number {
    let n = 0;
    for (const e of this.entries) if (e.kind === kind) n++;
    return n;
  }
}
