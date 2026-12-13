export const VERSE = {
  entryIncrementy: "1e540",
  entryLevels: 240,
  startLevels: 250,
  portalFunction: 41,
  firstFunction: 81,
  rowLock: 121,
  autoFunctions: [93, 91, 92],
  iupCosts: [1e5, 1e3, 1e9],
  iupCaps: [120, 200, 66],
  powerStep: 1.05,
  multBase: 1.2,
  doubleBase: 2,
  ordPerMult: 2,
  upgradeMult: "1e120",
  payBelow: "ee16",
  autoStop: "10^^10",
  unspentSpeed: 0.004,
  autoBoosts: { 103: 10, 113: 5, 114: 5, 115: 10 },
  achievementIncrementy: ["ee5", "ee10", "eee10", "10^^10"],
  levels: [154, 155, 156],
  fractalBase: 100000,
  fractalRepeats: 9,
  machines: 4,
  ownCap: 140,
  ownPower: 0.1,
  burst: 1e9,
  shiftHeight: 1000,
  engineUpgrade: 4,
  orblessBoost: 1.5,
  orbBase: 2.5,
  orbStep: 0.3,
  orbGrowth: 0.2,
  orbFunction: 1.75,
} as const;

export const VERSE_UPGRADES: readonly { id: number; cost: string; text: string }[] = [
  { id: 1, cost: "1e1136", text: `Incrementy ×${VERSE.upgradeMult} per Incrementyverse upgrade` },
  { id: 2, cost: "1e23500", text: `Upgrade 1 gives ×${VERSE.upgradeMult} more` },
  { id: 3, cost: "e5e7", text: "Incrementy speeds up all three autobuyers" },
  { id: 4, cost: "eee10", text: "Unlock the Fractal Engine" },
  { id: 5, cost: "10^^10000", text: "Unlock Fractal Shifts" },
  { id: 6, cost: "10^^^1000", text: "Unlock Fractal Upgrades" },
  { id: 7, cost: "10^^^^^100", text: `Fractal Engine charge rate ×${VERSE.engineUpgrade}` },
  { id: 8, cost: "10^^^^^^^^^^10", text: `Upgrade 1 gives ×${VERSE.upgradeMult} more` },
];

export const FRACTAL_UPGRADES: readonly { base: number; step: number; text: string }[] = [
  { base: 2, step: 1, text: "Engine charge rate ×2" },
  { base: 3, step: 2, text: `Energy Orb effectiveness grows ${VERSE.orbGrowth * 100}% faster` },
  { base: 5, step: 3, text: `Energy Orb multiplier base +${VERSE.orbStep}` },
  { base: 10, step: 5, text: "Upgrades 1–3 cost one less arrow" },
];

export const ORB_TARGETS: readonly { text: string; penalty: number }[] = [
  { text: "Incrementy autobuyers", penalty: 200 },
  { text: "Odd Fractal Engines", penalty: 1000 },
  { text: "Even Fractal Engines", penalty: 1000 },
];
