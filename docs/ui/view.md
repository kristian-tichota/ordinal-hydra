# View

## Rendering

- PixiJS draws the hydra; the interface is DOM.
- The simulation runs at a fixed 60 Hz. Rendering runs at the display rate. Every animated value is a critically damped spring stepped by its exact solution, so motion does not overshoot and does not depend on the frame rate.
- The tree is rebuilt at most 30 times per second into typed arrays. Nodes are matched by path hash, so unchanged necks keep their motion. Siblings stay in Cantor normal form order; within a run of identical siblings a node is keyed by the order in which it joined the run, and each new copy takes a seeded position in the run, so new heads appear at varying spots. A duel cuts the newest copy, which is the head that the next frame removes.
- The hydra is a node-link tree. The body is the root, knots are branch points, and heads are arrowheads with slit eyes. Necks are one mesh of tapered cubic ribbons.
- Nodes rest on concentric depth rings of an upward fan. Each subtree receives an angle that keeps every node clear of its neighbors. Six or more sibling heads alternate between two rows. A crowded fan first shrinks heads to 75 %, then widens all rings.
- Each neck is a joint: its angle relative to the parent neck and its length spring toward the rest layout, so a subtree rotates rigidly with its parent. New heads extend from their parent and cut heads retract into it. One slow wave travels across the fan. Necks undulate and a heartbeat travels from the body to the heads.
- The camera holds still while the hydra fits. It reframes at once when the hydra overflows and zooms in only to the bounds of the last 1.2 s.
- At most `VIEW.headCap` ends are visible. Levels open breadth-first, then runs of identical siblings split, deepest first. An unsplit run shows its eldest copy with a `×n` badge; a folded head also shows a second arrowhead behind it.
- The frame loop MUST NOT allocate. Ordinal and magnitude objects are created only by the 12 Hz interface update and by duels.

## Head Moods

- `src/view/mood.ts` gives each head a temperament from its path hash and place: heads near the body are bolder and calmer, deep heads livelier and more curious, flank heads watchful, gold heads proud, rose heads serene.
- Stimuli score nine eye shapes: neutral, blink, happy, excited, angry, sad, scared, sleepy, and wince. A head changes expression through a blink, only when the new score leads by a margin and the old one has held for 0.4 s.
- Stimuli: the hovered button (growth, reset, fight, unavailable, other), button presses, toasts, the pointer resting on a head (petted) or sweeping across it (flinch), a click on a head (poke), newborn siblings, Challenges, idleness (doze after 30 s, sleep later), and in a duel the opponent's distance, the next cut, cuts, passed goals, and the result. Events spread outward from their source.
- Eyes lead and the head follows. The head turns at most 0.75 rad by the sine of the bearing to its target, so a target behind the head never flips its turn. Expressions set posture and two idle oscillations; every value is a critically damped spring.

## Hydra Past the Bachmann–Howard Ordinal

- Past the BHO each Ordinal Markup mark is read as an exact Buchholz term (`src/math/buchholz.ts`), and the hydra is that term. A node label is the level `ν` of its `D_ν`: 1 is an `Ω` neck with a crown, 2 an `Ω₂` neck with a gem.
- Juxtaposition is a product and `ε_(Ω+x)` is `ψ₁(Ω₂x)`. An empty slot continues the previous mark: 1 for a factor, `ω` otherwise. Slots nest two levels deep.
- Every term is in Buchholz normal form, and the term never decreases as the ordinal grows. Where the displayed slot overflows to "Hacker Alert", the hydra computes the slot in log space; past the last mark it holds.

## Duel Animation

A duel plays the real battle as snapshots, one per beat; beats start at 560 ms and settle at 300 ms. Bare heads fall together. The first copy of a run is cut blow by blow down to six nested levels, so each regrowth is seen; the rest of the run then thins in whole copies, by halves or to the square root above 64 copies. Each whole copy adds its exact count (`consume` in `src/math/battle.ts`), so every snapshot is a state of the battle and the counter stays exact while it fits a double, then shows `…`. Buchholz hydras play blow by blow. The duel plays on until the hydra falls or its grafts grow too deep to draw; after 30 s an End button (`Esc`) appears, which pops every head and prints the final count. The counter rings at every tier goal it passes. A click on the stage shortens the beats. The game continues during the animation.

Each opponent is a token in its own color that carries its tool as a glyph: club, note, flame, drop, arrow, three bodies, or apple. At the first blow the tool leaves the token. It then rides a circle just outside the farthest head, at the polar angle of the next head to be cut, and faces that head. Each blow draws a stroke in the opponent's color across the cut neck. The tool chops with the stroke shape τ(1−τ)² over 0.24 s; a blow that lands during a chop starts no new chop. The hydra moves aside to clear the counter and the token, and its heads track the tool.

## Theme

The palette is Solarized. The light theme is the default and `T` switches to the dark theme.

## Frame Time

`npm run perf` loads a hydra of about 300 nodes with running automation, duels, and Markups, and removes the frame-rate limit.

| Renderer | Script time per frame, p50 | p99 |
| --- | --- | --- |
| AMD Radeon integrated, OpenGL ES | 0.05 ms | 0.80 ms |
| SwiftShader, software | 0.10 ms | 2.30 ms |

The budget for 180 Hz is 5.5 ms. Headless Chromium does not present at 180 Hz, so the presented frame interval is not measured.
