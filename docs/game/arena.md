# Arena

The Arena is a second game beside the main loop. A copy of the current hydra duels an opponent, and the main state does not change. The result is the counter at the end of the battle. A result that exceeds a stamina tier pays Laurels once.

## Battle Rule

The state is `(α, n)`. A head at the root is cut and `n` increases by 1. Any other cut replaces the trimmed parent by `r(n)` copies. With `r(n) = n` the final counter is the Hardy function `H_α(n₀)`.

## Opponents

| Opponent | Style | Count |
| --- | --- | --- |
| Hercules | Smallest head first | `H_α(n₀)` |
| Orpheus | The counter resets after every root neck | `n₀ + Σ kᵢ·(H_{ω^γᵢ}(n₀) − n₀)` |
| Iolaus | Root stumps never regrow | Each neck `ω^γ` maps `n` to `H_γ(n) + 1` |
| Medea | Regrowth drops one rung | Hercules count with the previous regrowth |
| Apollo | Largest neck first | `n₀ + G_α(r(n₀))`, the slow-growing hierarchy |

With constant regrowth `c` every count equals `n₀ + G_α(c)`, the ordinal read in base `c`. With `c = 10` this value is the Ordinal Points value.

## Abilities and Rewards

- Regrowth ladder: `2, 3, 5, 10, n, 2ⁿ`. Any owned rung can be selected.
- Rage adds to the starting counter `n₀ = b + rage`.
- Vigor multiplies Tier 1 and Tier 2 by 1.05 per level, up to 12 levels.
- Each ability step requires main-game progress: Markups, Factor Shifts, or Factor Boosts.
- Fixed tiers unlock perks: hold-to-repeat, automatic Maximize, target ordinal, progress bar, time estimate, run-rate meter, head start, automatic Markup, automatic Factor Shift, and Challenge targets.

## Evaluation

Counts are exact up to `1e300`, then towers `10↑↑h`, then symbols `H_α(m)`. Beyond `ε₀` the slow-growing count is approximated by its fast-growing index.
