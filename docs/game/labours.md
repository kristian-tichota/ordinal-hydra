# Labours

A Labour is a hand-cut puzzle on a small foe hydra in the Arena tab. The player chooses the order of the cuts. The main game keeps running while a Labour is open. Undo and Restart are free, and a solved Labour stays marked.

## Rules

- The state is the hydra, the counter `n`, and the cuts left. Every click is one cut.
- A root head falls and `n` rises by 1. Any other plain head trims its neck, which regrows to `n` copies. A crowned or gem head grafts `n` nested copies, as in a duel (`docs/game/arena.md`).
- Some Labours start at `n₀ = 0`. A cut then regrows zero copies: the trimmed neck vanishes with everything on it, and a popped crown or gem only loses one label.
- When only root heads remain, they fall without clicks. The count is `n` plus those heads.
- A Labour is lost when the slain hydra misses the goal or when the cuts run out. No verdict comes earlier, except past 64 nodes above the root necks, which no Labour can clear.
- Root necks of a Labour hydra MUST be plain.

## Map

The Labours stand on one map that reads from left to right. One Labour is open at the start. A Labour opens when every Labour linked to it from the left is solved and main progress has shown it: armed Labours need a Factor Shift, crowned ones the super-opponents. A node shows its goal sign; a red corner mark is a contest or an arm. The `labours` query parameter opens every Labour.

| Goal | Labours | Carrier of the puzzle |
| --- | --- | --- |
| count ≥ T | 6 | Cuts are scarce: when to raise the counter, when to trim, when to cut deep |
| count = T | 4 | The counter value at each harvest; T is never the best count of its budget |
| count ≤ T | 2 | Reachable only with a brand or against the Crab |
| at most K cuts | 1 | A crowned hydra at `n₀ = 1`: what a crown copies |

Four Labours are contests against the Crab and three give arms. The set is small on purpose: the rules hold about a dozen distinct lessons, and each Labour is built on one of them. No Labour takes more than 10 cuts. Without arms or the Crab, play cannot lower the count of a slain hydra, so the crowned Labour without either shows its cut limit as the goal.

## Arms

- Brand (Iolaus): a plain head on a root neck falls without regrowth, and `n` rises by 1.
- Note (Orpheus): `n` falls to 1. The total `Σ` keeps the count.

## Karkinos

The Crab aided the Hydra against Heracles. It cuts on alternate turns and takes the move that leaves a random player the lowest chance of success, so it wins every won position and sets the most traps in a lost one. Only the player's cuts count against the limit. Each contest is won from one seat only.

## Proof

`tests/game/labours.test.ts` checks every Labour by exhaustive search (`solvable`, `forced` in `src/game/labours.ts`):
- It is solvable, it fails with one cut fewer, at most two cut orders win, and its key move is the only winning move where it occurs.
- An armed Labour fails without its arms. An exact target lies below the best count of its budget.
- A contest is forced from its seat, fails with one cut fewer, and fails from the other seat even with six more cuts.
- No winning line passes through the start of another Labour; in a contest this holds against the Crab's own replies.
- Outside four gentle Labours, no scripted player wins: 3,840 fixed priority orders over root heads, plain heads, marks, brand, and note (96 in contests), each also run with a filter that never leaves the hydra unslayable.

## View

The Labour hydra is a second `HydraView` in the opponent colour. It sways at 0.3 of the usual amplitude, and every head glares at the pointer and lunges when it is near. A ring marks the head that a click cuts. More than six root heads fold into one counted head. Undo, Restart, Leave, the seats, and the arms are buttons under the counter.
