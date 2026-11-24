# Main Loop

The main loop is a port of Ordinal Markup. The cost tables are unchanged, but the game clock runs at a fifth of real time until the Arena raises it (`arena.md`).

## Hydra and Ordinal

The state is one counter `ord` and the base `b`. The hydra is the hereditary base-`b` tree of `ord`: a node of value `γ` hangs under its parent as the term `ω^γ`.

| Action | Effect on the hydra |
| --- | --- |
| Successor | One head sprouts at the root. |
| Maximize | A full last digit fuses into a taller neck. The Hardy number does not change. |
| Markup | The hydra pops and pays its base-10 value as OP; past `ε₀` it diagonalizes `ψ` upward without resetting. |
| Factor Shift | The base decreases by 1 and one Factor is added. |
| Factor Boost | Everything resets for Boosters. |

The header shows `H_α(b)`, the length of the Kirby–Paris battle that starts at counter `b`.

## Layers in Scope

- Tier 1 automation, Factors, seven Factor Shifts, and the Dynamic Factor.
- The jump from `ω^(ω^ω)` at base 3 to the `ψ` scale, where one unit is `1e270`.
- Factor Boosts, the 16 Booster upgrades, Tier 2 automation, and Challenges 1–8.
- Incrementy (upgrade 8) grows on the `ψ` scale and multiplies Tier 2. Upgrade 12 adds six Incrementy upgrades and Manifolds, which multiply the Dynamic Factor and its cap.
- Upgrade 16 starts the Collapse layer, described in `collapse.md`.

## Deviations from Ordinal Markup

| Area | Ordinal Markup | Port |
| --- | --- | --- |
| Challenge 8 | Buying a Booster upgrade fails the Challenge | Booster upgrades cannot be bought |
| Max All autobuyer in Challenge 8 | Stops only at the Factor Shift cost | Also stops at the Challenge goal |
| Tier 2 without the Markup autobuyer | Max All progress accumulates without bound | The accumulator holds at one period |
| Post-`ε₀` Markup | Alternates Markup (resetting `ord` to `0`) and Max All | Single-button Diagonalize keeps `ord` and syncs Tier 1; Tier 1 passively diagonalizes at `max(0.25, log₁₀(Tier 1)/6)/s` until both Tier 2 autobuyers are owned |
| Game clock | Real time | ×0.2, raised by the tree (`tree.md`) |
| Arena and puzzles | Absent | Golden Apples and Lemmas buy tree leaves (`tree.md`) that speed the clock, Tier 1 and 2, Dynamic Factor growth, Incrementy, and Cardinals; perks add automatic Markup below `1e265`, automatic Factor Shift, and a head start |

## Pacing

`npm run sim -- <hours>` plays `sim/bot`, a player that glances once per second and clicks 6 times per second. It decides by playing copies of the game ahead: the Booster build after each Factor Boost, the Challenge and build whose completion and the next Factor Boost end soonest, whether a Sluggish Milestone attempt is worth its time, and whether more Factor Boosts earn more Cardinals per second than a Collapse now. It saves Incrementy for one-time upgrades, holds Markups while the ordinal nears ω^ω^ω at base 3, and farms decrementy in Challenge 8 after a failed milestone attempt.

Flags: `--om` (Ordinal Markup reference: clock ×1, no Arena, puzzles, or tree leaves), `--casual`, `--no-arena`, `--sleep` (8 h offline per day), `--from boosts|collapse|singularity|omega|verse`, `--plan <name>` (tree planner in `sim/bot/tree.ts`), `--no-puzzles`, `--save <dir>` (a save at each first milestone), `--load <save>`, and `--quiet`. The bot is deterministic: `npm run gate` replays four pinned runs and fails when their output changes, so a gameplay-neutral change MUST pass it.

Continuous play from a new save, in hours (`--om` against the default):

| Event | Reference | Strongest |
| --- | --- | --- |
| Base 3, first Factor Boost | 11.0, 14.0 | 4.8, 5.4 |
| Factor Boost 12, 18, 24 | 28.8, 77.6, 177.5 | 10.1, 26.4, 48.3 |
| First Collapse (after the Incrementy 1e27 wall) | 252.7 | 55.5 |
| Sluggish Milestones ≤ 20, 15, 12, 10 | 392, 447, 485, 610 | 111, 150, 202, 221 |

The longest single Factor Boost gaps are 75 h, 40 h, and 15 h in the reference against 7.2 h, 6.3 h, and 4.8 h with the strongest play. Neither run reaches the last Sluggish Milestone, so later layers are measured only from prepared saves. Factor Shifts 2 to 4 are slower than the reference because the clock starts at ×0.2.
