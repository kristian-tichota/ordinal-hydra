# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω): the top ring's subscript walks every countable term up to the 10-cell ceiling, then the tape closes into Ω.

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells, the top tape 3.
- The hydra is ψ₀ of every ring's entry, outermost first; an inner entry is usable only while ψ₀(top entry + entry) is normal. Only Ω₁ turns by itself (Frequency, bought with Cycles); a ring passing its last entry wraps and moves the ring above.
- The machine runs events in order (`stepMachine`): every carry, write, halt, and Frequency purchase lands at its exact moment, so a run gives the same result for any step size, offline included. After the Limit, Cycles come from Ω₁ alone and Frequency gives ×1.35 per level (×1.55 with W2) up to level 3 (5 with W4).

## Label Tape

- After the Limit the rings are Ω₁, Ω₂, Ω₃ and the top Ω_α. L(s) lists every countable term of at most s cells, ascending (`src/math/tape.ts`): 22 entries at 4 cells, 198 at 6, 2,135 at 8, 25,700 at 10. The ceiling of L(s) is ψ(Ω_c), c the ceiling of L(s − 2).
- Each completed top dial writes α's next entry and restarts every dial. The tape length is a run setting up to 4 cells plus one per three completions (`maxTape`); a change restarts the run at ω.
- Landmarks (`LANDMARKS`): ε₀, ζ₀, Γ₀, SVO, Ackermann, LVO, BHO, TFBO = ψ(Ω_ω), then the ceilings ψ(Ω_ε₀) … to 10 cells.

## Stages

- Tutorial: Ω₁ to Ω₆ by counting; the Limit folds Ω₄–Ω₆ into Ω_ω, opens the Program, and grants 4 States.
- A Halt needs a tape ceiling rising with the Halt count and grants States. The Program (Write, Move, Query; four instructions each, bought in column order) costs States; Rewrite returns them.
- Close: a run that wrote every entry of the 10-cell tape from ω stands on its ceiling; the tape closes, the hydra reads ψ(Ω_Ω), and the stage ends. Only 18 completions open the 10-cell tape.

## Challenges

Three completions each; goals are subscripts. Each Challenge's rewards act outside it; Busy Beaver, Kolmogorov Complexity 3, and Chaitin's Ω 3 run the bare machine. A run that halts stays halted, with its reason shown.

| Challenge | Rule by completion | Rewards |
| --- | --- | --- |
| Halting Problem | Ω_k halts the run on its k-th entry: Ω₁–Ω₂, then Ω₁–Ω₃, then also the top as Ω₄ | Ω₁ carries move 2; every carry ×2; Halts +2 |
| Recursion Theorem | The first step writes each column's next instruction; then erases each column's last (an empty column halts); then every step writes. A step that changes the machine halts | Ω₁ carries ×2; Halts +2; Halts +2 |
| Busy Beaver | Ω₁ burns fuel per entry and refuels per carry into the top, then per subscript written; at most 3, 3, 4 instructions, fixed for the run; completes once the fuel runs out | Ω₁ tape 0 cells; inner tapes stay 2 cells; top tape 2 cells |
| Turing Jump | Tape 4 + 2j cells and Ω₁–Ω_j halt on their own entry, j = jumps of the previous run; a Turing Jump run ending on its ceiling leaves j + 1 | Halts +1 each |
| Kolmogorov Complexity | Tape = one cell per instruction (4 to 10), lengthened in place; at most 2ˢ subscripts on s cells; from the second, Ω₁ stops after 2^(18−s), then 2^(26−s) entries in all (the third without rewards) | Kolmogorov runs give Turing Jump one jump; Halts +2; Halting Problem top tape 1 cell |
| Chaitin's Ω | Ω₁ stops after 2^(15−n), 2^(13−2n), 2^(21−n) entries, n = instructions | Ω decides Ω₁, then Ω₂, in the Halting Problem; Cycles ×10 each |

Real results behind the rules:
- Halting Problem (Turing 1936): K = {e : φ_e(e)↓}, program e on input e; a run survives only by differing from every ring on its diagonal, as the diagonal machine differs from every machine.
- Recursion Theorem (Kleene 1938): every computable rewrite f has a fixed point e with φ_e = φ_f(e), found by padding with dead code; no Program is a syntactic fixed point here.
- Busy Beaver (Radó 1962): BB(n) is the longest run of a halting n-state machine; a run that never halts does not count, so the champion sits one step from running forever.
- Turing Jump (Kleene–Post 1954): A′ is the halting problem relative to A, so 0 < 0′ < 0″ and each jump needs the one before; K computes 0′.
- Kolmogorov Complexity (Kolmogorov 1965, Levin 1973): fewer than 2ˢ descriptions are shorter than s, and Levin's Kt charges a description its length plus log₂ of its running time.
- Chaitin's Ω (Chaitin 1975): Ω = Σ 2^−|p| over halting programs, a program's weight halving per bit; Ω's first n bits decide halting for programs of at most n bits.

## Verification

`npm run oracle` plays the tutorial and the campaign headless on worker threads (`sim/oracle/`): each step takes the fastest completion that finishes, else the Halt with the most States per hour. Per completion it tries every affordable Program with Frequency on and off on every allowed tape, plus Turing Jump chains and in-run lengthening in every column order, judged against the 7-day offline cap; then the Close with each Challenge one completion short, every completion searched at the three steps before it, and searched without each earlier reward. `--out <file>` saves the report.
