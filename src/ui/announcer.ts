import { ACHIEVEMENT_ROWS } from "../config";
import type { State } from "../game/state";

export interface Announcer {
  update(s: State): void;
}

/** Returns an achievement's name from its id, row times ten plus column plus one. */
export function achievementName(id: number): string {
  const row = ACHIEVEMENT_ROWS[Math.floor((id - 1) / 10)];
  return row?.items[(id - 1) % 10]?.name ?? "";
}

/** Toasts achievements, achievement rows, and best Ordinal Levels gained since the last update. */
export function recordAnnouncer(toast: (text: string, key?: string) => void): Announcer {
  let records: State["records"] | null = null;
  let achievements = 0;
  let rows = 0;
  let best = 0;
  return {
    update: (s) => {
      const r = s.records;
      if (r !== records) {
        records = r;
        achievements = r.achievements.length;
        rows = r.rows.length;
        best = r.bestLevel;
        return;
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
