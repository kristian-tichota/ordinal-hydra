# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω); the prototype covers ψ(Ω₃) to ψ(Ω_(ω+8)).

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), in ascending order (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells and the top tape 3 (2 before the Limit), so an inner dial has about rings + 4 entries.
- The hydra is ψ₀ of every ring's entry, outermost first. An inner entry is usable only while ψ₀(top entry + entry) is in normal form.
- Only Ω₁ turns by itself, at its Frequency, bought with Cycles. Every other ring moves only by carries: a ring that passes its last entry wraps and moves the ring above.
- When the top ring completes its dial, the next ring is built; the old top ring starts empty. Each new ring adds an entry to every dial, so the count to the next ring multiplies with every ring. Dial length acts as the base: shorter tapes and longer carry moves are the structural power that climbing needs.
- Ticks, carries, and new rings keep the hydra in normal form and never lower it.
- Labels are terms (`src/math/extended.ts`): a ring label, and any label inside an entry, is itself an extended Buchholz term, so labels past ω + n need no new code. The hydra draws a transfinite label as a floor: the mini-hydra of the label's own term on the head's tip, its heads' labels as the next floor, at most three floors (`src/view/floors.ts`).

## Stages

- Tutorial: Ω₁ to Ω₃, then Ω₄ to Ω₆ by counting; the Limit at the end of Ω₆'s dial folds Ω₄ to Ω₆ into Ω_ω and opens the Program.
- After the Limit, a Halt needs a top ring that rises with the Halt count, grants States, and restarts the run. The Program (Write, Move, Query; four instructions each, bought in column order) is bought with States; Rewrite returns them with a restart.

## Challenges

Challenges have their own tab once the Limit is done.

| Challenge | Rule | Every finishing build needs | Reward per completion |
| --- | --- | --- | --- |
| Halting Problem | The top ring turns 200× slower than Ω₁ at base speed; a carry into it halts the run; no Challenge rewards | M3 (long inner tapes), Q2, Ω₁ Frequency left at 0 | Inner tapes −1 cell outside Challenges |
| Tied Tape | Every ring reads the top tape | Q2, Frequency | Every carry moves ×2 |
| Busy Beaver | Ω₁ stops after 3·10⁵ entries, then 10³ | M2, Q2; the second completion also Tied Tape's reward | Ω₂ tape 1 cell |

M3 lengthens inner tapes and is a trap in normal play; in Tied Tape it has no effect, which frees M4.

## Verification

`npm run oracle` plays the tutorial and the post-Limit campaign headless. For each Challenge completion it tries every affordable Program with Frequency on and off, and prints the best build, the instructions every build finishing within 12 h contains, how many builds lack them (none finish), and the build held before the attempt. `--matrix` prints Challenge results by State budget and completions; `--walls` prints the counting time to each ring per build.
