import { BHO, PSI_START } from "../math/psi";

export interface AchievementText {
  name: string;
  tip: string;
}

/** Achievement rows: name, what opens the row, and its items. */
export const ACHIEVEMENT_ROWS: readonly { name: string; need: string; items: readonly AchievementText[] }[] = [
  {
    name: "Ordinal",
    need: "",
    items: [
      { name: "You gotta start somewhere", tip: "Click Successor" },
      { name: "Maximizable", tip: "Reach the ordinal 10" },
      { name: "Markupable", tip: "Reach ω^2" },
      { name: "Hyperdimensional", tip: "Reach ω^ω" },
      { name: "Ordinal Collapsing Functions", tip: "Reach ψ(Ω)" },
      { name: "Ackermann Ordinal", tip: "Reach ψ(Ω^Ω^2)" },
      { name: "Double Ackermann Ordinal", tip: "Reach ψ(Ω^(Ω^2·2))" },
      { name: "The Bachmann–Howard Ordinal", tip: "Reach the BHO" },
      { name: "To the BHO and Beyond!", tip: "Exceed the BHO limit" },
      { name: "Ackermann's BHO", tip: "Reach ψ(ε(Ω2)^Ω^2)" },
    ],
  },
  {
    name: "Factors",
    need: "Perform a Markup",
    items: [
      { name: "I've been Multiplied!", tip: "Buy Factor 1" },
      { name: "100 Ordinal Points is a lot", tip: "Buy Factor 2" },
      { name: "Illuminati Confirmed!", tip: "Buy Factor 3" },
      { name: "Left and Right 3 Factors", tip: "Buy Factor 4" },
      { name: "5 Factor Ordinal Punch", tip: "Buy Factor 5" },
      { name: "We can't afford 8", tip: "Buy Factor 6" },
      { name: "Luck Related Achievement", tip: "Buy Factor 7" },
      { name: "Faster than a potato", tip: "Factors ×2e6" },
      { name: "Faster than a hundred potatoes", tip: "Factors ×2e8" },
      { name: "Faster than a square potato", tip: "Factors ×4e12" },
    ],
  },
  {
    name: "Factor Boosts",
    need: "Perform a Factor Boost",
    items: [
      { name: "Boost!", tip: "1 Factor Boost" },
      { name: "Booster Pack", tip: "5 Factor Boosts" },
      { name: "Super Boost", tip: "15 Factor Boosts" },
      { name: "Collapsing Boosts", tip: "25 Factor Boosts" },
      { name: "ONE HUNDRED BOOSTS", tip: "100 Factor Boosts" },
      { name: "GAS", tip: "1e4 Factor Boosts" },
      { name: "GAS GAS", tip: "1e8 Factor Boosts" },
      { name: "GAS GAS GAS", tip: "1e12 Factor Boosts" },
      { name: "GAS GAS GAS GAS", tip: "1e16 Factor Boosts" },
      { name: "Not a fart achievement", tip: "1e21 Factor Boosts" },
    ],
  },
  {
    name: "Challenges",
    need: "Unlock Challenges",
    items: [
      { name: "Easy", tip: "Challenge 1 once" },
      { name: "Medium", tip: "Challenge 2 once" },
      { name: "Hard", tip: "Challenge 3 twice" },
      { name: "Difficult", tip: "Challenge 4 twice" },
      { name: "Challenging", tip: "Challenge 5 three times" },
      { name: "Brutal", tip: "Challenge 6 three times" },
      { name: "The Challenging Day", tip: "24 completions" },
      { name: "Two Challenging Days", tip: "48 completions" },
      { name: "Collapsing Challenges", tip: "The BHO in a Challenge" },
      { name: "Impossible, or is it?", tip: "ω^(ω^ω) in Challenge 3" },
    ],
  },
  {
    name: "Manifolds",
    need: "Extend Incrementy",
    items: [
      { name: "The first of mani", tip: "1 Manifold" },
      { name: "Two Colors", tip: "2 Manifolds" },
      { name: "Four Suits", tip: "4 Manifolds" },
      { name: "Man, I Fold Cards", tip: "7 Manifolds" },
      { name: "My Suit is better than yours", tip: "13 Manifolds" },
      { name: "Red Card!", tip: "26 Manifolds" },
      { name: "A Stacked Deck", tip: "52 Manifolds" },
      { name: "After all this time, you're Still Immature!?!?", tip: "69 Manifolds" },
      { name: "what is with all of these deck jokes?", tip: "156 Manifolds" },
      { name: "(hardcapped)", tip: "398 Manifolds" },
    ],
  },
  {
    name: "Aleph Upgrades",
    need: "Perform a Collapse",
    items: [
      { name: "The Singular Cardinal", tip: "Aleph upgrade 1" },
      { name: "The Benefits of Codependence", tip: "Aleph upgrade 2" },
      { name: "The Deep Dark", tip: "Aleph upgrade 3" },
      { name: "Hmm yes, the OP here is now OP", tip: "Aleph upgrade 4" },
      { name: "Wait, there's more than 4 upgrades?", tip: "Aleph upgrade 5" },
      { name: "Always has been", tip: "Aleph upgrade 6" },
      { name: "The Power of Two", tip: "Aleph upgrade 7" },
      { name: "scam + 1", tip: "Aleph upgrade 8" },
      { name: "No Ethical Consumption", tip: "Aleph upgrade 9" },
      { name: "These Challenges aren't dimensions", tip: "Aleph upgrade 10" },
    ],
  },
  {
    name: "Milestones",
    need: "Perform a Collapse",
    items: [
      { name: "As easy as falling over", tip: "Collapse" },
      { name: "Not as easy as falling over", tip: "2 Sluggish Milestones" },
      { name: "Costco sells Challenges now!", tip: "3 Sluggish Milestones" },
      { name: "The Factor Engine", tip: "4 Sluggish Milestones" },
      { name: "Won't need to click 100,000 times", tip: "5 Sluggish Milestones" },
      { name: "All Your Sluggish Are Belong To Us", tip: "6 Sluggish Milestones" },
      { name: "Back to basics", tip: "1 Baseless Milestone" },
      { name: "Slider goes brrrrrrrrrrrr", tip: "2 Baseless Milestones" },
      { name: "I Assure You It's Quite Based", tip: "3 Baseless Milestones" },
      { name: "All Your Baseless Are Belong To Us", tip: "4 Baseless Milestones" },
    ],
  },
  {
    name: "Singularity",
    need: "Reach every Sluggish Milestone",
    items: [
      { name: "A Soulless Singularity", tip: "Singularity 2" },
      { name: "Sweet 16", tip: "Singularity 16" },
      { name: "A Functioning Singularity", tip: "Singularity 20" },
      { name: "The answer to life, black holes, and everything", tip: "Singularity 42" },
      { name: "How Immature?", tip: "Singularity 69" },
      { name: "The Great Centurion", tip: "Singularity 100" },
      { name: "200: OK", tip: "Singularity 200" },
      { name: "404: SINGULARITY NOT FOUND", tip: "Singularity 404" },
      { name: "420 Blaze It", tip: "Singularity 420" },
      { name: "Enter the E", tip: "Singularity 616" },
    ],
  },
  {
    name: "Omega Challenges",
    need: "Unlock Omega Challenges",
    items: [
      { name: "Infinitely Challenging", tip: "Omega Challenge 1 once" },
      { name: "Double Trouble", tip: "Omega Challenge 2 twice" },
      { name: "Oh Baby a Triple!", tip: "Omega Challenge 3 three times" },
      { name: "How did pi get here?", tip: "Omega Challenge 4 $\\pi$ times" },
      { name: "Cinco de Mayo", tip: "Omega Challenge 5 five times" },
      { name: "Subliminal", tip: "$10^{10^{100}}$ decrementy in Omega Challenge 1 with Challenges 1 and 8" },
      { name: "Superliminal", tip: "$10^{10^{100}}$ decrementy in Omega Challenge 1 with Challenges 7 and 8" },
      { name: "The Challenging Eternity", tip: "24 Omega Challenge completions" },
      { name: "Redundancy", tip: "Omega Challenge 1 twelve times" },
      { name: "(softcapped)", tip: "Omega Challenge 6 1.1 times" },
    ],
  },
  {
    name: "Incrementyverse",
    need: "Enter the Incrementyverse",
    items: [
      { name: "Welcome to the E", tip: "Enter the Incrementyverse" },
      { name: "E for exponential", tip: "$10^{100000}$ Incrementy" },
      { name: "Double Exponential!", tip: "$10^{10^{10}}$ Incrementy" },
      { name: "Triple Exponential!!!", tip: "$10^{10^{10^{10}}}$ Incrementy" },
      { name: "R.I.P. balancing", tip: "$10\\uparrow\\uparrow 10$ Incrementy" },
      ...Array.from({ length: 5 }, () => ({ name: "Way too much", tip: "Too Many Incrementy" })),
    ],
  },
];

export const PORTAL_ACHIEVEMENTS = 90;

/** Ordinal Level thresholds on the stored ordinal at base b, highest first. */
/** Ordinal Level of ψ(Ω). */
export const PSI_LEVEL = 51;

export const ORDINAL_LEVELS: readonly [number, (b: number) => number][] = (
  [
    [1, () => 0], [2, (b) => b], [3, (b) => 2 * b], [4, (b) => 3 * b], [5, (b) => 4 * b], [6, (b) => b ** 2], [7, (b) => 2 * b ** 2],
    [8, (b) => b ** 3], [9, (b) => b ** 4], [10, (b) => b ** 10], [11, (b) => b ** b], [12, (b) => 2 * b ** b], [13, (b) => b ** (b + 1)],
    [14, (b) => 2 * b ** (b + 1)], [15, (b) => b ** (b + 2)], [16, (b) => b ** (b + 3)], [17, (b) => b ** (2 * b)], [18, (b) => b ** (2 * b + 1)],
    [19, (b) => b ** (3 * b)], [20, (b) => b ** (b * b)], [21, (b) => b ** (b * b) + b * b], [22, (b) => b ** (b * b + 1)], [23, (b) => b ** (b * b + b)],
    [24, (b) => b ** (2 * b * b)], [25, (b) => b ** (3 * b * b)], [26, (b) => b ** b ** 3], [27, (b) => b ** (2 * b ** 3)], [28, (b) => b ** b ** 4],
    [29, (b) => b ** b ** 5], [30, (b) => b ** b ** b], [31, (b) => b ** b ** b + b * b], [32, (b) => b ** (b ** b + 1)], [33, (b) => b ** (b ** b + b)],
    [34, (b) => b ** (2 * b ** b)], [PSI_LEVEL, () => PSI_START], [67, () => 5e270], [68, () => 8e270], [70, () => 1.2e271], [77, () => 1.3e271], [78, () => 2.4e271],
    [90, () => 3.6e271], [94, () => 3.7e271], [95, () => 3.8e271], [96, () => 4e271], [97, () => 7.2e271], [98, () => 7.6e271], [100, () => 1.08e272],
    [102, () => 1.09e272], [103, () => 2.16e272], [104, () => 3.24e272], [105, () => 3 ** 6 * PSI_START], [106, () => 3 ** 7 * PSI_START],
    [107, () => 3 ** 11 * PSI_START], [108, () => (3 ** 11 * 4 + 108) * 1e270], [109, () => (3 ** 11 * 8 + 108) * 1e270], [110, () => 3 ** 12 * PSI_START],
    [111, () => (3 ** 12 * 4 + 1) * 1e270], [112, () => 3 ** 13 * PSI_START], [113, () => 3 ** 15 * PSI_START], [114, () => 3 ** 16 * PSI_START],
    [115, () => 3 ** 24 * PSI_START], [116, () => 3 ** 25 * PSI_START], [117, () => 3 ** 38 * PSI_START], [118, () => 3 ** 38 * 8e270],
    [119, () => (3 ** 38 * 8 + 3 ** 12 * 4) * 1e270], [125, () => 3 ** 39 * PSI_START], [150, () => BHO], [151, () => 2 * BHO], [152, () => 41 * BHO],
    [153, () => 86 * BHO], [154, () => 342 * BHO],
  ] as [number, (b: number) => number][]
).reverse();
