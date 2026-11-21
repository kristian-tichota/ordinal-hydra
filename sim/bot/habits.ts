export interface Habits {
  clicksPerSecond: number;
  glanceMs: number;
  duelEveryMs: number;
  awakeMs: number;
  sleepMs: number;
}

export const ACTIVE: Habits = {
  clicksPerSecond: 6,
  glanceMs: 1000,
  duelEveryMs: 30_000,
  awakeMs: Infinity,
  sleepMs: 0,
};

export const DAILY: Habits = { ...ACTIVE, awakeMs: 16 * 3600e3, sleepMs: 8 * 3600e3 };
