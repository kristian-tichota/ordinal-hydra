/** Released versions, newest first, each with its date and short notes. */
export const UPDATES: readonly { readonly version: string; readonly date: string; readonly notes: readonly string[] }[] = [
  {
    version: "0.8.3",
    date: "10 Dec 2026",
    notes: [
      "Hydra: smoother contortions toward the BHO; side branches stay close to their parent instead of stretching into long arcs",
      "Hydra: label mini-hydras turn smoothly with their host instead of snapping when the hydra changes",
      "Hard reset: also asks for a typed phrase in an overlay that blurs the game",
      "Boosters: named upgrade presets buy their upgrades in a set order until Boosters run out and show their total cost",
      "Boosters: a breathing blue dot beside the Incrementy sub-tab marks an affordable Incrementy upgrade or Manifold",
      "Hydra: fast Factor Boost and Collapse loops hold the loop's highest hydra and header ordinal, with one small pulse per cycle, at most five a second; moving the Singularity level shows the new peak at once",
      "Automation: Max All and Markup rows stay in place while Collapses re-buy their upgrades",
    ],
  },
  {
    version: "0.8.2",
    date: "10 Dec 2026",
    notes: [
      "Challenge 8: keeps bought Max All and Markup autobuyers instead of refunding them on entry",
      "Sluggish Milestones: states the 1-Boost Tier 1 ≤ 0.01 Markup autobuyer rule and its Challenge 8 exception",
    ],
  },
  {
    version: "0.8.1",
    date: "10 Dec 2026",
    notes: [
      "Hydra: fixed a regression where carried heads retracted downward instead of merging upward into the grown branch",
      "Hydra: fixed oversized front copies, exploding mid-game segments, and left-right seesaw shifts on fast carries",
      "Arena: merged rules inline into Duels with demos, clearer wording, and clearer currency names and icons (Shields, Trophies, Pieces)",
    ],
  },
  {
    version: "0.8",
    date: "10 Dec 2026",
    notes: [
      "Hydra: merging copies slide onto each other instead of flying upward",
      "Hydra: crowded copies recede behind the front copy, which shows their exact count",
      "Hydra: heads merge into the larger branch, which swells as its count rises",
      "Hydra: smoother, more natural growth overall",
      "Plainer names: Arena opponents, abilities, perks, currencies and tree leaves are named by what they do",
    ],
  },
  {
    version: "0.7",
    date: "10 Dec 2026",
    notes: ["Settings: past ψ(Ω) the header can count with the slow-growing G instead of the Hardy H"],
  },
  {
    version: "0.6",
    date: "8 Dec 2026",
    notes: [
      "Story: an opening that teaches the hydra's rule and fights a battle past Graham's number",
      "Journal: reread the story and replay each tutorial part alone",
      "Story: a sound switch beside Skip and a short fade back into the game",
    ],
  },
  {
    version: "0.5",
    date: "8 Dec 2026",
    notes: ["Diagonalize no longer flickers on large ψ ordinals; it names the next ordinal only early on, while pressed by hand", "Options: Updates page", "Settings: turn off Tidy garden inside Challenges", "New saves start with sound on"],
  },
  {
    version: "0.4.2",
    date: "7 Dec 2026",
    notes: ["Automation menu: switches for Tidy garden and Second nature"],
  },
  {
    version: "0.4.1",
    date: "6 Dec 2026",
    notes: [
      "Steady Markup button; Booster upgrades show their effects",
      "Key Booster upgrades unlock by total Boosters earned",
      "ψ puzzles stay open after the ordinal resets",
      "Surplus Golden Apples and Lemmas buy two more Root levels",
      "The ordinal holds at its last mark past the end",
      "Quick puzzle finish restored, slightly slower",
    ],
  },
  {
    version: "0.4",
    date: "5 Dec 2026",
    notes: [
      "The top toy unlocks on the first Collapse",
      "A notice explains when WebGL is missing",
      "Sound starts off",
      "The stage holds still while the header changes",
      "Puzzle finish spends unused cuts and counts the last heads",
    ],
  },
  {
    version: "0.3",
    date: "3–4 Dec 2026",
    notes: [
      "Tabs: the open tab is named; main and side games are split",
      "Automation gathered into one menu",
      "Notation applies everywhere and switches live",
      "Narrow windows and split view fit every page",
      "Challenge 8 completions past three are counted",
      "Playground: delta kite, toys stay on stage, hydras fetch fallen toys",
    ],
  },
  {
    version: "0.2",
    date: "2 Dec 2026",
    notes: [
      "Dummy: large hydras fold into stacks and receding necks",
      "Dummy: a symbol arc on each node replaces the tool bar",
      "Dummy: exact undo; builds capped at the largest ordinal met",
      "Dummy regrowth: 0, 1, 2, Counter, and root law",
    ],
  },
  {
    version: "0.1",
    date: "1 Dec 2026",
    notes: ["First release on GitHub Pages", "ψ copies split within the head cap", "The Dummy shows its written Buchholz term"],
  },
];
