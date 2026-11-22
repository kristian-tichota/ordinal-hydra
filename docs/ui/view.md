# View

## Rendering

- PixiJS draws the hydra; the interface is DOM. The palette is Solarized: light by default, `T` switches to dark.
- Shape carries identity and colour carries role: cyan is the hydra and its charms, gold is currency, red is an opponent (rose past the ψ jump), blue is an action, and ink is all else. Every currency has its own glyph; `src/config/glyphs.ts` holds the path data that the interface and the canvas both draw.
- The simulation runs at a fixed 60 Hz. Rendering runs at the display rate. Every animated value is a critically damped spring stepped by its exact solution, so motion does not overshoot and does not depend on the frame rate.
- The tree is rebuilt into typed arrays when the shown ordinal changes. Nodes are matched by path hash, so unchanged necks keep their motion. Siblings stay in Cantor normal form order; within a run of identical siblings a node is keyed by the order in which it joined the run, and each new copy takes a seeded position in the run, so new heads appear at varying spots. A duel cuts the newest copy, which is the head that the next frame removes.
- The hydra is a node-link tree. The body is the root, knots are branch points, and heads are arrowheads with slit eyes. Necks are one mesh of tapered cubic ribbons.
- Nodes rest on concentric depth rings of an upward fan. Each subtree receives an angle that keeps every node clear of its neighbors. Six or more sibling heads alternate between two rows. A crowded fan first shrinks heads to 75 %, then widens all rings.
- Each neck is a joint: its angle relative to the parent neck and its length spring toward the rest layout, so a subtree rotates rigidly with its parent. New heads extend from their parent and cut heads retract into it. In main-game rebuilds a removed subtree instead flies into the tip of the nearest new or grown node, a new node starts where the removed heads gather, and their necks fade as they shrink (`Slots.fuse`). One slow wave travels across the fan. Necks undulate and a heartbeat travels from the body to the heads.
- The camera holds still while the hydra fits. It reframes at once when the hydra overflows and zooms in only to the bounds of the last 1.2 s.
- At most `VIEW.headCap` ends are visible. In a duel the path to the next cut opens first and shows the copy that is cut. Levels then open breadth-first, then runs of identical siblings split, deepest first. An unsplit run shows its eldest copy with a `×n` badge; a folded head also shows a second arrowhead behind it and grows with `log n` up to 1.6 times.
- The frame loop MUST NOT allocate. Ordinal and magnitude objects are created only by the 12 Hz interface update and by duels.

## Pacing

- `src/view/pace.ts` chooses the shown ordinal from the live one every frame, so that the hydra changes at most about five times per second.
- Growth: the growth of the last second sets a tier `k` at which at most five heads appear per second. Terms below `base^k` are hidden; below one such head only the leading power shows. On the `ψ` scale, remainders below `3^k` are hidden. The tier rises at once and falls by half every 0.3 s, so hidden terms return when growth slows.
- Drops: a lower live ordinal shows after 0.25 s. Resets less than 1.5 s apart show as the peak of their cycle. Loose root heads that grow faster fold into one `×n` head.
- Player commands show at once and do not count as growth.

## Head Moods

- `src/view/mood.ts` gives each head a temperament from its path hash and place: heads near the body are bolder and calmer, deep heads livelier and more curious, flank heads watchful, crowned heads proud, rose heads serene.
- Stimuli score nine eye shapes: neutral, blink, happy, excited, angry, sad, scared, sleepy, and wince. A head changes expression through a blink, only when the new score leads by a margin and the old one has held for 0.4 s.
- Stimuli: the hovered button (growth, reset, fight, unavailable, other), button presses, toasts, the pointer resting on a head (petted) or sweeping across it (flinch), a click on a head (poke), newborn siblings, Challenges, idleness (doze after 30 s, sleep later), and in a duel the opponent's distance, the next cut, cuts, passed goals, and the result. Events spread outward from their source.
- Eyes lead and the head follows. The head turns at most 0.75 rad by the sine of the bearing to its target, so a target behind the head never flips its turn. Expressions set posture and two idle oscillations; every value is a critically damped spring.

## Hydra Past the Bachmann–Howard Ordinal

- Past the BHO each Ordinal Markup mark is read as an exact Buchholz term (`src/math/buchholz.ts`), and the hydra is that term. A node label is the level `ν` of its `D_ν`: 1 is a cyan `Ω` neck with a crown, 2 a rose `Ω₂` neck with a gem.
- Juxtaposition is a product and `ε_(Ω+x)` is `ψ₁(Ω₂x)`. An empty slot continues the previous mark: 1 for a factor, `ω` otherwise. Slots nest two levels deep.
- Every term is in Buchholz normal form, and the term never decreases as the ordinal grows. Where the displayed slot overflows to "Hacker Alert", the hydra computes the slot in log space; past the last mark it holds.

## Duel Animation

- A duel plays the real battle as snapshots, one per beat; the first beat lasts 600 ms and each next one 22 % less, down to 200 ms (`VIEW.duel*`), then decelerates back toward 600 ms as the hydra drops to its last simple blows, ending within about 16 s. Each beat either cleaves a neck so its subtrees expand up to the remaining `VIEW.headCap` budget (including representative bursts past exact doubles) or sweeps an entire repeated run at once, leaving the final three bare heads to fall one by one.
- Every snapshot is a state of the battle with its exact count (`consume` and `tally` in `src/math/battle.ts`), held as a `Decimal`: a number, a tower, or `H` at the root necks already cut. Where a count has no closed form, `tally` holds the last clean root-neck count through the burst, and on a second click blows briskly clear a third of the root runs. Buchholz hydras graft cardinal heads and sweep repeated sibling runs.
- A duel that wins its tier stops at the blow that first reaches the goal and holds that hydra for 2 s; End or the time limit jumps there. `seek` finds that state exactly where its counts stay below 10³⁰⁰, its run sizes below 2⁵³, and its descent within 256 levels; elsewhere the duel stops at the first snapshot past the goal. A lost duel, or a won one on the ψ scale, that is not over after 30 s, at depth 20, or on End (`Esc`, offered after 6 s) closes with a sweep: a Buchholz hydra is first cut down to its root heads, its top layer on each beat (at most 8 beats of 260 ms); then the tool crosses the rim, the heads pop, and the counter climbs through at most four passed tier goals to the final count.
- The large counter is the live counter that sets the regrowth. `Σ` below it is the running total where the two differ (Lull, Volley). A beat that moves the total sends one sparkle from the cut to it. The total bumps at every tier goal it passes and rings gold at a newly won one.
- Each opponent and charm carries one terse hint line (`src/config/arena.ts`); `src/view/feats.ts` shows each ability as one glyph, and the hydra shows its effect. Drain: a drop flows to the opponent, `r(n)` steps down, and the hydra fades pale over 0.6 s. Lull: a note reaches the hydra, the heads fall asleep, and the live counter falls to 1 while its gain flies into `Σ`, at the start and after each root neck. Torch: a flame at a cut stump leaves an ember on the body. Volley: an arrow at the largest neck and a dimmed live counter. The first play holds the blows for 0.9 s, and two first plays on one blow run in turn. Later, only Lull and Torch replay, briefly. Each play lands where it started, even after later blows.
- Worn charms show on the hydra (`src/view/charms.ts`): water from the Hydria beads the base of every root neck, the Lyre and the Moly flower are held at the body, and the Aegis lies along a soft convex hull of the heads that stay (`src/view/band.ts`), round at the largest and pointed at the smallest, and eases to a new outline in about 0.25 s. Against the matching opponent the charms brace first (`r(n)` one rung lower). The ability is then tried once and fails: its glyph ends at the charm, the charm swells, and one glyph rebounds. The Lyre sends a note that wakes the heads, the Hydria douses the flame to steam, Moly stops the drop halfway and returns it, and the Aegis deflects the arrow.

Each opponent is a red token that carries its tool as a glyph: club, note, flame, drop, arrow, caduceus, or bow; a super-opponent's token is rose. Each attacks in its own way from its myth (`src/view/strikes.ts`): Heracles' club falls, Orpheus sends a note along a melody, Iolaus sears with a brand, Medea drips from above, Apollo shoots from his token, Hermes loops a harpe across the neck, and Philoctetes draws and looses a venom arrow at close range. The tool rides a circle outside the farthest head toward the next cut. Every impact lands on the beat that changes the hydra; the wind-up scales with the tempo and adds at most one shot or mark. The hydra moves aside to clear the counter and the token, and its heads track the tool.

## Frame Time

`npm run perf` loads a hydra of about 300 nodes with running automation, duels, and Markups, and removes the frame-rate limit. Script time per frame is 0.05 ms at p50 and 0.80 ms at p99 on AMD Radeon integrated graphics, and 0.05 ms and 0.25 ms on SwiftShader. The budget for 180 Hz is 5.5 ms. Headless Chromium does not present at 180 Hz, so the presented frame interval is not measured.
