# View

## Rendering

- PixiJS draws the hydra; the interface is DOM. The palette is Solarized: light by default, `T` switches to dark.
- Shape carries identity and colour carries role: cyan is the hydra and its Aspects, gold is currency, red is an opponent (rose past the ψ jump), blue is an action, and ink is all else. Every currency, tab, and Challenge has its own glyph; `src/config/glyphs.ts` holds the path data that the interface and the canvas both draw.
- The simulation runs at a fixed 60 Hz. Rendering runs at the display rate. Every animated value is a critically damped spring stepped by its exact solution, so motion does not overshoot and does not depend on the frame rate.
- The tree is rebuilt into typed arrays when the shown ordinal changes. Nodes are matched by path hash, so unchanged necks keep their motion. Siblings stay in Cantor normal form order; within a run of identical siblings a node is keyed by the order in which it joined the run, and each new copy takes a seeded position in the run, so new heads appear at varying spots. A Buchholz hydra keys each node by its label and sibling position instead, so its stalk and settled necks persist while its tail changes.
- The hydra is a node-link tree. The body is the root, knots are branch points, and heads are arrowheads with slit eyes. Necks are one mesh of tapered cubic ribbons.
- Nodes rest on concentric depth rings of an upward fan. Each subtree receives an angle that keeps every node clear of its neighbors. Six or more sibling heads alternate between two rows. A crowded fan first shrinks heads to 75 %, then widens all rings.
- Each neck is a joint: its angle relative to the parent neck and its length spring toward the rest layout, so a subtree rotates rigidly with its parent. New heads extend from their parent and cut heads retract into it. In main-game rebuilds a removed subtree flies into the tip of the nearest new or grown node, a new node starts where the removed heads gather, and their necks fade as they shrink (`Slots.fuse`). One slow wave travels across the fan. Necks undulate and a heartbeat travels from the body to the heads.
- Regular Challenges 1–9 visually alter the hydra (`src/view/challenge.ts`) according to each rule: rigid single-beat pulse rings (1), hollow outlined heads, knots, and body (2), a larger body with a plus heart and a wider fan (3), anchored root mooring and drooping sway (4), a two-pip heart and compact stature (5), pale thinned necks and falling droplets (6), a hexagonal body and taut fast-pulsing posture (7), darkened slate tone, dark core, and drifting minus signs scaling with decrementy (8), and a cool, drowsy, near-frozen hydra (9). Reaching a Challenge goal adds a blue body ring, shifts attached marks toward blue, and eases head strain.
- The camera holds still while the hydra fits. It reframes at once when the hydra overflows and zooms in only to the bounds of the last 1.2 s.
- At most `VIEW.headCap` ends are visible. Levels open breadth-first, then runs of identical siblings split, deepest first. An unsplit run shows its eldest copy; two or three copies add one or two lens strands that bow out beside its neck, and more copies show a `×n` badge. An end that stands for a hidden subtree (a stub) shows no badge; past three heads it keeps two strands. Strands open as copies join; when a copy leaves, a strand drops off and fades, and a badge swells once; a folded head also shows a second arrowhead behind it and grows with `log n` up to 1.6 times.
- The frame loop MUST NOT allocate. Ordinal and magnitude objects are created only by the 12 Hz interface update and by duels.

## Interface Layout

- Every page, Puzzles and the Playground included, is a side-panel tab. While the Playground is the current tab, or while a puzzle is played, its stage replaces the main hydra beside the panel. The header, controls, and panel stay as they are, and the main game keeps running.
- The side panel is 448–540 px wide. Challenges and Omega Challenges are a flat list. A row shows the glyph, completions, reward with its current value, goal, and entry above the rules; Challenges 6 to 8 are three columns with one rule per line. Text that all rewards share shows once above the list, other Challenges appear as their glyphs, and Challenge 8 refers to Challenge 6 instead of repeating its rules. Opponents are two-line rows, and perks are a two-column grid of switches.
- A puzzle shows a scoreboard of three labelled cells: the goal, the live `n`, and the cuts left. Pointing at a head tags the effect of cutting it: `×n` regrown copies, `+1` or `−1` on `n` for a head that falls, or `label −1` for Drain. Tool buttons carry their names and a one-line effect on hover.

- Header chips open their tabs. The Hardy expression shows the shown ordinal and scales down to fit; a long ordinal abbreviates its nested slots to "…", and on the `ψ` scale only two levels show and the text refreshes once per second. On the `ψ` scale a tag beside it shows the exact ψ steps per second: one per Tier 2 tick, or the Tier 1 drift before Tier 2, times the game speed; at the Singularity cap it reads "cap".
- Options switch numbers between standard, scientific, and engineering notation. Statistics lists the last 20 messages, and a return after time away lists what was gained.
- The header shows the active Challenge or Omega Challenge as a red chip with its glyph; the chip turns blue once the goal is met. Every action that resets the run (Factor Boost, Refund, entering or leaving a Challenge, Omega Challenges, Collapse) acts only on a second press, and its prompt names what it resets. The prompt's "Don't ask again" button and the Confirm resets switch in Options let these actions act at once; hard reset always asks.

## Pacing

- `src/view/pace.ts` chooses the shown ordinal from the live one every frame, so that the hydra changes at most about five times per second.
- Growth: the growth of the last second sets a tier `k` at which at most five heads appear per second. Terms below `base^k` are hidden; below one such head only the leading power shows. On the `ψ` scale, remainders below `3^k` are hidden. The tier rises at once and falls by half every 0.3 s, so hidden terms return when growth slows.
- Drops: a lower live ordinal shows after 0.25 s. Resets less than 1.5 s apart show as the peak of their cycle. Loose root heads that grow faster fold into one `×n` head.
- Player commands show at once and do not count as growth.

## Head Moods

- `src/view/mood.ts` gives each head a temperament from its path hash and place: heads near the body are bolder and calmer, deep heads livelier and more curious, flank heads watchful, `Ω` heads proud, rose heads serene.
- Stimuli score nine eye shapes: neutral, blink, happy, excited, angry, sad, scared, sleepy, and wince. A head changes expression through a blink, only when the new score leads by a margin and the old one has held for 0.4 s.
- Stimuli: the hovered button (growth, reset, fight, unavailable, other), button presses, toasts, the pointer resting on a head (petted) or sweeping across it (flinch), a click on a head (poke), newborn siblings, Challenges, and idleness (doze after 30 s, sleep later). Events spread outward from their source.
- Eyes lead and the head follows. The head turns at most 0.75 rad by the sine of the bearing to its target, so a target behind the head never flips its turn. Expressions set posture and two idle oscillations; every value is a critically damped spring.

## Hydra Past the Bachmann–Howard Ordinal

- Past the BHO each Ordinal Markup mark is read as an exact Buchholz term (`src/math/buchholz.ts`), and the hydra is that term. A node label is the level `ν` of its `D_ν`: A labelled node carries a mini-hydra of its label that sprouts from the head tip or beside the knot: one head for `Ω`, two for a rose `Ω₂` neck. Its heads share the host's expression, gaze and heartbeat, and the layout reserves room for it.
- Juxtaposition is a product and `ε_(Ω+x)` is `ψ₁(Ω₂x)`. An empty slot continues the previous mark: 1 for a factor, `ω` otherwise. Slots nest two levels deep.
- Every term is in Buchholz normal form, and the term never decreases as the ordinal grows. Where the displayed slot overflows to "Hacker Alert", the hydra computes the slot in log space; past the last mark it holds.

## Duel Animation

- A duel hides the main hydra and draws a stiff copy as fronds (`src/view/frond.ts`) from pooled sprites (`src/view/pen.ts`): straight necks, plain arrowheads, no moods. The body glides to its place and the necks rise in 0.6 s; the main hydra fades back when the duel ends.
- A run of identical necks queues behind the copy that is cut next. That copy has full size, each copy behind it is 0.76 times the size of the one before, and at most 18 show. A run too long to draw fades over its last five copies; a count never shows on the hydra. Colour fades toward the background with size. The line under the counter writes the hydra as an ordinal while its counts are exact.
- Root runs stand at places from the right horizon, 38° apart. A run takes place `max(min(3, heads), place of the next lower run + 1)`; each place past 3 is 0.66 times the size of the one before. Heads count for the smallest run and for every run that differs from it only in bare heads; any other run counts as 3. A hydra of tall necks therefore fills the fan, steps back when a cut regrows smaller necks, and steps forward again when those are gone. Under largest-first cutting the places shift so that the tallest run stands at place 3. The runs on a knot follow the first rule about their neck.
- Each beat is one motion between two exact states; `src/math/stride.ts` picks one cut or one whole run. Cut (0.6 s): the head falls and its neck draws back. Unfold (1.05 s): the cut neck travels to the next lower place and its copies leave it 20 ms apart. Torch (0.85 s): the same with a red dot at the stump and no copies. Move (1.3 s): a cut inside a crown; the head falls, its neck draws in, and the regrowth grows on the knot. Sweep (1.15 s): the run drains from the front and faint fronds show its regrowth once; several runs drain in turn, 0.38 s apart, within 2.6 s. Rush (2.6 s): a chain of step-downs; every frond loses heads in place and more fronds queue behind. Beats are 0.14 s apart.
- The beats share 28 s. A single cut plays while the time left covers sweeping the remaining runs three at a time; after that the runs drain in groups sized to end on time. Small kinds leave 11 s for the first tall neck, which plays its cut, its step-downs, and a rush where time allows. A click shortens the rest to 3.5 s, and a second click ends the beats.
- Past `2^53` the engine stands in a few copies. A regrown root run is drawn endless, and a crown opened there is drawn endless: its next beat is a rush from an endless crown to three heads, and nine endless runs stand behind it until the small kinds are swept.
- The opponent is a still token. Its attack is one red blade mark: it swings through the head it cuts, saws at a draining run, and glides to the next head. A duel shows no particles.
- A duel that wins its tier stops at the beat that first reaches the goal and holds that hydra for 2 s; Skip (`Esc`) or 30 s jumps there. Otherwise every run drains within 2 s while the counter climbs through at most four passed tier goals to the final count.
- The large counter is the live counter that sets the regrowth. `Σ` below it is the running total where the two differ (Lull, Blood-Price, largest-first). Rules show in the counters: under Lull the counter falls back 0.3 s after a neck is done, and under Blood-Price the hydra pales at zero.
- Worn Aspects show on the duel hydra: Hydria beads the base of each root neck, the Aegis is a band over the bare root heads until no root neck stands, and the Spire stands the hydra on a trunk while its root is one neck that regrows at most one copy.

## Frame Time

`npm run perf` loads a hydra of about 300 nodes with running automation, duels, and Markups, and removes the frame-rate limit. Script time per frame is 0.05 ms at p50 and 0.80 ms at p99 on AMD Radeon integrated graphics, and 0.05 ms and 0.25 ms on SwiftShader. The budget for 180 Hz is 5.5 ms. Headless Chromium does not present at 180 Hz, so the presented frame interval is not measured.
