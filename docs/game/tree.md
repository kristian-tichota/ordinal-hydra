# Tree

Trophies from the Arena and Puzzle points from puzzles buy leaves of one shared tree in the Tree tab. Every leaf raises game speed or speeds one subsystem; no leaf moves an Ordinal Markup cost, goal, cap, or unlock. Effects and prices live in `src/config/tree.ts`. Route and leaf names state their effect; ids (`dilation`, `recurrence`, `fixed`, `induction`, glyph ids) stay.

## Structure

- The root raises game speed by a whole factor per level, without tax. Its first four levels cost Trophies; its last two also cost Puzzle points and take exactly what one full route leaves of the full supply.
- Each of four routes has three layers and a top. A layer holds one Trophy leaf and one Puzzle point leaf; it opens once the layer below holds a leaf. In Catch-up speed, Rising speed, and Achievement speed the first Puzzle point leaf also needs the first Trophy leaf, since their Puzzle point leaves refine that leaf. The top needs both leaves of the third layer and costs both currencies.
- Tax: the held cost of a currency is its base cost times the number of routes that hold that currency. The full supply reaches one top; two routes stop near the third layer.
- Removing a leaf also removes the leaves that lose support, returns the currency at once, and resets the run: a Factor Shift reset for layer 1, a Factor Boost reset for layers 2 and 3, a Collapse reset for the top, capped at the largest reset reached. Inside the Incrementyverse, any removal resets only the Incrementyverse ordinal. A route change right after a natural reset or a Fractal Shift is therefore nearly free. A removal that causes a Collapse reset first opens a warning overlay that lists the losses, read from the same removal on a copy of the state; only the Options switch "Warn before tree Collapse resets" turns the overlay off.
- The Tree tab draws a trunk and one stem per route on the stage. Trophy leaves are circles, Puzzle point leaves rounded squares, tops diamonds; held leaves are filled, affordable leaves outlined in the action colour, locked leaves dashed. Hovering a leaf shows its name, effect, price with any tax, what it needs, or for a held leaf the reset its removal causes and the time since the last such reset. The panel lists Trophies and Puzzle points by name beside their icons, the game speed, the root, and each held route's live state: the rise, the run against its peak, or the achievement count.

## Routes

| Route (id) | Game speed | Subsystem leaf |
| --- | --- | --- |
| Constant speed (`dilation`) | Constant | Tier speed: Tier 1 and Tier 2 |
| Catch-up speed (`recurrence`) | Base factor, more while below the last run's peak: Factor Shifts in a Factor Boost run, Factor Boosts in a Collapse run; never inside the Incrementyverse | Cardinal gain |
| Rising speed (`fixed`) | Rises with real time since the last reset or completion (Factor Shift, completion, Factor Boost, Collapse, Singularity, Fractal Shift) | Faster Dynamic |
| Achievement speed (`induction`) | Base factor, plus a share per achievement; Puzzle point leaves add puzzles, Arena goals, completions, and compounding | Incrementy gain |

| Route | Layer 1 (Trophy, Puzzle point) | Layer 2 | Layer 3 | Top |
| --- | --- | --- | --- | --- |
| Constant speed | Speed up, Speed in Challenges | Tier speed, Small speed up | Speed up twice, Speed outside Challenges | Speed per leaf |
| Catch-up speed | Catch-up, Catch-up fade | Cardinal gain, Bigger catch-up | Catch-up twice, Best of three | Half-peak speed |
| Rising speed | Speed rise, Faster rise | Faster Dynamic, Keep on completion | Higher rise, Keep on Shift | Highest rise |
| Achievement speed | Achievement bonus, Wins count | Incrementy gain, Compounding | Stronger bonus, Completions count | Speed per layer |

## Balance

`npm run routes -- [plans] [--scenes i,j]` plays the pacing bot through six scenes, from a fresh save to the end of the Incrementyverse. A plan names one route by id (`fixed`), two taxed routes (`fixed,dilation`), Trophy and Puzzle point routes apart (`fixed+dilation`), `root`, or the switching player `watcher`. Measured 2026-11-29:

| Phase | Leading choice | Lead over the next |
| --- | --- | --- |
| Before the first Collapse | Rising speed with Constant speed, two taxed routes | 20–50% over the best single route |
| Re-climb after a Collapse | Catch-up speed | 10–50% over Constant speed |
| Singularity, early Omega Challenges | Catch-up speed | ~60% over Achievement speed |
| Omega Challenges from Singularity level 100 | Achievement speed | 25–85% over Catch-up speed and Constant speed |
| Incrementyverse | Achievement speed | ~10% over Constant speed, ~20% over Rising speed |

The switching player matches the leader in every scene. An off-phase route trails the leader by up to about 4×, and Catch-up speed alone does not finish the Incrementyverse. The casual bot earns Trophies only for the root, so only Constant speed's Puzzle point leaves act in its scene.
