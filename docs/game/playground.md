# Playground

The Playground tab replaces the main hydra on stage with a garden of milestone hydras while the tab is open. The main game keeps running. Each milestone hydra is the exact hydra of its ordinal, the same tree that the main game draws at that ordinal (`tests/game/playground.test.ts`).

## Milestones

A milestone is reached when the live ordinal first passes its ordinal, and it stays reached after resets. The list and the plaque text live in `src/config/playground.ts`.

- Nine milestones run from `ω²` to the Bachmann–Howard ordinal.
- SCG(13), the Buchholz hydra limit, and the extended Buchholz ordinal stay locked until an ending lets the main hydra climb past the BHO.
- An unreached milestone shows only a sleeping seed and a question mark: its name, ordinal, and hydra stay hidden.

## Size Rules

Each plaque states the size of its hydra under two regrowth rules:

- `r(n) = n` counts `H_α(n)`, the Hardy hierarchy. Named numbers sit on this scale; for example `H_(ω^(ω+1))(64) > G(64)`.
- `r(n) = c` counts `n₀ + G_α(c)`, the slow-growing hierarchy. Each plaque names the larger hydra at which this rule catches up with `r(n) = n`. At the BHO it reaches `f_(ε₀)`; at `ψ(Ω_ω)` both rules agree.
- Under `r(n) = 0` or `r(n) = 1` every count is at most `n₀` plus the number of root necks.

## Toys

| Toy | Feat |
| --- | --- |
| Ball | Solve every contest puzzle |
| Bubbles | Solve every armed puzzle |
| Hoop | Win every Arena tier below the `ψ` jump |
| Kite | Solve every `ψ` puzzle |
| Top | Win every super-opponent tier |

Roots stay fixed. Every few seconds each head chooses to rest, to huddle with heads of a neighbouring hydra, or to play with an unlocked toy. A playing head bends and stretches only its own neck toward the toy and looks at it; a toy out of reach is watched. Heads pass the hoop and the kite between hydras, keep the ball in the air, pop bubbles, and spin the top again when it falls.
