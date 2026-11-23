# Playground

The Playground tab appears after the second Factor Shift and opens a full-screen section: the plaques stand in a column at the left, and a meadow of milestone hydras fills the rest while the main game keeps running. The hydras stand scattered over a ground plane in three receding bands of four; farther hydras are smaller and stand higher, and the front band fills first. Toys also have a depth, and a head touches only toys near its own depth. Each milestone hydra is drawn from the ordinal at which it unlocks, so it is the same tree that the main game shows there.

## Milestones

A milestone is reached when the live ordinal first passes its ordinal, also before the tab opens, and it stays reached after resets. Saves from before the Playground restore milestones from the first row of achievements. The list and the plaque text live in `src/config/playground.ts`.

- Nine milestones run from `ω²` to the Bachmann–Howard ordinal.
- SCG(13), the Buchholz hydra limit, and the extended Buchholz ordinal stay locked until an ending lets the main hydra climb past the BHO.
- An unreached milestone shows only a sleeping seed and a question mark: its name, ordinal, and hydra stay hidden.

## Size Rules

Each plaque states the size of its hydra under two regrowth rules:

- `r(n) = n` counts `H_α(n)`, the Hardy hierarchy. Named numbers sit on this scale; for example `H_(ω^(ω+1))(64) > g₆₄`, Graham's number. TREE and SCG plaques give lower bounds only.
- `r(n) = c` counts `n₀ + G_α(c)`, the slow-growing hierarchy. Each plaque names the larger hydra at which this rule catches up with `r(n) = n`: `Γ₀` under `r(n) = c` is Graham-sized, the BHO reaches `f_(ε₀)`, and at `ψ(Ω_ω)` both rules agree. Catch-up points past the BHO are estimates and read "near".
- Under `r(n) = 0` or `r(n) = 1` every count is at most `n₀` plus the number of root necks.

## Toys

| Toy | Feat |
| --- | --- |
| Ball | Solve a puzzle |
| Bubbles | Solve every armed puzzle |
| Hoop | Solve every contest puzzle |
| Kite | Win every Arena tier below the `ψ` jump |
| Top | Win every super-opponent tier |

Roots stay fixed. Every few seconds each head chooses to rest, to huddle with heads of a neighbouring hydra, or to play with an unlocked toy. A playing head bends and stretches only its own neck toward the toy and looks at it. Heads pass the hoop and the kite between hydras, keep the ball in the air, pop bubbles, and spin the fallen top.

## Stuck Toys

A ball, hoop, or top that lies beyond every neck's bend and stretch stays there. Heads that want it strain toward it and turn sad. The player picks the toy up and drags it: a slow release tosses the ball up, hangs the hoop on the nearest head, or spins the top; a fast release throws.
