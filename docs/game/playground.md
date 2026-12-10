# Playground

The Playground tab appears after the second Factor Shift. While it is the current tab, its stage replaces the main hydra and the main game keeps running. The twelve milestone hydras stand in order along one gently rolling ground line, each with its ordinal and name beneath it. Clicking a hydra opens a card above it with its size rules; the panel lists the ordinals reached ("Ordinals reached") and the toys with their feats. Each milestone hydra is drawn from the ordinal at which it unlocks, so it is the same tree that the main game shows there.

## Milestones

A milestone is reached when the live ordinal first passes its ordinal, also before the tab opens, and it stays reached after resets. Saves from before the Playground restore milestones from the first row of achievements. The list and the plaque text live in `src/config/playground.ts`.

- Nine milestones run from `ω²` to the Bachmann–Howard ordinal.
- SCG(13), the Buchholz hydra limit, and the extended Buchholz ordinal stay locked until an ending lets the main hydra climb past the BHO.
- An unreached milestone shows only a plain circle and a question mark: its name, ordinal, and hydra stay hidden.

## Size Rules

Each plaque states the size of its hydra under two regrowth rules, labelled "Regrowth = counter" and "Constant regrowth":

- `r(n) = n` counts `H_α(n)`, the Hardy hierarchy. Named numbers sit on this scale; for example `H_(ω^(ω+1))(64) > g₆₄`, Graham's number. TREE and SCG plaques give lower bounds only.
- `r(n) = c` counts `n₀ + G_α(c)`, the slow-growing hierarchy. Each plaque names the larger hydra at which this rule catches up with `r(n) = n`: `Γ₀` under `r(n) = c` is Graham-sized, the BHO reaches `f_(ε₀)`, and at `ψ(Ω_ω)` both rules agree. Catch-up points past the BHO are estimates and read "near".
- Under `r(n) = 0` or `r(n) = 1` every count is at most `n₀` plus the number of root necks.

## Toys

| Toy | Feat |
| --- | --- |
| Ball | Solve a puzzle |
| Bubbles | Solve every puzzle with tools |
| Hoop | Solve every contest |
| Kite | Reach every Arena goal |
| Top | Collapse once |

Roots stay fixed. Every few seconds each head chooses a pastime: mostly rest, sometimes a huddle with heads of a neighbouring hydra, or play with an unlocked toy, a nearer toy more often. A resting head glances at a ball or hoop that flies past. A playing head bends and stretches only its own neck toward the toy and looks at it. Heads pass the hoop and the kite between hydras, pop bubbles, and spin the fallen top again; it spins for 9 to 17 s and glides on one or two gaps between hydras, turning back at the outermost reached hydras. A ball goes to a head of another hydra 1.5 to 5 spacings away and a hoop 1.2 to 4 spacings away, favouring farther hydras and those that have waited longest for a toy; the kite passes to a head up to 3 spacings away, and the string slides between them when they cannot meet. A head busy with one toy is not passed another. Heads that grow in after the tab opens join the play. A head catches the ball in its mouth, sometimes holds it still for a moment, swings down and back, then thrusts up toward another head and lets go at the top of the thrust; the receiver waits where the ball will land. Now and then the receiver fumbles: the ball pops off its mouth and falls close by. With few hydras on stage, a head often rests with the ball for a few seconds before its throw. Heads move on stiffer springs while they throw. The kite is a delta sail with a `:3` face. It leans into its motion, billows, and shakes in a gust every 6 to 11 s; its tail of two small sails trails behind it, and its string sags.

## Stuck Toys

When a ball, hoop, or top comes to rest, nearby resting heads look at it and the nearest head that reaches it fetches it: a head reaches a toy on the ground when the toy lies within its neck's stretch to either side; the head dips toward it, and after a moment the ball hops to its mouth, the hoop hangs on it, or the top spins again. Toys start, spin, and spawn bubbles above the reached hydras. A toy beyond every neck's bend and stretch stays there: the nearest head strains toward it and turns sad, and the nearest heads are called again every few seconds. The player picks a toy up and drags it. On release the ball flies to the nearest head when slow and is thrown when fast, the hoop hangs on a head it is released beside or is thrown, and the top drops to the ground below and spins there.
