# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω); the prototype covers ψ(Ω₃) to ψ(Ω_(ω+4)).

## Rings and Readout

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) with at most 3 nodes, in ascending order (`src/math/dial.ts`). An inner ring also stands on an empty entry.
- The hydra is ψ₀ of every ring's entry, outermost first. An inner entry is usable only while ψ₀(top entry + entry) is in normal form, so a lower ring collapses only what the top ring has written.
- Each ring advances at its own speed. A ring that passes its last entry wraps and moves the ring above (a carry). The top ring stops on its last entry.
- Every tick, carry, and hyperjump keeps the hydra in normal form and never lowers it.
- Labels ω + k are codes 128 + k in `src/math/buchholz.ts` and draw as an ω floor with k heads.

## Stages

- Tutorial: rings Ω₁ to Ω₃, Frequency bought with Cycles, hyperjumps to Ω₄, Ω₅, Ω₆ bought with Witnesses (carries), then the Limit folds Ω₄ to Ω₆ into Ω_ω.
- After the Limit: hyperjumps to Ω_(ω+1) to Ω_(ω+4) at steep Witness costs. A Halt on the needed top ring's last entry grants States and restarts the run; the needed ring rises with the Halt count.
- The Program (three columns of four instructions: Write, Move, Query) is bought with States, in column order, and Rewrite returns every State with a restart.

## Challenges

| Challenge | Rule | Reward per completion |
| --- | --- | --- |
| Silent Oracle | Only carries into the top ring pay Witnesses, ×1000 | Witnesses ×4 |
| Fixed Clock | No Frequency | +3 free Frequency on every ring |
| One State | Only a strictly deepest Program column runs | Hyperjumps past ω ÷10 |

Each has two completions with rising goal rings. A Challenge restarts the run without the hyperjump that Q4 keeps.

## Verification

`npm run oracle` plays the tutorial and the post-Limit campaign headless: it searches every affordable Program for each Challenge and the Halt farming build and depth, and prints the best build, the build held before the attempt, single-column builds, and the share of builds within 1.5× of the best. `--matrix` prints Challenge times by State budget and completions.
