# Arena

The Arena runs duels on a copy of the current hydra without modifying main-game state, and its rewards raise the main game clock. Arena access MUST remain blocked during Challenges and Omega Challenges while earned perks remain active. Each duel fights for the lowest unwon goal across regular and super ladders, paying Laurels or Golden Apples once when the duel animation ends. The game MUST NOT display a pre-duel count preview or mathematical formulas in Arena hints.

## Build Axes

A battle starts from state `(α, n)`. Cutting a bare root head adds 1 to `n`; cutting a deeper head grafts `r` copies of the trimmed parent. Players combine three independent axes:

- **Regrowth**: Steady constants (`2, 3, 5, 10`), Hardy (`r = n`), or Chorus (`r = W`, the surviving root neck count). Breadth-first Chorus on `ω^(ω^β)` grows like `f_(2+β)`.
- **Gift**: Ranks `+0..+64` spent either as Rage (`n₀ = base + k`) or as Brood (`+k` bare root heads, `n₀ = base`). Owned Steady rungs and Gift ranks dial freely without cooldown.
- **Aspects**: at most one charm and the Spire. Charms: **Hydria** increments `n` on every cut and halves regrowth; **Aegis** forces breadth-first canopy cutting (necks before bare heads). The **Spire** is a form worn beside a charm: it lifts the hydra onto one stem (`ω^α`, Brood heads inside the stem) with `n₀ = 1`.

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

A regrowth of zero copies removes the cut neck with its subtree. A collapse keeps the count reached before the fatal cut.

## Ladders and Allies

Each regular ladder first teaches its opponent's rules, then tiers bring allies: the rules of each ally join the duel, and the tier line shows the ally's token. Heracles' ladder follows the hydra's growth. In every other ladder, no build that first won a tier wins the next tier at the hydra where that tier first opens; the last tiers need three or four coordinated parts (for example Steady 5, Hydria, the Spire, and Brood against Lull with Blood-Price). Goals under equal rules increase; a tier with allies MAY have a lower goal than the tier before it.

A duel that wins no tier rests that opponent for 30 s, twice as long after each further loss in a row, at most 8 min; a win resets the rest. Saves from before version 6 restart the Arena and free the tree.

## Super-Opponents

On the `ψ` scale the hydra is a Buchholz term `T`, and all eight opponents gain a second ladder spanning Collapse, Singularity, and Omega Challenges. Cutting a `ν + 1` head grafts `r` nested copies of its nearest ancestor of label `≤ ν`, relabelled `ν`. Slow-growing results `G_T(c)` rank against `H_T` by the Girard–Wainer level shift.

## Game Clock and Currencies

The main game clock starts at `0.2×` real time and increases through the Tree (`tree.md`). Real time drives Arena rest timers, played time, and offline limits.

- **Laurels** (35 total: 27 regular, 8 super) buy all Arena abilities (35 total cost), each gated by main-game progress. Refunding any ability returns Laurels immediately and rests all opponents for 2 min.
- **Golden Apples** (162 total: 103 regular, 59 super) buy Tree leaves. Perks unlock at specific tiers and toggle independently in the Perks grid.
