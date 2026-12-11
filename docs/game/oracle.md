# ITTM

The ITTM is the stage after the Incrementyverse (code name `oracle`). Its rings write the hydra; after the Limit the top ring's subscript walks a label tape toward ψ(Ω_Ω).

## Counting

- Ring k carries a dial: every sum of label-k collapses ψ_k(a) within its tape (cells = nodes), ascending (`src/math/dial.ts`). Inner rings hold 2 cells; the top ring 2 before the Limit and 3 after. An inner ring also stands on an empty entry.
- The hydra is ψ₀ of every ring's entry, outermost first. Only Ω₁ turns by itself, at a speed set by Frequency (bought with Cycles, no level cap) and replay completions; a ring passing its last entry wraps and moves the ring above.
- Events run in order (`stepMachine`), so a run gives the same result for any step size, offline included. The machine keeps running during replays.

## Label Tape

- L(s) holds every normal countable term of at most s cells in true order. The machine computes the entry after α on demand (`nextEntry`); no list is stored. Exact counts of long tapes are infeasible, so the interface shows no rank.
- Each completed top dial writes α's next entry. The tape length is a run setting from 4 cells to the end tape (`ORACLE.endTape`); a change restarts the run at ω.
- Milestones are the named ordinals (`NAMED`) and every tape ceiling (`milestones`), shown as a strip: passed ones filled, the next one outlined.

## Tabs

| Tab | Analogue | Holds |
| --- | --- | --- |
| ITTM | Markup | Cycles, Frequency and its autobuyer, Limit, Halt, Close, the subscript, milestones, tape length |
| Upgrades | Boosters | States and the replay upgrades; Refund returns their States and restarts the run |
| Replays | Challenges | Each replay's rule, goal, reward, entry, and exit |

- A Halt needs a tape ceiling one cell higher every two Halts and grants 1 State plus 1 per ceiling reached. The Limit grants 4 States.
- Close: the run on the end tape that stands on its ceiling closes it; the hydra reads ψ(Ω_Ω) and the stage ends.

## Replays

- A replay sets the main game aside (a save inside the ITTM state), starts a new main game under one changed rule, and restores the main game on exit or completion. Tree, Arena, and puzzle effects stay out; the clock runs at real time; the screen turns greyscale. Reaching the OP goal completes it and multiplies Ω₁'s speed.

| Replay | Rule | Goals | Ω₁ speed |
| --- | --- | --- | --- |
| Base 3 | Start at base 3; each Factor Shift raises the base by 1 | 10¹³⁰, 10²⁰⁰, 10²⁵⁰ | ×2, ×3, ×5 |

Upgrades: exponents stay in base 3 (`subBase`); Markup reads ω as 10 + Factor Shifts (`readBase`). `npm run replay -- <hours> [goals] [sets]` plays every Factor Shift count with each upgrade set (`sim/replay.ts`). Either upgrade alone leaves zero Factor Shifts best (10¹¹⁰ OP in 4 h at most); both together make every goal need shifts: 10¹³⁰ from 2 shifts (1.3 h) to 7 (20 min), 10²⁰⁰ from 4, 10²⁵⁰ from 5. Seven shifts are always fastest.
