import { ACHIEVEMENT_ROWS } from "../config";
import { superOpen } from "../game/arena";
import type { State } from "../game/state";

export const SUPER_TOAST = "Super-opponents · new rules on the ψ scale, new rewards";

export interface Announcer {
  update(s: State): void;
}

/** Returns an achievement's name from its id, row times ten plus column plus one. */
export function achievementName(id: number): string {
  const row = ACHIEVEMENT_ROWS[Math.floor((id - 1) / 10)];
  return row?.items[(id - 1) % 10]?.name ?? "";
}

/** Toasts new records and the opening of the super-opponents since the last update. */
export function recordAnnouncer(toast: (text: string, key?: string) => void): Announcer {
  let records: State["records"] | null = null;
  let achievements = 0;
  let rows = 0;
  let best = 0;
  let open = false;
  return {
    update: (s) => {
      const r = s.records;
      if (r !== records) {
        records = r;
        achievements = r.achievements.length;
        rows = r.rows.length;
        best = r.bestLevel;
        open = superOpen(s);
        return;
      }
      if (!open && superOpen(s)) {
        open = true;
        toast(SUPER_TOAST);
      }
      for (; rows < r.rows.length; rows++) toast(`Achievement row · ${ACHIEVEMENT_ROWS[r.rows[rows] - 1]?.name ?? ""}`);
      for (; achievements < r.achievements.length; achievements++) toast(`Achievement · ${achievementName(r.achievements[achievements])}`);
      if (r.bestLevel > best) {
        best = r.bestLevel;
        toast(`Ordinal Level ${best}`, "level");
      }
    },
  };
}
