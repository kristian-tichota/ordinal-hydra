# Tree

Golden Apples from the Arena and Lemmas from puzzles buy leaves of one shared tree in the Tree tab. Every leaf speeds the game clock or one subsystem; no leaf moves an Ordinal Markup cost, goal, cap, or unlock. Effects and prices live in `src/config/tree.ts`.

## Structure

- The root raises the clock by a whole factor per level and costs Golden Apples only, without tax.
- Each of four routes has three layers and a top. A layer holds one Golden Apple leaf and one Lemma leaf; it opens once the layer below holds a leaf. The top needs both leaves of the third layer and costs both currencies.
- Tax: the held cost of a currency is its base cost times the number of routes that hold that currency. The full supply reaches one top; two routes stop near the third layer.
- The Tree tab draws the routes as a skill tree on the stage: one icon per leaf, held leaves filled, affordable leaves outlined in the action colour, locked leaves dashed. Hovering a leaf shows its name, effect, and taxed price or removal reset; the panel lists the purse, the clock, the root, and each route's factor.
- Removing a leaf also removes the leaves that lose support, returns the currency at once, and resets the run: a Factor Shift reset for layer 1, a Factor Boost reset for layers 2 and 3, a Collapse reset for the top, capped at the largest reset reached. A route change right after a natural reset is therefore nearly free.

## Routes

| Route | Clock | Subsystem leaf |
| --- | --- | --- |
| Dilation | Constant | Tier 1 and Tier 2 |
| Recurrence | Base factor, more while below the last run's peak: shifts in a Boost run, Boosts in a Collapse run | Cardinals |
| Fixed Point | Rises with real time since the last milestone (Factor Shift, completion, Boost, Collapse, Singularity) | Dynamic Factor speed |
| Induction | Base factor, plus a share per achievement; Lemma leaves add puzzles, Arena tiers, completions, and compounding | Incrementy |

## Balance

`npm run routes -- [plans] [--scenes i,j]` plays the pacing bot with single routes, currency splits, two taxed routes, and a switching player (`watcher`) through five scenes. Measured 2026-11-24:

| Phase | Leading choice | Lead over the next |
| --- | --- | --- |
| Fast Factor Boosts | Dilation | ~25% |
| Walls before the first Factor Boost | Fixed Point Apples with Dilation Lemmas | ~5% |
| Walls with Factor Boosts, Singularity | Fixed Point | 10–70% |
| Long walls past 15 Factor Boosts | Two taxed routes | only choice that advances |
| Re-climb after a Collapse | Recurrence | ~35% |
| Omega Challenges | Induction | ~45% |

The switching player matches or beats every single route in each scene; an off-phase route trails the leader by up to about 2×. Against the former boons and Theorems, the casual bot reaches 15 Factor Boosts about 12% sooner with puzzles and about 12% later with the Arena alone.
