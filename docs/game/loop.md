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
- Upgrade 16 is visible and locked. The content ends at the Bachmann–Howard ordinal.

## Deviations from Ordinal Markup

| Area | Ordinal Markup | Port |
| --- | --- | --- |
| Challenge 8 | Buying a Booster upgrade fails the Challenge | Booster upgrades cannot be bought |
| Max All autobuyer in Challenge 8 | Stops only at the Factor Shift cost | Also stops at the Challenge goal |
| Tier 2 without the Markup autobuyer | Max All progress accumulates without bound | The accumulator holds at one period |
| Arena | Absent | Vigor multiplies Tier 1 and Tier 2 by up to 1.80; perks add automatic Markup below `1e265`, automatic Factor Shift, and a head start |
| Dark Manifolds and decrementy upgrades | Unlocked after Collapse | Absent |

## Pacing

`npm run sim` plays a greedy bot at 6 clicks per second. The bot also plays the Arena, refunds Booster upgrades per Challenge, and abandons a Challenge after 15 minutes without a new OP record.

| Event | Time |
| --- | --- |
| First Markup | 0:00:18 |
| Factor Shift 1, 2, 3, 4 | 0:01:53, 0:08:18, 0:20:53, 0:41:20 |
| Factor Shift 5, 6, 7 | 1:43:52, 3:36:46, 9:40:51 |
| First Factor Boost | 19:23:34 |
| Factor Boost 6, 10, 15, 17 | 30:36, 49:08, 104:29, 252:44 |
| Challenge completions at 400 h | 3, 2, 1, 1, 0, 0, 0, 0 |

The bot completes no Challenge 5 to 8 run, so its late boosts are slower than in play.
