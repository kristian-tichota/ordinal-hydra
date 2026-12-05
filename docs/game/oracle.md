# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) toward ψ(Ω_Ω); the prototype ends when the subscript reaches the ceiling of the 10-cell label tape.

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), in ascending order (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells and the top tape 3 (2 before the Limit).
- The hydra is ψ₀ of every ring's entry, outermost first. An inner entry is usable only while ψ₀(top entry + entry) is in normal form.
- Only Ω₁ turns by itself, at its Frequency, bought with Cycles. Every other ring moves only by carries: a ring that passes its last entry wraps and moves the ring above.
- Ticks, carries, and new subscripts keep the hydra in normal form and never lower it.
- Labels are terms (`src/math/extended.ts`). The hydra draws a transfinite label as a floor: the mini-hydra of the label's own term on the head's tip, at most three floors (`src/view/floors.ts`).

## Label Tape

- After the Limit the rings stay Ω₁, Ω₂, Ω₃ and the top ring Ω_α. The label tape L(s) lists every countable term (top summands ψ₀, every label inside countable) of at most s cells, label nodes included, in ascending order (`src/math/tape.ts`): 22 entries at 4 cells, 64 at 5, 198 at 6, 639 at 7, 25,700 at 10. The ceiling of L(s) is ψ(Ω_c), with c the ceiling of L(s − 2); the ceilings approach ψ(Ω_Ω).
- Each completed top dial writes α's next tape entry and restarts every dial; the top heads carry α's floor. The tape head writes at most 1.25 entries per second.
- The machine runs the top ring as label 4: dials over the labels 1, 2, 3, α are order-isomorphic to 1, 2, 3, 4 for every α above 3, with the same usable entries (tested). α enters only the hydra and the text.
- A run starts at α = ω and stalls at the tape's ceiling. The tape length (4 to 10 cells) is a run setting: a change restarts the run. A short tape reaches a low ceiling quickly; a long tape reaches a higher ceiling after every entry below it.

## Stages

- Tutorial: Ω₁ to Ω₃, then Ω₄ to Ω₆ by counting; the Limit at the end of Ω₆'s dial folds Ω₄ to Ω₆ into Ω_ω, opens the label tape, and opens the Program.
- A Halt needs a tape ceiling that rises with the Halt count, grants 1 State per ceiling reached plus the Program's bonus, and restarts the run. The Program (Write, Move, Query; four instructions each, bought in column order) is bought with States; Rewrite returns them with a restart.

## Challenges

Challenges have their own tab once the Limit is done. Goals are subscripts; each Challenge is played on the shortest tape that reaches its goal.

| Challenge | Rule | Goals | Every finishing build needs | Reward per completion |
| --- | --- | --- | --- | --- |
| Halting Problem | The top ring turns 200× slower than Ω₁ at base speed; a carry into it halts the run; no Challenge rewards | ω², ω^ω | M3, Q2, Ω₁ Frequency left at 0 | Inner tapes −1 cell outside Challenges |
| Tied Tape | Every ring reads the top tape | ψ(Ω_ψ(Ω_ω)), ψ(Ω_ψ(Ω_ψ(Ω_ω))) | Q2, Frequency | Every carry moves ×2 |
| Busy Beaver | Ω₁ stops after 3·10⁵ entries, then 10³ | ψ(Ω_ψ(Ω_ω)) twice | M2 (not M3), Q2; the second completion also both Tied Tape rewards and Ω₁ Frequency left at 0 | Ω₂ tape 1 cell |

## Verification

`npm run oracle` plays the tutorial and the post-Limit campaign headless, each run on the shortest tape that reaches its target. For each Challenge completion it tries every affordable Program with Frequency on and off, and prints the best build, the instructions every build finishing within 12 h contains, and how many builds lack them. `--matrix` prints Challenge results by State budget and completions (`TAPE` sets the tape); `--walls` prints the run time to each tape ceiling per build.
