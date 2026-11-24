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

`npm run sim -- <hours>` plays `sim/bot`, a player that glances once per second, clicks 6 times per second, duels every 30 s with the strongest loadout, farms Incrementy with the Markup autobuyer off, and abandons a Challenge when its projected finish exceeds half of the last Factor Boost interval; its patience runs on game time. `--casual` duels every 2 min with the top rung and no charms, `--no-arena` never duels, `--sleep` adds 8 h offline per day, `--from boosts|collapse|singularity|omega|verse` starts from a prepared save with the Arena a casual player has won by then, `--plan <name>` picks the tree planner (`sim/bot/tree.ts`, default `watcher`), `--no-puzzles` skips puzzles (otherwise one open puzzle per 30 min), and `--quiet` prints only milestones. The bot is deterministic: `npm run gate` replays four pinned runs and fails when their output changes, so a gameplay-neutral change MUST pass it.

The reference column runs the clock at ×1 without the Arena, which is Ordinal Markup's pacing.

| Event | Reference | Strongest | Casual | No Arena |
| --- | --- | --- | --- | --- |
| Factor Shift 2, 4 | 0:06, 0:32 | 0:08, 0:39 | 0:10, 0:43 | 0:20, 2:36 |
| Factor Shift 5, 7 | 1:30, 10:58 | 1:23, 6:11 | 1:37, 7:06 | 7:24, 54:34 |
| First Factor Boost | 23:40 | 11:54 | 13:12 | 117:47 |
| Factor Boost 6, 10, 15 | 43:53, 58:16, 105:24 | 20:40, 25:47, 40:51 | 22:14, 26:58, 42:01 | 214:55, 305:33, 557:26 |
| Factor Boosts at 600 h | 16 | 21 | 21 | 15 |

From Collapse on, casual Arena play runs about 2× faster than the reference, and from the Singularity on 1.6× faster; without the Arena every stage is 5× slower. Manual clicks are not slowed, so the first Factor Shift takes about one minute in every column.
