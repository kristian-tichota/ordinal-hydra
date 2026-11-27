# Arena

The Arena runs duels on a copy of the current hydra without modifying main-game state, and its rewards raise the main game clock. During Challenges and Omega Challenges the Arena tab stays; duels, purchases, dialing, and refunds MUST remain blocked, earned perks remain active, and each perk can be switched on or off. The Laurel line states that the Arena is closed. Each duel fights for the opponent's lowest unwon tier, paying Laurels or Golden Apples once when the duel animation ends. The game MUST NOT display a pre-duel count preview or mathematical formulas in Arena hints. The Rules sub-tab states the base rule: the cut order, the effect of a cut, and `Σ` (the counter ignoring later drops, stated in full once a rule that lowers the counter is revealed), which the goal is compared with. Every Aspect and opponent hint states only its deviation as a compact plain action in the same terms (counter, regrowth, root head, root neck), without imagery. An opponent row shows its hint and, when Zeus trims, the class bound and base; it shows no effective regrowth or starting counter. An opponent that combines rules names the opponents whose rules it combines, and a won opponent keeps its hint. Rows list open tiers first, then gated tiers, then won opponents. Regrowth steps and laws form one pick group in which exactly one option is marked; the next step or Gift rank shows its price, or its gate while that is unmet. A lost duel ends on a dimmed total. A refund is announced with its Laurels and the rest it causes. The main display fades while a duel or lesson runs.

## Lessons

The Rules sub-tab lists the base rule and every revealed regrowth law, Brood, Aspect, and single-rule opponent, each with a lesson: a duel on a small fixed hydra (4 to 12 cuts) that plays every cut at the base rate and labels it with its effect on the counter and on the neck. Its header names the setup; a counter that drops at the start, and a hydra that Brood or the Spire changes, show that change before the first cut: each unit of the Gift leaves the counter, enters the body, and grows out as a root head, and the Spire raises every root neck on one new neck. Skip ends a lesson at once. A lesson uses the free regrowth and no other ability, pays nothing, and rests nobody. While an open tier is trimmed, the sub-tab also states the trim rule, without a lesson. The sub-tab is marked as new when a rule is revealed, and from the start until the first win. A duel MAY start during a lesson and ends it. Lessons MUST NOT combine rules, so that they explain rules without showing tier answers.

## Build Axes

A battle starts from state `(α, n)`. Cutting a bare root head adds 1 to `n`; cutting a deeper head grafts `r` copies of the trimmed parent. Players combine three independent axes:

- **Regrowth**: Steady constants (`2, 3, 5, 10`), Hardy (`r = n`), or Chorus (`r = W`, the count of root necks and root heads). Breadth-first Chorus on `ω^(ω^β)` grows like `f_(2+β)`.
- **Gift**: Ranks `+0..+16` spent either as Rage (`n₀ = base + k`) or as Brood (`+k` bare root heads, `n₀ = base`). Owned Steady rungs and Gift ranks dial freely without cooldown.
- **Aspects**: at most one active Aspect. **Hydria** increments `n` on every cut and halves regrowth; **Spire** lifts the hydra onto one stem (`ω^α`, Brood heads inside the stem) with `n₀ = 1`; **Aegis** forces breadth-first canopy cutting (necks before bare heads).

## Opponents

| Opponent | Rules | Rule behavior |
| --- | --- | --- |
| Heracles | — | Standard cuts (`H_α(n₀)` under `r = n`) |
| Orpheus | Lull | Starts `n = 1` and resets `n` to 1 after each root neck |
| Iolaus | Torch | Depth-2 cuts add 1 to `n` without grafting copies |
| Medea | Blood-Price | Regrowing `r` drains `⌈r/3⌉` from `n`; `n ≤ 0` collapses the duel |
| Apollo | Volley | Breadth-first canopy cutting (necks before bare heads) |
| Nemesis | Hubris | Divides regrowth by entering `n₀` (captured before Lull and Spire) |
| Hermes | Lull, Hubris | Resets `n` per root neck and divides regrowth by entering `n₀` |
| Philoctetes | Blood-Price, Volley | Breadth-first cutting with counter drain on regrowth |

A regrowth of zero copies removes the cut neck with its subtree; a collapse keeps the count reached before the fatal cut.

## Weight Classes

Every tier belongs to one of four shared classes. The class limit is the largest hydra written in the class base below the bound; a duel against a hydra above the limit, and every duel on the `ψ` scale, uses the limit with the class base as its counter (Zeus trims the hydra, marked by a bolt on the row).

| Class | Base | Bound | Limit |
| --- | --- | --- | --- |
| Linear | 10 | `ω²` | `ω·9+9` |
| Polynomial | 6 | `ω^ω` | `ω^5·5+…+5` |
| Exponential | 4 | `ω^(ω²)` | 16 terms up to `ω^(ω·3+3)·3` |
| Double exponential | 3 | `ω^(ω^ω)` | 27 terms up to `ω^(ω²·2+ω·2+2)·2` |

## Ladders and Allies

Each ladder first teaches its opponent's rules, then tiers bring allies: the rules of each ally join the duel, and the tier line shows the ally's token. A tier MAY require main progress beyond its opponent's gate. Heracles' ladder follows the hydra's growth and pays no Laurels after its first tier. Goals within a class and rule set increase, remain clean powers or hierarchy milestones, and stay winnable on maximized hydras around the shift where they open.

## Laurel Economy

The 19 Laurels cover the costliest builds while leaving the 35-Laurel shop partially unbought, so abilities are swapped between tiers and the order of open tiers follows from build costs. A losing duel rests that opponent for 15 s, doubling to at most 30 s on consecutive losses; a win resets the rest. Refunding any ability returns Laurels immediately and rests all opponents for 15 s. Saves from before version 8 restart the Arena and free the tree. Arena tiers end before the first Factor Boost.

## Currencies

- **Laurels** (19) buy Arena abilities (35 total cost), each gated by main-game progress.
- **Golden Apples** (162) buy Tree leaves, which raise the game clock from `0.2×` real time (`tree.md`). Perks unlock at specific tiers and toggle independently in the Perks sub-tab.
