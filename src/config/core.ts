import { markValue } from "../math/psi";

export const SAVE_KEY = "hydra-garden-save";
export const SAVE_VERSION = 1;

export const CORE = {
  startBase: 10,
  markupNumber: 10240,
  autoCost: 100,
  challengeAutoCost: 1e6,
  overflowOp: 1e265,
  opCap: 1e258,
  epsilonOrd: 3 ** 27,
  psiModeOrd: 1e260,
  maxFactorsOp: 1e257,
  manualClicks: 1000,
  dynamicPerMs: 2e-6,
  dynamicCap: 10,
  dynamicDrainPerMs: 1e297,
  dynamicDrainSlow: 1e299,
  quadrupler: 4,
  passiveOp: 20,
  decrementyPerMs: 0.000666 / 50,
  decrementyStepMs: 50,
  decrementyStepUntil: 10,
  nineSlowdown: 1e15,
  challengeEightCapOp: 1e30,
  shiftCosts: [200, 1000, 1e4, 3.5e5, 1e12, 1e21, 1e100, 1.095e272, Infinity],
  factorCostExp: [2, 2, 2, 3, 3, 6, 30, 100],
  factorMax: [9, 8, 7, 4, 4, 3, 2],
  completions: 3,
  challengeCurve: [0, 0.5, 0.75, 1],
  challengeGoals: [
    [1e32, 1e223, 5e270],
    [5e270, markValue(10) + 1e270, markValue(17) + 1e270],
    [1e200, 1e214, 1e256],
    [1e33, 5e113, 1.5e119],
    [1e122, 3.33e136, 1e219],
    [1.02e33, 1e44, 4.75e108],
    [1.05e13, 4.18e18, 1.02e20],
  ],
  challengeEightGoal: 3e10,
  endBoosts: 25,
  offlineSteps: 2000,
  offlineCapMs: 7 * 24 * 3600 * 1000,
} as const;

export const INCREMENTY = {
  startOrd: 1e270,
  multBase: 1.2,
  multCap: 1e120,
  powerStep: 1.05,
  dynamicSpeedup: 100,
  manifoldPower: 0.5,
  manifoldScale: 3,
  manifoldScaleReduced: 2,
  tier2Flat: [5e8, 1e15],
} as const;
