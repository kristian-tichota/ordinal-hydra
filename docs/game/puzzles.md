# Puzzles

A puzzle is a hand-cut challenge on a small foe hydra in the Puzzles tab. The player selects the order of cuts while the main game continues to run. Undo and Restart carry no cost, and solved puzzles remain marked.

## Rules

- The state consists of the hydra, the live counter `n`, and the remaining cut budget. Each click consumes one cut.
- Cutting a root head removes it and increases `n` by 1. Cutting any other plain head trims its parent neck and regrows `n` copies. Cutting a labelled head grafts `n` nested copies under the Buchholz rule (`docs/game/arena.md`).
- Some puzzles begin at `n₀ = 0`. A cut then regrows zero copies: a trimmed neck vanishes with its children, and a cut label decreases by one without copying.
- Once only root heads remain, they fall automatically without consuming cuts. The final count equals `n` plus the fallen root heads and any banked total.
- A puzzle fails only when the slain hydra misses the goal, when the cut budget reaches zero, or when more than 64 nodes exist above the root necks.
- Root necks of a puzzle hydra MUST be plain.

## Progression Map

Puzzles appear on a left-to-right directed graph in the Puzzles tab. One puzzle is open at the start. A puzzle is shown only when its main-game gate is met and every prerequisite is shown: armed puzzles require a Factor Shift, and crowned puzzles require super-opponents. A puzzle opens once it is shown and every prerequisite is solved. The `puzzles` query parameter reveals and opens all puzzles.

| Goal | Count | Mechanic |
| --- | --- | --- |
| count ≥ T | 7 | Scarce cuts: timing counter raises, trims, and deep cuts |
| count = T | 4 | Counter value at each harvest; T lies strictly below the budget maximum |
| count ≤ T | 2 | Achievable with Brand or against the Crab |
| at most K cuts | 1 | Crowned hydra at `n₀ = 1` where final count is invariant |

## Tools and Contests

- Brand: a plain head on a root neck falls without regrowth and increases `n` by 1.
- Note: `n` drops to 1 while `Σ` banks `n − 1`.
- Contest (Crab): an opponent cuts on alternating turns and selects the move that minimizes a random solver's win probability. Only player cuts consume the cut budget. Each contest is forced from exactly one turn order.

## Verification

`tests/game/puzzles.test.ts` exhaustively verifies every puzzle (`solvable` and `forced` in `src/game/puzzles.ts`):
- Every puzzle MUST be solvable within its cut budget, MUST fail with one fewer cut, and MUST require its unique key move.
- Armed puzzles MUST fail without their tools; contests MUST be forced from one seat only.
- No winning line MAY pass through the starting position of another puzzle.
- Outside the four introductory puzzles, every scripted priority heuristic MUST fail.

## Interface

The puzzle stage renders a foe `HydraView` with calm sway and menacing gaze, an animated targeting ring, cut budget pips, regrowth badges, tool effects, and stage controls for Undo, Restart, Next, and Leave. More than six root heads fold into one counted head.
