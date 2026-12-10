# Arena

The Arena runs duels on a copy of the current hydra without modifying main-game state, and its rewards raise the main game speed. During Challenges and Omega Challenges the Arena tab stays; duels, purchases, dialing, and refunds MUST remain blocked, earned perks remain active, and each perk can be switched on or off. The Arena points line states that the Arena is closed. Each duel fights for the opponent's lowest unreached goal, paying Arena points or Trophies once when the duel animation ends. The game MUST NOT display a pre-duel count preview or mathematical formulas in Arena text. Every name states what its rule does (counter, regrowth, root head, root neck), without imagery.

The Duels sub-tab lists the abilities and the opponents. An opponent's name is its rule; a combined opponent joins the names of its parts ("Drop to 1 + Divided regrowth"). A row shows its rule signs, name, record, and the "Extra rules" that join the goal (signs titled with their names) beside the Duel button, and below them the next goal ("Score ≥ …") with its prize and, when it applies, the size limit (its sign with bound and base). A row is at most two lines and truncates no text. It shows no rule text, no tooltip that repeats a name, no effective regrowth, and no starting counter. Rows list open goals first, then gated goals, then finished opponents. Regrowth steps and laws form one pick group in which exactly one option is marked; the next step or start counter rank shows its price, or its gate while that is unmet. A lost duel ends on a dimmed score. A refund is announced with its Arena points and the cooldown it causes. The main display fades while a duel or lesson runs.

## Rules and Lessons

The Rules sub-tab holds the full rule text, once, grouped as Duel, Regrowth, Start counter, Modifier, and Opponents. The base rule states the cut order, the effect of a cut, and the score (the counter ignoring later drops, stated in full once a rule that lowers the counter is revealed), which the goal is compared with. Each revealed regrowth law (named by its rule), "As root heads", modifier, and single-rule opponent states only its deviation as a compact plain action in the same terms, and has a lesson (▶): a duel on a small fixed hydra (4 to 12 cuts) that plays every cut at the base rate and labels it with its effect on the counter and on the neck. Its header names the setup; a counter that drops at the start, and a hydra that "As root heads" or "One root neck" changes, show that change before the first cut: each unit of the start counter bonus leaves the counter, enters the body, and grows out as a root head, and "One root neck" raises every root neck on one new neck. Skip ends a lesson at once. A lesson uses the free regrowth and no other ability, pays nothing, and starts no cooldown. While an open goal is trimmed, the sub-tab also states the size limit rule, without a lesson. The sub-tab is marked as new when a rule is revealed, and from the start until the first win. A duel MAY start during a lesson and ends it. Lessons MUST NOT combine rules, so that they explain rules without showing goal answers.

## Build Axes

A battle starts from state `(α, n)`. Cutting a bare root head adds 1 to `n`; cutting a deeper head grafts `r` copies of the trimmed parent. Players combine three independent axes:

- **Regrowth**: constants (`2, 3, 5, 10`), "= counter" (`r = n`, Hardy), or "= root necks + root heads" (`r = W`, Chorus). Breadth-first Chorus on `ω^(ω^β)` grows like `f_(2+β)`.
- **Start counter**: ranks `+0..+16` added to the counter (`n₀ = base + k`) or, with "As root heads", as `k` bare root heads (`n₀ = base`). Owned regrowth constants and start counter ranks dial freely without cooldown.
- **Modifier**: one at a time. "+1 per cut" (`hydria`) adds 1 to `n` on every cut and halves regrowth; "One root neck" (`spire`) lifts the hydra onto one stem (`ω^α`, root heads from "As root heads" inside the stem) with `n₀ = 1`; "Largest first" (`aegis`) forces breadth-first canopy cutting (necks before bare heads).

## Opponents

| Opponent | Rules | Rule behavior |
| --- | --- | --- |
| Standard | — | Standard cuts (`H_α(n₀)` under `r = n`) |
| Drop to 1 | `lull` | Starts `n = 1` and resets `n` to 1 after each original root head or root neck |
| Root neck +1 | `torch` | Depth-2 cuts add 1 to `n` without grafting copies |
| Costly regrowth | `blood` | Regrowing `r` drains `⌈r/3⌉` from `n`; `n ≤ 0` ends the duel |
| Largest first | `volley` | Breadth-first canopy cutting (necks before bare heads) |
| Divided regrowth | `hubris` | Divides regrowth by the entering `n₀` (captured before drops and "One root neck") |
| Drop to 1 + Divided regrowth | `lull`, `hubris` | Both rules |
| Costly regrowth + Largest first | `blood`, `volley` | Both rules |

A regrowth of zero copies removes the cut neck with its subtree; a duel that ends at 0 keeps the score reached before the fatal cut. Each rule has one math sign (`EMBLEM_GLYPHS`): Standard ○, Drop to 1 ↓1, Root neck +1 ×0, Costly regrowth −, Largest first descending bars, Divided regrowth ÷, +1 per cut +1, One root neck (1), size limit ≤. A combined opponent has no sign of its own and shows the signs of its parts side by side. "Largest first" is one rule for the opponent and the modifier, so the Rules sub-tab shows it once, marked "Opponent and modifier".

## Size Limits

Every goal belongs to one of four shared weight classes (internal ids). The limit is the largest hydra written in the class base below the bound; a duel against a hydra above the limit, and every duel on the `ψ` scale, uses the limit with the class base as its counter. The row then shows the size limit sign with the bound and base ("below ω^ω, base 6"), titled "Size limit".

| Class | Base | Bound | Limit |
| --- | --- | --- | --- |
| Linear | 10 | `ω²` | `ω·9+9` |
| Polynomial | 6 | `ω^ω` | `ω^5·5+…+5` |
| Exponential | 4 | `ω^(ω²)` | 16 terms up to `ω^(ω·3+3)·3` |
| Double exponential | 3 | `ω^(ω^ω)` | 27 terms up to `ω^(ω²·2+ω·2+2)·2` |

## Goals and Extra Rules

All 20 goals open before the first Factor Boost. Each ladder first teaches its opponent's rules, then goals bring extra rules: the rules of other opponents join the duel, and the row shows their signs. A goal MAY require main progress beyond its opponent's gate. Standard's ladder follows the hydra's growth and pays no Arena points after its first goal. Goals within a class and rule set increase, remain clean powers or hierarchy milestones, and stay winnable on maximized hydras around the shift where they open.

## Currencies

- **Arena points** (19 in total) buy Arena abilities, each gated by main-game progress. The abilities cost 35 Arena points, so abilities are swapped between goals and the order of open goals follows from build costs.
- **Trophies** (162 in total) buy Tree leaves, which raise game speed from `0.2×` real time (`tree.md`). Perks unlock at specific goals and toggle independently in the Perks sub-tab; Early Auto Markup (below 1e265 OP only, unlike Ordinal Markup's Markup autobuyer) and Auto Factor Shift also toggle in the Automation menu. Perks: Hold to repeat, Successor maximizes, Goal ordinal, Progress bar, Time to goal, Keep autoclickers, OP/s meter, Early Auto Markup, Auto Factor Shift, Challenge goal ordinals.
- A losing duel starts a 15 s cooldown on that opponent, doubling to at most 30 s on consecutive losses; a win clears it. Refunding any ability returns Arena points immediately and puts all opponents on a 15 s cooldown. Saves from before version 8 restart the Arena and free the tree.
- Save keys keep the old ids (`laurels`, `apples`, `lemmas`, opponent and Aspect ids).
