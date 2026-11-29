export interface Habits {
  clicksPerSecond: number;
  glanceMs: number;
  duelEveryMs: number;
  awakeMs: number;
  sleepMs: number;
  arena: boolean;
  /** Equips the strongest rung and charm set per opponent; otherwise the top rung without charms. */
  tuned: boolean;
  /** Real milliseconds the player takes per open puzzle; Infinity skips puzzles. */
  puzzleMs: number;
  /** Tree planner name, parsed by plannerOf. */
  plan: string;
}

export const ACTIVE: Habits = {
  clicksPerSecond: 6,
  glanceMs: 1000,
  duelEveryMs: 30_000,
  awakeMs: Infinity,
  sleepMs: 0,
  arena: true,
  tuned: true,
  puzzleMs: 30 * 60_000,
  plan: "watcher",
};

export const DAILY: Habits = { ...ACTIVE, awakeMs: 16 * 3600e3, sleepMs: 8 * 3600e3 };
