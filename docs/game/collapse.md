# Collapse

Collapse is the prestige layer after Factor Boosts. It is a port of Ordinal Markup up to, but excluding, the Singularity.

## Reset and Reward

- Booster upgrade 16 (324 Boosters, 22 Challenge completions) performs the first Collapse for `⌊√max(B − 24, 2)⌋` Cardinals, where `B` is the Factor Boost count.
- Later Collapses require the Bachmann–Howard ordinal in OP or the ordinal, or 25 Factor Boosts. They pay `⌊max(B − 24, 1)^e(t)⌋` Cardinals, where `e(t) = 0.5 + 0.8·(5 − log₁₀ clamp(t, 10³, 10⁵))^1.5` and `t` is the time in this Collapse in seconds. The best value of the run is kept.
- A Collapse resets Factor Boosts, Challenge completions, Booster upgrades except the right column, and Incrementy. It keeps Cardinals, ℵ, and Tier 3 automation.
- Reset without Cardinals restarts the Collapse only before its peak (the BHO or 25 Factor Boosts), as in Ordinal Markup.

## Cardinals

| Assigned to | Power gain per second | Multiplies |
| --- | --- | --- |
| ℵ₀ | `p^max(2, √log₁₀ p)` | Tier 1 |
| ℵ₁ | same | Tier 2 |
| ℵ₂ | same | OP from Markup and passive OP |

Each multiplier is `log₁₀(power + 10)`. One of each ℵ converts to one ℵω, which buys Aleph upgrades and Tier 3 automation. The first Cardinal a save ever assigns must go to ℵ₁, as in Ordinal Markup. Distribute All is exempt.

## Sluggish Milestones

The fewest Factor Boosts at any Collapse unlock milestones at ∞, 20, 15, 12, 10, and 1 Factor Boosts. Each adds one Booster. The milestones grant passive OP inflow, reduced rewards for uncompleted Challenges, a lower Markup requirement, Tier 3 automation, and autobuyers. The Booster upgrade autobuyer skips upgrade 10 outside Challenges 4, 6, and 7 and buys nothing in Challenge 8. Both rules are switches, on by default.

## Large Numbers

Cardinals, ℵ, ℵω, Incrementy, and Arena counts use `break_eternity.js`. OP and the ordinal stay doubles because the Ordinal Markup formulas encode the `ψ` scale in doubles.

## Deviations from Ordinal Markup

| Area | Ordinal Markup | Port |
| --- | --- | --- |
| First Collapse | 15 s animation; a reload aborts it | Immediate |
| Best Cardinal value | Ratchets in the render function | Ratchets in the game tick |
| Tier 3 and bulk Factor Boosts | Depend on the tick length | Run in 50 ms steps online; each offline chunk is one step, as in Ordinal Markup |
| Incrementy upgrades after Collapse | Reset to plain numbers and break purchases | Reset to zero |
