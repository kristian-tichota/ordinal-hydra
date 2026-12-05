# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω): the top ring's subscript walks every countable term up to the 10-cell ceiling, then the tape closes into Ω.

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells, the top tape 3.
- The hydra is ψ₀ of every ring's entry, outermost first; an inner entry is usable only while ψ₀(top entry + entry) is normal. Only Ω₁ turns by itself (Frequency, bought with Cycles); a ring passing its last entry wraps and moves the ring above.
- Labels are terms (`src/math/extended.ts`); a transfinite label draws as a floor (`src/view/floors.ts`).

## Label Tape

- After the Limit the rings are Ω₁, Ω₂, Ω₃ and the top Ω_α. L(s) lists every countable term of at most s cells, label nodes included, ascending (`src/math/tape.ts`): 22 entries at 4 cells, 198 at 6, 2,135 at 8, 25,700 at 10. The ceiling of L(s) is ψ(Ω_c), c the ceiling of L(s − 2).
- Each completed top dial writes α's next entry and restarts every dial. The head writes 0.1 entries/s, ×3 for each completion every Challenge has (2.7/s with all 18).
- The machine runs the top ring as label 4 (order-isomorphic dials for every α above 3, tested).
- The tape length (4–10) is a run setting; a change restarts the run at ω. Tapes build in 4 ms slices (`warmTapes`), never stalling a frame.
- Landmarks (`LANDMARKS`, cells): ε₀ 3, ζ₀ 5, Γ₀ 7, Ackermann 9, SVO 8, LVO 9, BHO 4, TFBO = ψ(Ω_ω) 4, then the ceilings ψ(Ω_ε₀) 5 … 10. All lie on L(10), so its full climb visits each.

## Stages

- Tutorial: Ω₁ to Ω₆ by counting; the Limit folds Ω₄–Ω₆ into Ω_ω and opens the Program.
- A Halt needs a tape ceiling rising with the Halt count and grants 1 State per ceiling reached plus bonuses. The Program (Write, Move, Query; four instructions each, bought in column order) costs States; Rewrite returns them.
- Close: on the 10-cell tape with α on its ceiling, the tape closes, the top ring becomes Ω_Ω, and the hydra reads ψ(Ω_Ω) (`closed`). The nesting ceilings ψ(Ω_ψ(Ω_…)) approach ψ(Ω_Ω), the least fixed point of α ↦ ψ(Ω_α).

## Challenges

Six Challenges, three completions each; goals are subscripts. A run that writes a subscript leaves its tape rank as the prior (`prior`).

| Challenge | Rule | Goals | Rewards | Real result |
| --- | --- | --- | --- | --- |
| Halting Problem | A carry into the top halts the run; the top turns by itself at 1/200 base speed; no rewards | ω², ω^ω, ε₀ | inner tapes −1 outside, Halts +2, Q4 starts at ψ(Ω_ω) | Turing 1936: no machine decides halting; running a machine to its halt decides nothing |
| Recursion Theorem | Each subscript step adds an instruction to every written column; a changed Program halts | TFBO, ψ(Ω_ε₀), ψ(Ω_TFBO) | carries ×2 each | Kleene 1938: every program transformation f has a fixed point e with φ_e = φ_f(e) |
| Busy Beaver | Ω₁ stops after 1.2·10⁵, then 3·10⁴, then 3·10³ entries | ψ(Ω_ε₀), ψ(Ω_TFBO), ψ(Ω_ψ(Ω_ε₀)) | Ω₂, Ω₃ tape 1 cell; Ω₁ carries every entry | Radó 1962: BB(n), the most steps an n-state machine runs before halting |
| Turing Jump | Ω₁ turns at the prior per minute; no Frequency | TFBO … ψ(Ω_TFBO) | Ω₁ base speed ×4 outside Challenges, each | Post–Turing: the jump A′ (halting relative to A) computes more the stronger its oracle |
| Kolmogorov Complexity | The tape is as long as the Program; an instruction written in the run lengthens it in place | ψ(Ω_ψ(Ω_TFBO)) … 10-cell ceiling | Halts +1 State each | Kolmogorov–Chaitin: a description of n symbols names only objects of complexity about n; more axioms name more |
| Chaitin's Ω | A carry into the top halts the run and writes the next subscript for 2^instructions States | ε₀ … TFBO | Cycles ×10 outside Challenges, each | Chaitin 1975: Ω weighs each halting program by 2^−length; the weights share a finite budget |

## Verification

`npm run oracle` plays the tutorial and the campaign headless (`sim/oracle/`): at each step the fastest feasible completion, else the Halt with the most States per hour. Per completion it tries every affordable Program with Frequency on and off (Turing Jump: every preparation run; Kolmogorov Complexity: lengthening orders), prints the best, what every finisher shares, and the farming build's result; then dependencies (rewards removed), timing (the three steps before), the closing run, and the closure without each Challenge's last completion. Output: `.claude/film/oracle/solver.txt`. `--matrix` prints Challenge results by State budget and completions (`STATES`, `DONE`, `CH`).
