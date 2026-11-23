# Arena

The Arena is a second game beside the main loop, and its rewards raise the main game clock. A copy of the current hydra duels an opponent, and the main state does not change. The result is the counter at the end of the battle. A duel fights for the lowest unwon goal on either ladder and wins at most that one tier; a won tier pays once: early tiers pay Laurels, later tiers pay Golden Apples. A duel that wins no tier rests the opponent for 30 s. The main game, its clock and all rest timers pause while a duel animation plays. A duel pays its tier, or rests the opponent, only when the animation ends; a duel left unfinished pays nothing. The game shows no count before a duel. Each opponent and charm has one terse hint line; the duel animations show the rest (`docs/ui/view.md`), and a worn charm changes the `r(n)` on the row of the opponent it counters.

## Battle Rule

The state is `(α, n)`. A head at the root is cut and `n` increases by 1. Any other cut replaces the trimmed parent by `r(n)` copies. With `r(n) = n` the final counter is the Hardy function `H_α(n₀)`. With a constant `r(n) = c` it is `n₀ + G_α(c)`, the slow-growing hierarchy. Steady rungs `2, 3, 5, 10, 100, 10¹⁰` regrow a constant; growing rungs `n, 2ⁿ` follow `n`. Rungs form one ladder, weakest first, across both rows: a rule or charm that weakens regrowth moves one owned rung down, so `n` falls to the highest owned steady rung, and below the lowest owned rung regrowth is 1. Each opponent row shows its tiers won, its next goal, and the regrowth and `n₀` its duel starts from.

## Opponents

| Opponent | Rules | Effect below the `ψ` jump |
| --- | --- | --- |
| Heracles | — | `H_α(n₀)` |
| Orpheus | Lull | The counter starts at 1 and returns to 1 after each root neck |
| Iolaus | Torch | Root stumps never regrow; each root neck `ω^γ` adds `H_γ(n) + 1` |
| Medea | Drain | Regrowth one owned rung lower |
| Apollo | Volley | Largest root neck first; the count is `n₀ + G_α(r(n₀))` |
| Hermes | Lull, Torch | Each root neck from 1, stripped of one level |
| Philoctetes | Drain, Volley | A drained `n` is the best constant, which Volley cannot touch |

Constant regrowth ignores Lull and Volley. The best loadout changes as rungs unlock, as Factor Shifts lower the base, and as the hydra grows.

## Super-Opponents

On the `ψ` scale the hydra is a Buchholz term `T`, and every opponent becomes a super-opponent with a second ladder of new rewards. A toast and the opponent rows announce the change.

- A cut head of label `ν + 1` becomes `r(n)` nested copies of its nearest ancestor of label `≤ ν`, relabelled `ν`. This follows Buchholz's fundamental sequences, so `r(n) = n` counts `H_T(n₀)` and a constant counts `n₀ + G_T(c)`. The animation draws at most 16 nested copies per graft, fewer near a depth of 20, where the animation stops.
- Lull with `n` counts `1 + ` the root necks, with `2ⁿ` about `H_T(2)`. Torch lowers the count by about one counter step. Volley freezes the counter: `n₀ + G_T(r(n₀))`. Drain also turns `Ω₂` necks into `Ω` necks.
- `G` is ranked against `H` by the Girard–Wainer level shift. Past the BHO, `G_T` ranks as `H` at `ψ₀` of the argument with `Ω₂ → Ω`, `ψ₁ → ψ₀`, and `Ω → ω`. Below the BHO it ranks as `f` at `log_Ω` of the argument with `Ω → ω`, from `f₃` at `ε₀`.
- The ladders span the Collapse (marks up to the BHO), the Singularity (up to `BHO·20`), and the Omega Challenges (up to `BHO·57`). Philoctetes's goals are slow-growing; past the BHO, Medea needs Moly and Philoctetes needs Moly and Aegis.

## Game Clock

The main game runs on a clock at 0.2 of real time: production, autobuyers, Challenge timers, records, and offline progress all advance by game time. The Sandals and Chariot boons raise the clock to at most 1.95, and Thread to at most 3.81 in a Challenge before the first Collapse. The puzzle Theorems raise it further (`puzzles.md`). A clock chip in the header shows the total; it rings gold while a Challenge raises it and bounces when it rises. Real time drives Arena rest, the time played, and the offline limit; time estimates show real time.

## Laurels and Golden Apples

- Laurels buy only Arena abilities: regrowth rungs, charms, and Rage. Each requires main-game progress. Charms: Hydria ignores Torch, Lyre ignores Lull, Aegis ignores Volley, Moly ignores Drain. A worn charm costs one owned rung only against an opponent whose rule it cancels; Drain costs one more. Rage is not a charm and costs no rung: it adds up to 64 to the starting counter `n₀ = b + rage`, which Lull resets to 1 unless Lyre is worn. Moly and Rage +64 need the super-opponents.
- Golden Apples are held in boons, main-game bonuses that open with progress, and move between boons at any time. The tiers pay fewer apples than all boons hold, so the choice follows the current wall.
- Refunds of the top rung, the top Rage step, a charm, or a boon level return their currency at once; every opponent then rests for 2 min of real time. Some tiers unlock perks of convenience; each earned perk is a switch in the Perks grid that shows its effect on hover.

| Boon | Opens | Per level | Levels |
| --- | --- | --- | --- |
| Vigor | Start | Tier 1 and Tier 2 ×1.05 | 12 |
| Horae | Factor Boosts | Dynamic Factor growth ×(level + 1); its cap is unchanged | 4 |
| Ambrosia | Incrementy | Incrementy ×3 | 3 |
| Thread | Challenges | Clock ×1.25 in a Challenge before the first Collapse | 3 |
| Crown | Collapse | Cardinals +25% | 4 |
| Sandals | Start | Clock ×(level + 1) | 4 |
| Chariot | Start | Clock ×1.1 | 7 |

Counts are exact up to `1e300`, then towers `10↑↑h`, then symbols `H_α(m)`, `H_T(m)`, and `G_T(c)`.
