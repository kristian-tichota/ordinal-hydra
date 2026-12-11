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

- A replay sets the main game aside (a save inside the ITTM state), starts a new main game under one changed rule, and restores it on exit or completion. The tree, Arena, puzzles, and achievements stay live, so the clock and Tier speeds follow the tree build, but only the tabs of the original game and Options show; the colours wash out. The header chip opens a card with the rule, the target, the owned ITTM upgrades, and exit; nothing tells whether the current base can reach the target.
- The goal is a target hydra: the replay completes once the hydra reaches it in a base that can write it (every digit below the base, exponents in the exponent base; `countIn`). Each completion multiplies Ω₁'s speed.
- ITTM progress multiplies Tier 1 in replays by 2 per tape ceiling of the subscript's furthest climb, up to ×1000 (`replayBoost`). The climb counts the ceilings reached plus the share of the way to the next: the position among the entries between the two ceilings on the tape two cells longer (`progressOf`), so the factor rises with each subscript written.

| Replay | Rule | Targets | Ω₁ speed |
| --- | --- | --- | --- |
| Base 3 | Start at base 3; each Factor Shift raises the base by 1 | ω^(ω²)·7, ω^9·9, ω^(ω²·2) | ×2, ×3, ×5 |

Upgrades: exponents stay in base 3 (`subBase`); Markup reads ω as 10 + Factor Shifts (`readBase`). `npm run replay -- --hours h --sets 00,11 --trees none,dilation --peaks 0,7` times every Factor Shift count from the bot's end-of-game save (`sim/replay.ts`). With the strongest tree route, each target has one working plan:

| Target | Plan | Time |
| --- | --- | --- |
| ω^(ω²)·7 | exponent upgrade, at least 5 shifts | 4–24 min with no ceilings |
| ω^9·9 | reading upgrade without the exponent upgrade, 7 shifts | 54 min at 7 ceilings, 10 min at 10 |
| ω^(ω²·2) | no shifts | 1.1 h at 7 ceilings, 13 min at 10 |
