# Main Loop

The main loop is a port of Ordinal Markup. The cost tables are unchanged, but the game clock runs at a fifth of real time until tree leaves raise it (`tree.md`).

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

`npm run sim -- <hours>` plays `sim/bot`, a player that glances once per second and clicks 6 times per second. Up to the Singularity it decides by playing copies of the game ahead (`sim/bot/foresight.ts`): the Booster build after each Factor Boost, the Challenge and build whose completion and the next Factor Boost end soonest, whether a Sluggish Milestone attempt is worth its time, and whether more Factor Boosts earn more Cardinals per second than a Collapse now. In the Collapse layer it converts ℵ into ℵω for autobuyers and Aleph upgrades, holds the Collapse that grinds Boosters for the Singularity, and farms decrementy in Challenge 8 when its completions gate an upgrade. From the Singularity on, the bot follows the community guide as a script (`sim/bot/singularity.ts` with `functions.ts` and `eight.ts`, `omega.ts`, `verse.ts`): Function builds by Singularity level with Refund Point respecs, Challenge 8 climbs that respec at the cap for decrementy, OP, and the goal, Omega Challenges in rotation with Incrementy banks at the level the ordinal reaches, decrementy runs in Omega Challenge 1 at base 3, and Challenge 9 by hand. From Singularity level 616 it holds ℵω until the portal's levels are in reach, starts only Omega Challenges 2 and 5, decrementy runs, and Challenge 9 within 45 h after a harvest, harvests Collapses after 60 h, and farms while decrementy growing as its 0.49th power reaches the next Dark Manifold level within 72 h. It enters the Incrementyverse once a copy of the game shows Incrementy outgrowing the Doubler cost there, and the run stops when the game ends. Past the Singularity unlock the bot advances the game in 250 ms steps instead of 50 ms.

Flags: `--om` (Ordinal Markup reference: clock ×1, no Arena, puzzles, or tree leaves), `--casual`, `--no-arena`, `--sleep` (8 h offline per day), `--from boosts|collapse|singularity|omega|verse`, `--plan <name>` (tree planner in `sim/bot/tree.ts`), `--no-puzzles`, `--save <dir>` (a save at each first milestone), `--load <save>`, and `--quiet`. The bot is deterministic: `npm run gate` replays four pinned runs and fails when their output changes, so a gameplay-neutral change MUST pass it.

Continuous play from a new save, in hours (`--om` against the default; the reference run was measured to the Omega Challenges):

| Event | Reference | Strongest |
| --- | --- | --- |
| Base 3, first Factor Boost | 11.0, 14.0 | 4.6, 5.2 |
| Factor Boost 12, 18, 24 | 28.8, 68.8, 186.6 | 9.8, 23.5, 45.4 |
| First Collapse | 261.8 | 52.6 |
| Sluggish Milestones ≤ 20, 15, 12, 10, 1 | 353, 401, 483, 577, 605 | 106, 124, 132, 159, 175 |
| Singularity, level 20, 42 | 622, 909, 1205 | 181, 243, 299 |
| Omega Challenges, level 100 | 4023, – | 456, 520 |
| Level 616 and the 90 portal achievements | – | 1441 |

Past the portal achievements, the bot reaches 10⁵⁴⁰ best Incrementy, but its Dark Manifold and ℵω levels reach only about 241 in the 400 h after level 616, below the 245 the portal needs, so no run reaches the end from a new save. From a prepared portal save, `--from verse` ends the game after 95.4 h (reference) and 21.1 h (strongest). Factor Shifts 2 to 4 are slower than the reference because the clock starts at ×0.2.
