# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω): the top ring's subscript walks every countable term up to the 10-cell ceiling, then the tape closes into Ω.

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells, the top tape 3.
- The hydra is ψ₀ of every ring's entry, outermost first; an inner entry is usable only while ψ₀(top entry + entry) is normal. Only Ω₁ turns by itself (Frequency, bought with Cycles); a ring passing its last entry wraps and moves the ring above.
- Labels are terms (`src/math/extended.ts`); a transfinite label draws as a floor (`src/view/floors.ts`).

## Label Tape

- After the Limit the rings are Ω₁, Ω₂, Ω₃ and the top Ω_α. L(s) lists every countable term of at most s cells, label nodes included, ascending (`src/math/tape.ts`): 22 entries at 4 cells, 198 at 6, 2,135 at 8, 25,700 at 10. The ceiling of L(s) is ψ(Ω_c), c the ceiling of L(s − 2).
- Each completed top dial writes α's next entry and restarts every dial; the machine runs the top as label 4 (order-isomorphic for every α above 3, tested).
- The head writes 0.08 entries/s, ×3 for each completion every Challenge has (2.16/s with all 18).
- The tape length (4–10) is a run setting; a change restarts the run at ω. Tapes build in 4 ms slices (`warmTapes`); a run waits for its tape.
- Landmarks (`LANDMARKS`, cells): ε₀ 3, ζ₀ 5, Γ₀ 7, Ackermann 9, SVO 8, LVO 9, BHO 4, TFBO = ψ(Ω_ω) 4, then the ceilings ψ(Ω_ε₀) 5 … 10. All lie on L(10).

## Stages

- Tutorial: Ω₁ to Ω₆ by counting; the Limit folds Ω₄–Ω₆ into Ω_ω and opens the Program.
- A Halt needs a tape ceiling rising with the Halt count and grants 1 State per ceiling reached plus bonuses. The Program (Write, Move, Query; four instructions each, bought in column order) costs States; Rewrite returns them.
- Close: a run that wrote every entry of the 10-cell tape from ω stands on its ceiling; the tape closes, the top ring becomes Ω_Ω, the hydra reads ψ(Ω_Ω), and the stage ends (`closed`). The ceilings ψ(Ω_ψ(Ω_…)) approach ψ(Ω_Ω), the least fixed point of α ↦ ψ(Ω_α).

## Challenges

Six Challenges, three completions each; goals are subscripts. A run that writes a subscript leaves its tape rank as the prior (`prior`). Speed and Cycles rewards act outside Challenges; no reward makes a Challenge harder.

| Challenge | Rule | Goals | Rewards |
| --- | --- | --- | --- |
| Halting Problem | A carry into the top halts the run; the top turns by itself at 1/200 base speed; no rewards | ω², ω^ω, ε₀ | inner tapes −1 outside; Halts +2; Q4 starts at ψ(Ω_ω) |
| Recursion Theorem | Each subscript step adds an instruction to every written column; a changed Program halts | ψ(Ω_TFBO) to ψ(Ω_ψ(Ω_TFBO)) | carries ×2 each |
| Busy Beaver | Ω₁ stops after 1.2·10⁵, then 1.5·10⁴, then 1.8·10⁴ entries | ψ(Ω_TFBO) to ψ(Ω_ψ(Ω_TFBO)) | Ω₂, then Ω₃ tape 1 cell; Ω₁ carries every entry |
| Turing Jump | Ω₁ stands still; the top turns at the prior per hour | ψ(Ω_TFBO) to ψ(Ω_ψ(Ω_TFBO)) | Ω₁ base speed ×4 each |
| Kolmogorov Complexity | The tape holds a cell per instruction; one written in the run lengthens it in place; no Frequency | ψ(Ω_ψ(Ω_TFBO)) to the 10-cell ceiling | Halts +1 State each |
| Chaitin's Ω | A carry into the top halts the run and writes the next subscript for 2^instructions States; no Frequency | ε₀, TFBO, ψ(Ω_ε₀) | Cycles ×10 each |

Real results behind the rules:
- Halting Problem (Turing 1936): no machine decides halting; running a machine until it halts decides nothing, so the run must climb without ever halting.
- Recursion Theorem (Kleene 1938): every computable transformation f of programs has a fixed point e with φ_e = φ_f(e); only a Program the step leaves unchanged survives.
- Busy Beaver (Radó 1962): BB(n) is the most steps an n-state machine runs before halting; a fixed step budget rewards the machine that wastes none.
- Turing Jump (Turing 1939, Post): the jump A′, halting relative to an oracle A, computes more the stronger A is; the previous run is the oracle.
- Kolmogorov Complexity (Kolmogorov 1965, Chaitin): a description of n symbols names only objects of about n symbols of complexity; extending it extends what it names.
- Chaitin's Ω (Chaitin 1975): Ω weighs each halting program by 2^−length and the weights share a finite budget; every halt here is paid by length.

## Verification

`npm run oracle` plays the tutorial and the campaign headless on worker threads (`sim/oracle/`, `ORACLE_WORKERS`): each step takes a feasible completion that raises the round, else the fastest, else the Halt with the most States per hour. Per completion it tries every affordable Program with Frequency on and off (Turing Jump: every preparation run; Kolmogorov Complexity: lengthening orders), prints what every finisher shares, results by approach, and the farming build entered plainly; then the closing run and the closure with each Challenge one completion short, dependencies (rewards removed), and timing (the three steps before). Output: `.claude/film/oracle/solver.txt`. `--matrix` prints results by State budget and completions (`STATES`, `DONE`, `CH`).
