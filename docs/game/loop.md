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
- Upgrades 8, 12 and 16 are visible and locked.
- The content ends at the Bachmann–Howard ordinal.

## Pacing

`npm run sim` plays a greedy bot at 6 clicks per second. The bot also plays the Arena.

| Event | Time |
| --- | --- |
| First Markup | 0:00:18 |
| Factor Shift 1, 2, 3, 4 | 0:01:53, 0:08:18, 0:20:53, 0:41:20 |
| Factor Shift 5, 6, 7 | 1:43:52, 3:36:46, 9:40:51 |
| First Factor Boost | 19:23:34 |
| Factor Boost 2, 6, 8 | 30:40, 31:54, 71:39 |

The bot does not enter Challenges, so later boosts are slower than in play.
