# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω): the top ring's subscript walks every countable term up to the 10-cell ceiling, then the tape closes into Ω.

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). An inner ring also stands on an empty entry. Inner tapes hold 2 cells, the top tape 3.
- The hydra is ψ₀ of every ring's entry, outermost first; an inner entry is usable only while ψ₀(top entry + entry) is normal. Only Ω₁ turns by itself (Frequency, bought with Cycles); a ring passing its last entry wraps and moves the ring above.
- The machine runs events in order (`stepMachine`): every carry, write, halt, and Frequency purchase lands at its exact moment, so a run gives the same result for any step size, offline included. After the Limit, Ω₁ turns at 0.6 of its tutorial speed (Busy Beaver keeps it), Cycles come from Ω₁ alone, and Frequency gives ×1.35 per level (×1.55 with W2) up to level 3 (5 with W4).

## Label Tape

- After the Limit the rings are Ω₁, Ω₂, Ω₃ and the top Ω_α. L(s) lists every countable term of at most s cells, ascending (`src/math/tape.ts`): 22 entries at 4 cells, 198 at 6, 2,135 at 8, 25,700 at 10. The ceiling of L(s) is ψ(Ω_c), c the ceiling of L(s − 2).
- Each completed top dial writes α's next entry and restarts every dial. The tape length is a run setting up to 4 cells plus one per three completions, never below the last Halt's tape (`maxTape`); a change restarts the run at ω.
- Landmarks (`LANDMARKS`): ε₀, ζ₀, Γ₀, SVO, Ackermann, LVO, BHO, TFBO = ψ(Ω_ω), then the ceilings ψ(Ω_ε₀) … to 10 cells.

## Stages

- Tutorial: Ω₁ to Ω₆ by counting; the Limit folds Ω₄–Ω₆ into Ω_ω, opens the Program, and grants 4 States.
- A Halt needs a tape ceiling rising with the Halt count and grants States. The Program (Write, Move, Query; four instructions each, bought in column order) costs States; Rewrite returns them, except while a Challenge fixes the Program.
- Close: a run that wrote every entry of the 10-cell tape from ω stands on its ceiling; the tape closes, the hydra reads ψ(Ω_Ω), and the stage ends. Only 18 completions open the 10-cell tape.

## Challenges

Three completions each; goals are subscripts, Chaitin's Ω's are Ω thresholds. Rewards act outside their Challenge; the Halting Problem, Busy Beaver, Turing Jump, Kolmogorov Complexity 3, and Chaitin's Ω 3 run the bare machine. A halted run stays halted, with its reason shown. A machine change is a step that changes Ω₁'s speed, a carry's moves, or a tape; Recursion Theorem also counts where runs start (Q4).

| Challenge | Rule by completion | Rewards |
| --- | --- | --- |
| Halting Problem | The Oracle predicts each subscript from the machine at the last one; a subscript written after no change it cannot foresee halts the run (D halts what the predictor says reaches the goal). It foresees nothing, then Frequency, then carries and tapes; each Chaitin's Ω completion passes one predicted subscript | Ω₁ carries move 2; Halts +1; Halts +2 |
| Recursion Theorem | The Program is fixed; the first subscript step rewrites it: each column takes the next column's count plus one (Query takes Write's; counts wrap past four); then the previous column's count minus one (taking from an empty column halts); then two steps of the next column's count plus two. A rewrite that changes the Program's own motion halts; rewards never mask it | Ω₁ carries ×2, Halts +1; Halts +2; Halts +2 |
| Busy Beaver | Ω₁ burns fuel per entry and refuels per subscript written; at most 2, 4, 6 instructions, fixed for the run; completes once the fuel runs out | Ω₁ tape 0 cells; inner tapes stay 2 cells; top tape 2 cells |
| Turing Jump | Ω₂ and Ω₃ (then Ω₂, then both) halt the run on the entry their ring last stood on in the previous run, on any entry if it never stood on one; the second needs a Turing Jump run as its oracle, the third a Turing Jump run its own oracle halted | Halts +1 each |
| Kolmogorov Complexity | Tape = one cell per instruction (4 to 10); at most 2ˢ subscripts on s cells; Q4's start applies. First the Program is fixed; then an instruction written in the run lengthens the tape in place and Ω₁ stops after 2^(18−s), then 2^(26−s) entries in all | Halts +1; Halts +2; Halts +2 |
| Chaitin's Ω | A Program halts at its first subscript; Ω gains 2^−(n+1), n = instructions, unless a counted Program is its prefix or extension or Ω would pass the goal; goals exactly 3/4, 5/8, then 1/4 counting only halts within 4,096 Ω₁ entries | Halting Problem passes; Cycles ×10 each |

Real results behind the rules:
- Halting Problem (Turing 1936): given a halting decider H, the diagonal machine D halts exactly when H says it will not, so no H exists; the run survives only by changing what the Oracle saw.
- Recursion Theorem (Kleene 1938): every computable rewrite f has a fixed point e with φ_e = φ_f(e); here a Program whose rewrite leaves its own machine unchanged.
- Busy Beaver (Radó 1962): BB(n) is the longest run of a halting n-state machine; the champion is the thriftiest machine that still halts, and thriftier ones run forever.
- Turing Jump (Kleene–Post 1954): A′ is the halting problem relative to A; the forbidden entries come from the oracle run's content; a jump run its oracle halted is a member of A′, so the third computes relative to 0′.
- Kolmogorov Complexity (Kolmogorov 1965, Levin 1973): fewer than 2ˢ descriptions are shorter than s; K(x | y) can be far below K(x); Levin's Kt charges length plus log₂ of time.
- Chaitin's Ω (Chaitin 1975): Ω = Σ 2^−|p| over a prefix-free set of halting programs (Kraft); Ω's first n bits decide halting for programs of at most n bits; each goal is an exact binary prefix, met by a prefix-free set with that expansion.

## Verification

`npm run oracle` plays the tutorial and the campaign headless on worker threads (`sim/oracle/`): each step takes the fastest completion that finishes, else the Halt with the most States per hour. Per completion it tries every affordable Program with Frequency on and off on every allowed tape, plus the moves each rule invites (Halting Problem surprises, held Frequency, in-run lengthening, oracle chains and halted jumps, Kraft antichains), judged against the 7-day offline cap, and reports the farming build and the full Program. Then the Close with each Challenge one completion short, every completion at the step before it, and each completion with another Challenge's last reward level swapped for Halt-only rewards (best tries replayed first, a full search only when they fail). `--out <file>` saves the report.
