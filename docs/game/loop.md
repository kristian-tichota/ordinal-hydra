# Main Loop

The main loop is a port of Ordinal Markup. The cost tables are unchanged, but the game clock runs at a fifth of real time until tree leaves raise it (`tree.md`).

## Hydra and Ordinal

The state is one counter `ord` and the base `b`. The hydra is the hereditary base-`b` tree of `ord`: a node of value `γ` hangs under its parent as the term `ω^γ`.

| Action | Effect on the hydra |
| --- | --- |
| Successor | One head sprouts at the root. |
| Maximize | A full last digit fuses into a taller neck. The Hardy number does not change. |
| Markup | The hydra pops and pays its base-10 value as OP; past `ε₀` it raises the `ψ` ordinal one step without resetting. |
| Factor Shift | The base decreases by 1 and one Factor is added. |
| Factor Boost | Everything resets for Boosters. |

The header shows `H_α(b)`, the length of the Kirby–Paris battle that starts at counter `b`. Once the hydra has passed `ψ(Ω)`, the Header count setting switches it to `G_α(b)`: the root heads cut when every cut regrows `b` copies, along the hydra's own cuts. Below `ψ(Ω)` this is the value of `α` in base `b`. The value shows while a fixed work budget reaches it, up to about `ψ(Ω·ω^ω)` on the `ψ` scale; past that only `G_α(b)` shows.

## Layers in Scope

- Tier 1 automation, Factors, seven Factor Shifts, and the Dynamic Factor.
- The jump from `ω^(ω^ω)` at base 3 to the `ψ` scale, where one unit is `1e270`.
- Factor Boosts, the 16 Booster upgrades, Tier 2 automation, and Challenges 1–8.
- Incrementy (upgrade 8) grows on the `ψ` scale and multiplies Tier 2. Upgrade 12 adds six Incrementy upgrades and Manifolds, which multiply the Dynamic Factor and its cap.
- Upgrade 16 starts the Collapse layer, described in `collapse.md`.

## Deviations from Ordinal Markup

| Area | Ordinal Markup | Port |
| --- | --- | --- |
| Challenge 8 | Refunds paid Booster upgrades; buying one fails the Challenge | Keeps bought Max All and Markup autobuyers; paid upgrades cannot be bought; idle Markup skips Challenge 8 |
| Unlock upgrades (4, 8, 12, 16, 20, 24) | Need unspent Boosters | Need Boosters earned, spent or not |
| Max All autobuyer in Challenge 8 | Stops only at the Factor Shift cost | Also stops at the Challenge goal |
| Tier 2 without the Markup autobuyer | Max All progress accumulates without bound | The accumulator holds at one period |
| Post-`ε₀` Markup | Alternates Markup (resetting `ord` to `0`) and Max All | The Markup button keeps `ord` and syncs Tier 1; Tier 1 passively runs `max(0.25, log₁₀(Tier 1)/6)` Markups per second until both Tier 2 autobuyers are owned |
| Game clock | Real time | ×0.2, raised by the tree (`tree.md`) |
| Arena and puzzles | Absent | Trophies and Pieces buy tree leaves (`tree.md`) that speed the clock, Tier 1 and 2, Dynamic Factor growth, Incrementy, and Cardinals; perks add automatic Markup below `1e265`, automatic Factor Shift, and a head start |

## Pacing

`npm run sim -- <hours>` plays `sim/bot`, a player that glances once per second and clicks 6 times per second. Up to the Singularity it decides by playing copies of the game ahead (`sim/bot/foresight.ts`): the Booster build after each Factor Boost, the Challenge and build whose completion and the next Factor Boost end soonest, whether a Sluggish Milestone attempt is worth its time, and whether more Factor Boosts earn more Cardinals per second than a Collapse now. In the Collapse layer it converts ℵ into ℵω for autobuyers and Aleph upgrades, holds the Collapse that grinds Boosters for the Singularity, and farms decrementy in Challenge 8 when its completions gate an upgrade. From the Singularity on, the bot follows the community guide as a script (`sim/bot/singularity.ts` with `functions.ts` and `eight.ts`, `omega.ts`, `verse.ts`): Function builds by Singularity level with Refund Point respecs, Challenge 8 climbs that respec at the cap for decrementy, OP, and the goal, Omega Challenges in rotation with Incrementy banks at the level the ordinal reaches, decrementy runs in Omega Challenge 1 at base 3, and Challenge 9 by hand. From Singularity level 616 it holds ℵω until the portal's levels are in reach, starts only Omega Challenges 2 and 5, decrementy runs, and Challenge 9 within 45 h after a harvest, harvests Collapses after 60 h, and farms while decrementy growing as its 0.49th power reaches the next Dark Manifold level within 72 h. It enters the Incrementyverse once a copy of the game shows Incrementy outgrowing the Doubler cost there, and the run stops when the game ends. Past the Singularity unlock the bot advances the game in 250 ms steps instead of 50 ms.

Flags: `--om` (Ordinal Markup reference: clock ×1, no Arena, puzzles, or tree leaves), `--casual`, `--no-arena`, `--sleep` (8 h offline per day), `--from boosts|collapse|singularity|omega|verse`, `--plan <name>` (tree planner in `sim/bot/tree.ts`), `--no-puzzles`, `--save <dir>` (a save at each first milestone), `--load <save>`, and `--quiet`. The bot is deterministic: `npm run gate` replays four pinned runs and fails when their output changes, so a gameplay-neutral change MUST pass it.

Continuous play from a new save, in hours of play (`--om` against the default, both to the end of the game):

| Event | Reference | Strongest |
| --- | --- | --- |
| Base 3, first Factor Boost | 11.0, 14.0 | 3.3, 3.8 |
| Factor Boost 12, 18, 24 | 28.8, 68.8, 186.6 | 7.3, 15.7, 25.9 |
| First Collapse | 261.8 | 30.0 |
| Sluggish Milestones ≤ 20, 15, 12, 10, 1 | 353, 401, 483, 577, 605 | 80, 91, 109, 142, 174 |
| Singularity, level 20, 42 | 622, 834, 1192 | 180, 241, 305 |
| Omega Challenges, level 100 | 1931, 2022 | 418, 473 |
| Level 200, 404, 616 | 4698, 6521, 7162 | 981, 1499, 1643 |
| Incrementyverse, end of the game | 10049, 10143 | 2104, 2121 |

In game time the strongest run needs 9966 h to the end against the reference's 10143 h, so the tree, puzzles, and Arena act almost entirely through the clock. After level 616 both runs spend most of their time raising Dark Manifold and ℵω levels to the 240 the portal needs. From a prepared portal save, `--from verse` ends the game after 94.4 h (reference) and 20.9 h (strongest). Factor Shifts 2 to 4 are slower than the reference because the clock starts at ×0.2.
