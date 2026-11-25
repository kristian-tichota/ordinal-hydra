# Arena

The Arena runs duels on a copy of the current hydra without modifying main-game state, and its rewards raise the main game clock. Arena access MUST remain blocked during Challenges and Omega Challenges while earned perks remain active. Each duel fights for the lowest unwon goal across regular and super ladders, paying Laurels or Golden Apples once when the duel animation ends. A duel that wins no tier rests that opponent for 30 s. The game MUST NOT display a pre-duel count preview or mathematical formulas in Arena hints.

## Build Axes

A battle starts from state `(α, n)`. Cutting a bare root head adds 1 to `n`; cutting a deeper head grafts `r` copies of the trimmed parent. Players combine three independent axes:

- **Regrowth**: Steady constants (`2, 3, 5, 10, 100, 10¹⁰`), Hardy (`r = n`), or Chorus (`r = W`, the surviving root neck count).
- **Gift**: Ranks `+0..+64` spent either as Rage (`n₀ = base + k`) or as Brood (`+k` bare root heads, `n₀ = base`). Owned Steady rungs and Gift ranks dial freely without cooldown.
- **Aspects** (at most one active): **Hydria** increments `n` on every cut and halves regrowth; **Spire** lifts the hydra onto one stem (`ω^α`) with `n₀ = 1`; **Aegis** forces breadth-first canopy cutting (necks before bare heads); **Moly** unfurls the largest neck once at `n₀` before opponent rules apply.

## Opponents

| Opponent | Rules | Rule behavior |
| --- | --- | --- |
| Heracles | — | Standard cuts (`H_α(n₀)` under `r = n`) |
| Orpheus | Lull | Starts `n = 1` and resets `n` to 1 after each root neck |
| Iolaus | Torch | Depth-2 cuts add 1 to `n` without grafting copies |
| Medea | Blood-Price | Regrowing `r` drains `⌈r/3⌉` from `n`; `n ≤ 0` collapses the duel |
| Apollo | Volley | Breadth-first canopy cutting (necks before bare heads) |
| Nemesis | Hubris | Divides regrowth by entering `n₀` (captured before Lull) |
| Hermes | Lull, Hubris | Resets `n` per root neck and divides regrowth by entering `n₀` |
| Philoctetes | Blood-Price, Volley | Breadth-first cutting with counter drain on regrowth |

## Super-Opponents

On the `ψ` scale the hydra is a Buchholz term `T`, and all eight opponents gain a second ladder spanning Collapse, Singularity, and Omega Challenges. Cutting a `ν + 1` head grafts `r` nested copies of its nearest ancestor of label `≤ ν`, relabelled `ν`. Slow-growing results `G_T(c)` rank against `H_T` by the Girard–Wainer level shift.

## Game Clock and Currencies

The main game clock starts at `0.2×` real time and increases through the Tree (`tree.md`). Real time drives Arena rest timers, played time, and offline limits.

- **Laurels** (43 total: 35 regular, 8 super) buy all Arena abilities (43 total cost), each gated by main-game progress. Refunding any ability returns Laurels immediately and rests all opponents for 2 min.
- **Golden Apples** (162 total: 103 regular, 59 super) buy Tree leaves. Perks unlock at specific tiers and toggle independently in the Perks grid.
