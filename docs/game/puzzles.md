# Puzzles

A puzzle is a hand-cut challenge on one or two foe hydras in the Puzzles tab. The player selects cut order and tools while the main game continues to run. Undo and Restart carry no cost, and solved puzzles remain marked.

## Rules

- The state holds one or two hydras, the live counter `n`, the banked score, freeze state, and remaining cuts. Each action consumes one cut.
- Cutting a `+` root head removes it and raises `n` by 1 (or adds `+1` to the score when frozen). Cutting a plain head trims its parent and regrows `n` copies; cutting a labelled head grafts `n` nested copies under the Buchholz rule (`docs/game/arena.md`).
- At `n = 0`, cuts regrow zero copies: a trimmed neck vanishes with its children, and a cut label decreases by 1 without copying.
- On count goals, bare root heads fall automatically once no necks remain; `+` root heads add to the final count, `−` root heads disperse at `+0`.
- On target-silhouette goals, the puzzle succeeds immediately upon matching the exact canonical target tree shape without auto-sweeping bare root heads.
- A puzzle fails when the hydra dies short of a count goal ("Missed"), when cuts reach zero without winning ("Out of cuts"), or when more than 64 nodes exist above root necks ("Over 64 nodes"). Root necks MUST be plain.

## Progression Map

Puzzles form a left-to-right directed graph across 8 columns. One puzzle opens at the start. A puzzle is shown only when its main-game gate is met and every prerequisite is shown: puzzles with tools require a Factor Shift, `ψ` / late-game puzzles require the `ψ` scale, and puzzles with 2-head labels require the main hydra to have reached the BHO. A solved puzzle stays shown. A puzzle opens once shown and all prerequisites are solved. The `puzzles` query parameter reveals and opens all puzzles.

| Goal | Count | Mechanic |
| --- | --- | --- |
| count ≥ T | 9 | Scarce cuts, portals, and two hydras |
| count = T | 5 | Counter value at each harvest and Label −1 firewalls; T lies strictly below budget maximum |
| count ≤ T | 2 | No regrowth or a contest against the opponent's cut |
| at most K cuts | 1 | Hydra with labelled heads at start counter 1 where the final count is invariant |
| Target silhouette | 3 | Exact tree sculpting using Freeze, portals, Label −1, No regrowth, and two hydras |

## Tools, Portals, and Two Hydras

- No regrowth (`brand`): a plain head on a root neck falls without regrowth and shifts `n` by `+1` on `+` (or adds `+1` to the score when frozen) and `−1` on `−` (none when frozen or at `0`).
- Label −1 (`drain`): lowers any labelled node (leaf head or internal knot) by 1 without regrowth.
- Bank (`note`): drops `n` to 1 and adds `n − 1` to the score; disabled when frozen.
- Freeze: locks `n` for the remainder of the attempt.
- Paired Graft Portal (`<` → `>`): regrowth targeting the entry node `<` redirects onto the exit node `>` (within one hydra or across dual hydras) while both endpoints live. Clones drop portal tags.
- Two hydras (`+` / `−`): two hydras share `n`; `+` root heads and No regrowth cuts raise `n`, while `−` root heads and No regrowth cuts lower `n` (minimum `0`).
- Contest: an alternating opponent ("Opponent's cut") minimizes a random solver's win probability; each contest is forced from one seat only.

## Puzzle Points

A puzzle pays Pieces once, on its first solve: 1 in map columns 1–3, 2 in columns 4–6, and 3 from column 7. Each puzzle card shows its payout. Pieces buy leaves of the tree (`tree.md`).

## Verification and Interface

`tests/game/puzzles.test.ts` exhaustively proves every puzzle solvable within at most 32 cuts, tight, dependent on its unique key move and required mechanics, and free of start-state collisions. Scripted priority heuristics MUST fail on every puzzle except four gentle ones.

A puzzle shows a scoreboard of three labelled cells: Goal (with "score" under count goals), Counter, and Cuts left. The Puzzles page card shows the starting hydra (and the target for shape goals), the goal, the extra rules with their uses, and the payout, in one row of fixed height. Pointing at a head tags the effect of cutting it: `×n` regrown copies, `+1` or `−1` on the counter for a head that falls, or `label −1`. Tool buttons carry their names and a one-line effect on hover.
