# Arena

The Arena is a second game beside the main loop, and its rewards raise the main game clock. A copy of the current hydra duels an opponent, and the main state does not change. The result is the counter at the end of the battle. A result that exceeds a stamina tier pays once: early tiers pay Laurels, later tiers pay Golden Apples. A duel that wins no tier rests the opponent for 30 s. The game shows no count before a duel.

## Battle Rule

The state is `(α, n)`. A head at the root is cut and `n` increases by 1. Any other cut replaces the trimmed parent by `r(n)` copies. With `r(n) = n` the final counter is the Hardy function `H_α(n₀)`. With a constant `r(n) = c` it is `n₀ + G_α(c)`, the hydra read in base `c`.

## Regrowth

- Steady rungs `2, 3, 5, 10, 100, 10¹⁰` regrow a constant. They follow the slow-growing hierarchy.
- Growing rungs `n, 2ⁿ` follow the Hardy hierarchy. They are far stronger, but most rules target growth.
- Rungs are ordered weakest first: `2 < … < 10¹⁰ < n < 2ⁿ`. A rule or charm that weakens regrowth moves one owned rung down, so a weakened `n` regrows the best owned constant.

## Opponents

| Opponent | Rules | Effect |
| --- | --- | --- |
| Hercules | — | `H_α(n₀)` |
| Orpheus | Lull | The counter starts at 1 and returns to 1 after each root neck; Rage has no effect |
| Iolaus | Torch | Root stumps never regrow; each root neck `ω^γ` adds `H_γ(n) + 1` |
| Medea | Drain | Regrowth one rung weaker |
| Apollo | Volley | Largest head first; the count is `n₀ + G_α(r(n₀))` |
| Geryon | Lull, Torch | Each root neck from 1, stripped of one level |
| Ladon | Drain, Volley | A drained `n` is the best constant, which Volley cannot touch; a drained `2ⁿ` is `n` |

Constant regrowth ignores Lull and Volley. The best loadout changes as rungs unlock, as Factor Shifts lower the base, and as the hydra grows; any loadout wins every tier of Orpheus, Iolaus, Medea, and Geryon on the `ψ` scale.

## Game Clock

The main game runs on a clock at 0.2 of real time: production, autobuyers, Challenge timers, records, and offline progress all advance by game time. The Sandals and Chariot boons raise the clock to at most 1.61. Real time drives Arena rest, the time played, and the offline limit; time estimates show real time.

## Laurels

- Laurels buy only Arena abilities: regrowth rungs, charms, and Rage. Each requires main-game progress: Markups, Factor Shifts, or Factor Boosts. Main-game bonuses use Golden Apples alone.
- Charms: Pitch ignores Torch, Lyre ignores Lull, Aegis ignores Volley. A worn charm that cancels a rule weakens regrowth one rung.
- Rage adds to the starting counter `n₀ = b + rage`.
- Refunds: the top steady rung, the top growing rung, the top Rage step, any charm, and any boon level return their currency at once, and every opponent then rests for 2 min of real time.
- Tiers unlock perks: hold-to-repeat, automatic Maximize, target ordinal, progress bar, time estimate, run-rate meter, head start, automatic Markup, automatic Factor Shift, and Challenge targets.

## Golden Apples

Golden Apples are held in boons, main-game bonuses that open with progress. The first tiers of the early opponents pay one apple beside their Laurel. Apples move between boons at any time; the tiers pay fewer apples than all boons hold, so the choice follows the current wall.

| Boon | Opens | Per level | Levels |
| --- | --- | --- | --- |
| Vigor | Start | Tier 1 and Tier 2 ×1.05 | 12 |
| Fleece | Factor Boosts | Boosters +5% | 4 |
| Ambrosia | Incrementy | Incrementy ×3 | 3 |
| Thread | Challenges | Challenge goals below the `ψ` scale ÷10 | 3 |
| Crown | Collapse | Cardinals +25% | 4 |
| Sandals | Start | Clock ×(level + 1) | 4 |
| Chariot | Start | Clock ×1.1 | 5 |

## Evaluation

Counts are exact up to `1e300`, then towers `10↑↑h`, then symbols `H_α(m)`. Beyond `ε₀` the slow-growing count is approximated by its fast-growing index.
