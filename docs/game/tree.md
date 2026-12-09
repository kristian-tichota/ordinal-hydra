# Tree

Golden Apples from the Arena and Lemmas from puzzles buy leaves of one shared tree in the Tree tab. Every leaf speeds the game clock or one subsystem; no leaf moves an Ordinal Markup cost, goal, cap, or unlock. Effects and prices live in `src/config/tree.ts`.

## Structure

- The root raises the clock by a whole factor per level, without tax. Its first four levels cost Golden Apples; its last two also cost Lemmas and take exactly what one full route leaves of the full supply.
- Each of four routes has three layers and a top. A layer holds one Golden Apple leaf and one Lemma leaf; it opens once the layer below holds a leaf. In Recurrence, Fixed Point, and Induction the first Lemma leaf also needs the first Apple leaf, since their Lemma leaves refine that leaf. The top needs both leaves of the third layer and costs both currencies.
- Tax: the held cost of a currency is its base cost times the number of routes that hold that currency. The full supply reaches one top; two routes stop near the third layer.
- Removing a leaf also removes the leaves that lose support, returns the currency at once, and resets the run: a Factor Shift reset for layer 1, a Factor Boost reset for layers 2 and 3, a Collapse reset for the top, capped at the largest reset reached. Inside the Incrementyverse, any removal resets only the Incrementyverse ordinal. A route change right after a natural reset or a Fractal Shift is therefore nearly free. A removal that causes a Collapse reset first opens a warning overlay that lists the losses, read from the same removal on a copy of the state; only the Options switch "Warn before tree Collapse resets" turns the overlay off.
- The Tree tab draws a trunk and one stem per route on the stage. Apple leaves are circles, Lemma leaves rounded squares, tops diamonds; held leaves are filled, affordable leaves outlined in the action colour, locked leaves dashed. Hovering a leaf shows its name, effect, price with any tax, what it needs, or for a held leaf the reset its removal causes and the time since the last such reset. The panel lists the purse, the clock, the root, and each held route's live state: the rise, the run against its peak, or the achievement count.

## Routes

| Route | Clock | Subsystem leaf |
| --- | --- | --- |
| Dilation | Constant | Tier 1 and Tier 2 |
| Recurrence | Base factor, more while below the last run's peak: shifts in a Boost run, Boosts in a Collapse run; never inside the Incrementyverse | Cardinals |
| Fixed Point | Rises with real time since the last milestone (Factor Shift, completion, Boost, Collapse, Singularity, Fractal Shift) | Dynamic Factor speed |
| Induction | Base factor, plus a share per achievement; Lemma leaves add puzzles, Arena tiers, completions, and compounding | Incrementy |

## Balance

`npm run routes -- [plans] [--scenes i,j]` plays the pacing bot through six scenes, from a fresh save to the end of the Incrementyverse. A plan names one route (`fixed`), two taxed routes (`fixed,dilation`), Apple and Lemma routes apart (`fixed+dilation`), `root`, or the switching player `watcher`. Measured 2026-11-29:

| Phase | Leading choice | Lead over the next |
| --- | --- | --- |
| Before the first Collapse | Fixed Point with Dilation, two taxed routes | 20–50% over the best single route |
| Re-climb after a Collapse | Recurrence | 10–50% over Dilation |
| Singularity, early Omega Challenges | Recurrence | ~60% over Induction |
| Omega Challenges from Singularity level 100 | Induction | 25–85% over Recurrence and Dilation |
| Incrementyverse | Induction | ~10% over Dilation, ~20% over Fixed Point |

The switching player matches the leader in every scene. An off-phase route trails the leader by up to about 4×, and Recurrence alone does not finish the Incrementyverse. The casual bot earns Golden Apples only for the root, so only Dilation's Lemma leaves act in its scene.
