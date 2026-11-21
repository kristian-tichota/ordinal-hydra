# Main Loop

The main loop is a port of Ordinal Markup. The cost tables and time walls are unchanged.

## Hydra and Ordinal

The state is one counter `ord` and the base `b`. The hydra is the hereditary base-`b` tree of `ord`: a node of value `γ` hangs under its parent as the term `ω^γ`.

| Action | Effect on the hydra |
| --- | --- |
| Successor | One head sprouts at the root. |
| Maximize | A full last digit fuses into a taller neck. The Hardy number does not change. |
| Markup | The hydra pops and pays its value in base 10 as Ordinal Points. |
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
| Arena | Absent | Boons (`arena.md`) speed up Tier 1 and 2, Boosters, Incrementy, Challenge goals, and Cardinals within level caps; perks add automatic Markup below `1e265`, automatic Factor Shift, and a head start |

## Pacing

`npm run sim -- <hours>` plays `sim/bot`, a player that glances once per second, clicks 6 times per second, duels in the Arena with the strongest loadout, farms Incrementy with the Markup autobuyer off, and abandons a Challenge when its projected finish exceeds half of the last Factor Boost interval. `--sleep` adds 8 h offline per day, `--from boosts|collapse|singularity|omega|verse` starts from a prepared save, and `--quiet` prints only milestones. The bot is deterministic: `npm run gate` replays four pinned runs and fails when their output changes, so a gameplay-neutral change MUST pass it.

| Event | Time |
| --- | --- |
| First Markup | 0:00:19 |
| Factor Shift 1, 2, 3, 4 | 0:01:06, 0:06:42, 0:15:03, 0:31:28 |
| Factor Shift 5, 6, 7 | 1:21:18, 2:52:05, 8:16:13 |
| First Factor Boost | 17:07:13 |
| Factor Boost 6, 10, 15, 20 | 30:05, 38:15, 60:47, 396:06 |
| Challenge completions at 600 h | 3, 3, 3, 3, 1, 3, 3, 0 |

The Factor Boost costs match Ordinal Markup's mark table exactly; the wall after boost 15 is the original pacing.
