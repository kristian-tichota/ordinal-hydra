# Oracle Machine

The Oracle is the stage after the Incrementyverse. Its rings write the hydra; after the Limit the top ring's subscript walks a label tape toward ψ(Ω_Ω).

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells, the top tape 3.
- The hydra is ψ₀ of every ring's entry, outermost first. Only Ω₁ turns by itself (Frequency, bought with Cycles, no level cap); a ring passing its last entry wraps and moves the ring above.
- Events run in order (`stepMachine`), so a run gives the same result for any step size, offline included. The machine keeps running during replays.

## Label Tape

- L(s) holds every normal countable term of at most s cells in true order. The machine computes the entry after α on demand (`nextEntry` in `src/math/tape.ts`); no list is stored.
- Each completed top dial writes α's next entry and restarts every dial. The tape length is a run setting from 4 cells to the end tape (`ORACLE.endTape`); a change restarts the run at ω.
- Milestones are the named ordinals (`NAMED`) and every tape ceiling ψ(Ω), ψ(Ω_ω), ψ(Ω_ψ(Ω)), … (`milestones`). The Label Tape section shows them as a strip: passed ones filled, the next one outlined.

## Stages

- Tutorial: Ω₁ to Ω₆ by counting; the Limit folds Ω₄–Ω₆ into Ω_ω, opens the Program, and grants 4 States.
- A Halt needs a tape ceiling one cell higher every two Halts and grants States. The Program (Write, Move, Query, Replay) costs States; Rewrite returns them and restarts the run.
- Close: a run from ω on the end tape that stands on its ceiling closes it; the hydra reads ψ(Ω_Ω) and the stage ends.

## Replays

- A replay sets the main game aside (a save inside the Oracle state), starts a new main game under one changed rule, and restores the main game on exit or completion. Tree, Arena, and puzzle effects stay out; the clock runs at real time; the screen turns greyscale.
- Reaching the OP goal completes the replay; each completion multiplies Ω₁'s speed (`REPLAYS`).

| Replay | Rule | Goals | Ω₁ speed | Counter |
| --- | --- | --- | --- | --- |
| Base 3 | Start at base 3; each Factor Shift raises the base by 1 and multiplies Markup OP by 1,000 | 10¹¹¹, 10¹¹⁶, 10¹²⁰ | ×2, ×3, ×5 | R1: exponents stay in base 3 |

`npm run replay -- <hours> [goals]` plays the replay with every Factor Shift count, with and without R1 (`sim/replay.ts`). Without R1 every Factor Shift loses; with R1 one to three shifts lose to none, and at least four (first goal), five or six (second), and seven (third) win; seven reach every goal in about 10 minutes.
