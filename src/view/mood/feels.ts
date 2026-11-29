export const NEUTRAL = 0;
export const BLINK = 1;
export const HAPPY = 2;
export const EXCITED = 3;
export const ANGRY = 4;
export const SAD = 5;
export const SCARED = 6;
export const SLEEPY = 7;
export const WINCE = 8;
export const FEELS = 9;

export const CURIOUS = 0;
export const GROW = 1;
export const DREAD = 2;
export const FIGHT = 3;
export const MEH = 4;
export type Interest = typeof CURIOUS | typeof GROW | typeof DREAD | typeof FIGHT | typeof MEH;

/** Largest bend, in radians, and stretch, in neck lengths, of a lured head. */
export const LURE_BEND = 1.1;
export const LURE_REACH = 0.9;
/** Extra spring rate, as a multiple, of a head moving briskly. */
export const BRISK_GAIN = 2;

/** Rows indexed by expression: posture and the two idle oscillations. */
export const REACH = [0, 0, 0.04, 0.06, 0.1, -0.08, -0.16, -0.1, -0.12];
export const FLARE = [1, 1, 1.02, 1.04, 1.14, 0.95, 0.9, 1, 0.94];
export const SIZE = [1, 1, 1.02, 1.06, 1.02, 0.95, 0.9, 0.97, 0.94];
export const LEAN = [0.03, 0, 0.05, 0.06, 0.12, 0, -0.16, 0, -0.1];
export const DROOP = [0, 0, 0, 0, 0, 0.3, 0.08, 0.4, 0];
export const SWAY_A = [0.03, 0, 0.1, 0.14, 0.1, 0.03, 0.035, 0.06, 0];
export const SWAY_F = [0.35, 0.35, 0.9, 2.4, 0.7, 0.25, 9, 0.2, 0.35];
export const BOB_A = [0, 0, 0.1, 0.18, 0.04, 0.04, 0.03, 0.05, 0];
export const BOB_F = [0.3, 0.3, 1.8, 3.4, 0.7, 0.3, 8, 0.2, 0.3];
export const BLINK_GAP = [1, 1, 1.4, 0.6, 1.6, 0.8, 4, 0.7, 1];
