import { ACHIEVEMENT_ROWS, MILESTONES, TOYS } from "../config";
import { superOpen } from "../game/arena";
import { playgroundOpen } from "../game/playground";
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

const nameOf = (list: readonly { id: string; name: string }[], id: string | undefined): string => list.find((x) => x.id === id)?.name ?? "";

/** Toasts new records, playground milestones and toys, and the opening of the super-opponents since the last update. */
export function recordAnnouncer(toast: (text: string, key?: string) => void): Announcer {
  let records: State["records"] | null = null;
  let achievements = 0;
  let rows = 0;
  let best = 0;
  let open = false;
  let milestones = 0;
  let toys = 0;
  return {
    update: (s) => {
      const r = s.records;
      if (r !== records) {
        records = r;
        achievements = r.achievements.length;
        rows = r.rows.length;
        best = r.bestLevel;
        open = superOpen(s);
        milestones = s.playground.milestones.length;
        toys = s.playground.toys.length;
        return;
      }
      if (!open && superOpen(s)) {
        open = true;
        toast(SUPER_TOAST);
      }
      for (; rows < r.rows.length; rows++) toast(`Achievement row · ${ACHIEVEMENT_ROWS[r.rows[rows] - 1]?.name ?? ""}`);
      for (; achievements < r.achievements.length; achievements++) toast(`Achievement · ${achievementName(r.achievements[achievements])}`);
      const p = s.playground;
      const say = playgroundOpen(s);
      for (; milestones < p.milestones.length; milestones++) if (say) toast(`Playground · ${nameOf(MILESTONES, p.milestones[milestones])}`);
      for (; toys < p.toys.length; toys++) if (say) toast(`Playground · ${nameOf(TOYS, p.toys[toys])}`);
      if (r.bestLevel > best) {
        best = r.bestLevel;
        toast(`Ordinal Level ${best}`, "level");
      }
    },
  };
}
