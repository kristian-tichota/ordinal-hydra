# Puzzles

A puzzle is a hand-cut challenge on one or two foe hydras in the Puzzles tab. The player selects cut order and tools while the main game continues to run. Undo and Restart carry no cost, and solved puzzles remain marked.

## Rules

- The state holds one or two hydras, the live counter `n`, banked total `Σ`, freeze state, and remaining cuts. Each action consumes one cut.
- Cutting a `+` root head removes it and raises `n` by 1 (or banks `+1` when frozen). Cutting a plain head trims its parent and regrows `n` copies; cutting a labelled head grafts `n` nested copies under the Buchholz rule (`docs/game/arena.md`).
- At `n = 0`, cuts regrow zero copies: a trimmed neck vanishes with its children, and a cut label decreases by 1 without copying.
- On count goals, bare root heads fall automatically once no necks remain; `+` root heads add to the final count, `−` root heads disperse at `+0`.
- On target-silhouette goals, the puzzle succeeds immediately upon matching the exact canonical target tree shape without auto-sweeping bare root heads.
- A puzzle fails when slain short of a count goal, when cuts reach zero without winning, or when more than 64 nodes exist above root necks. Root necks MUST be plain.

## Progression Map

Puzzles form a left-to-right directed graph across 8 columns. One puzzle opens at the start. A puzzle is shown only when its main-game gate is met and every prerequisite is shown: armed puzzles require a Factor Shift, and `ψ` / late-game puzzles require super-opponents. A puzzle opens once shown and all prerequisites are solved. The `puzzles` query parameter reveals and opens all puzzles.

| Goal | Count | Mechanic |
| --- | --- | --- |
| count ≥ T | 9 | Scarce cuts, portals, and Dual Hydras |
| count = T | 5 | Counter value at each harvest and Drain firewalls; T lies strictly below budget maximum |
| count ≤ T | 2 | Brand or Crab contest |
| at most K cuts | 1 | Crowned hydra at `n₀ = 1` where final count is invariant |
| Target silhouette | 3 | Exact tree sculpting using Freeze, portals, Drain, Brand, and Dual Hydras |

## Tools, Portals, and Dual Hydras

- Brand: a plain head on a root neck falls without regrowth and shifts `n` by `+1` on `+` (or banks `+1` when frozen) and `−1` on `−`.
- Drain: lowers any labelled node (leaf head or internal knot) by 1 without regrowth.
- Note: drops `n` to 1 while `Σ` banks `n − 1`; disabled when frozen.
- Freeze: locks `n` for the remainder of the attempt.
- Paired Graft Portal (`<` → `>`): regrowth targeting the entry node `<` redirects onto the exit node `>` (within one hydra or across dual hydras) while both endpoints live. Clones drop portal tags.
- Dual Hydras (`+` / `−`): two hydras share `n`; `+` root heads and Brands raise `n`, while `−` root heads and Brands lower `n` (minimum `0`).
- Contest (Crab): an alternating opponent minimizes a random solver's win probability; each contest is forced from one seat only.

## Lemmas and Theorems

A puzzle pays Lemmas once, on its first solve: 1 in map columns 1–3, 2 in columns 4–6, and 3 from column 7. Lemmas sit in Theorems and move between them at any time, like Golden Apples, but they are independent of the Arena. Theorems only speed the game clock and never move an Ordinal Markup threshold.

| Theorem | Per level | Levels |
| --- | --- | --- |
| Hardy | Clock ×1.08 | 6 |
| Ackermann | Clock ×1.15 inside a Challenge or an Omega Challenge | 4 |

## Verification and Interface

`tests/game/puzzles.test.ts` exhaustively proves every puzzle solvable, tight, dependent on its unique key move and required mechanics, free of start-state collisions, and undefeated by scripted priority heuristics past the four introductory puzzles.

Puzzles open in the full-screen Puzzles section (`docs/ui/view.md`). The stage renders one or two foe `HydraView` instances with animated portal rings and directional conduit, `+`/`−` body polarity emblems, target silhouette SVG previews, cut budget pips, regrowth badges, and tool effects.
