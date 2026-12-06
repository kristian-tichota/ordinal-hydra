# Oracle Machine

The Oracle is the post-endgame stage after the Incrementyverse. Its first stage runs from ψ(Ω₃) to ψ(Ω_Ω): the top ring's subscript walks every countable term up to the 10-cell ceiling, then the tape closes into Ω.

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). An inner ring also stands on an empty entry (place 0). Inner tapes hold 2 cells, the top tape 3.
- The hydra is ψ₀ of every ring's entry, outermost first; an inner entry is usable only while ψ₀(top entry + entry) is normal. Only Ω₁ turns by itself (Frequency, bought with Cycles); a ring passing its last entry wraps and moves the ring above.
- Events run in order (`stepMachine`), so a run gives the same result for any step size, offline included. After the Limit, Ω₁ turns at 0.6 of its tutorial speed, Cycles come from Ω₁ alone, and Frequency gives ×1.35 per level (×1.55 with W2) up to level 3 (5 with W4).

## Label Tape

- After the Limit the rings are Ω₁, Ω₂, Ω₃ and the top Ω_α. L(s) lists every countable term of at most s cells, ascending (`src/math/tape.ts`): 22 entries at 4 cells, 198 at 6, 2,135 at 8, 25,700 at 10.
- Each completed top dial writes α's next entry and restarts every dial. The tape length is a run setting up to 4 cells plus one per three completions, never below the last Halt's tape or the longest tape used (`maxTape`); a change restarts the run at ω.
- Landmarks (`LANDMARKS`): ε₀, ζ₀, Γ₀, Ackermann, SVO, LVO, BHO, TFBO = ψ(Ω_ω), then the ceilings ψ(Ω_ε₀) … to 10 cells.

## Stages

- Tutorial: Ω₁ to Ω₆ by counting; the Limit folds Ω₄–Ω₆ into Ω_ω, opens the Program, and grants 4 States.
- A Halt needs a tape ceiling rising with the Halt count and grants States. The Program (Write, Move, Query; four instructions each, bought in column order) costs States; Rewrite returns them and restarts the run.
- Close: a run that wrote every entry of the 10-cell tape from ω stands on its ceiling; the tape closes, the hydra reads ψ(Ω_Ω), and the stage ends. Only 18 completions open the 10-cell tape.

## Challenges

Three completions each (`ORACLE_CHALLENGES`); goals are subscripts, Chaitin's Ω's a number of Programs. Rewards act outside their own Challenge; those marked "outside Challenges" act in plain runs only (Halts, setups, the closing run). Carry rewards multiply. The late rewards (Turing Jump 2 and 3, Halting Problem 2 and 3) come once the Program is nearly full, so they speed the closing run instead of granting States. A halted run stays halted, its reason shown; a completed Challenge can be entered again and completes nothing. The names are flavour; each rule is a plain machine rule with one live readout.

| Challenge | Rule (1 · 2 · 3) | Readout | Rewards |
| --- | --- | --- | --- |
| Halting Problem | Before each subscript buy an instruction or Frequency level · an instruction · a Frequency level; otherwise the subscript halts the run. Autobuy counts once per batch. Goals BHO, ε₀, ω³ | next subscript: allowed / halts | Ω₁ carries ×2, Frequency cap +1, Ω₁ carries ×2 more (all outside Challenges) |
| Recursion Theorem | Each subscript adds 1 · 2 · 3 instructions per column, counts wrap past 4 to 0; the machine runs the new build at once; the Program is fixed. Goals ω², ω^ω+1, ω^ω+1 within 34,000 · 53,000 · 53,000 Ω₁ steps (goal label); a run out of steps halts, so only one or two starting builds per completion arrive in time | next subscript: the build it makes · Ω₁ steps left | Halts +1, +2, +2 |
| Busy Beaver | Run lasts 1,200 · 600 · 900 s, +500 · 120 · 150 s per subscript, at most 2 · 4 · 6 instructions; completes when the clock runs out at or past the goal (goal label "end at or past"). At the ceiling machine and clock freeze, so a build fast enough never ends | run ends in N s · past the goal: completes when the run ends in N s · tape full: clock stopped | Ω₁ tape 0 cells, inner tapes stay 2 cells (both outside Challenges); Frequency cap +1 |
| Turing Jump | Ω₂ and Ω₃ · Ω₂ · Ω₂ and Ω₃ halt the run on the place where they ended the last run · last Turing Jump run · last halted run (Halts count). Runs that never moved are skipped; a completing Turing Jump run counts as the last run and the last Turing Jump run, not as a halted run; a place past the dial never comes up | banned place on each ring row | Halts +1; Frequency cap +1 outside Challenges (twice) |
| Kolmogorov Complexity | Tape = 1 cell per instruction (4–10); a purchase lengthens it in place, α kept. At most 2^cells subscripts · Ω₁ gets 2^(20−cells) · 2^(22−cells) steps in all | subscripts or Ω₁ steps left | Halts +1, +2, +2 |
| Chaitin's Ω | Runs end at their first subscript and collect their Program unless it is inside a collected one or holds one (inside: the other owns all its instructions); 6 · 10 · 9 Programs, the third each within 3,072 Ω₁ steps (goal label; a run out of steps restarts and collects nothing). Nine is the most any States allow under that cap; entering starts a new collection | n/goal Programs · this one: new / inside X / holds X · Ω₁ steps left | Halts +1, +1, +2 |

## Verification

`npm run oracle` plays the tutorial and the campaign headless on worker threads (`sim/oracle/`): each step takes the fastest completion that finishes, else the Halt with the most States per hour. Per completion it tries every affordable Program with Frequency on and off, plus each rule's moves: Halting Problem purchase plans (dynamic programming over build and Frequency per subscript, replayed exactly), Recursion Theorem starting builds, Busy Beaver Frequency holds and raises and a purchase past the goal, Turing Jump setup runs (ended, exited, halted, or Halted at sampled moments), Kolmogorov lengthening on a stall, and Chaitin's Ω sets (branch and bound over single-Program times, replayed). `--matrix` (env `STATES`, `DONE`, `HALTS`, `CH`, `TOP`) probes single completions; `--out <file>` saves the report.
