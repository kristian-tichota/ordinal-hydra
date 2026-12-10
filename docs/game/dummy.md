# Practice

The Practice tab (`dummy`) opens once a puzzle is solved or an Arena goal is reached. While it is the current tab, a training hydra replaces the main hydra on stage and the main game keeps running. The dummy is built and cut by hand; it pays nothing and changes no game state. The panel carries only size, Undo, Reset, regrowth laws, and the counter.

## Look and Motion

- The dummy is a stitched cloth hydra on a post, in pastel tints of the hydra colour (lightened and greyed, in both themes): rods with a running stitch, button knots, the hydra's arrowhead heads and slit eyes with a stitched edge, and a body with a stitched ring and cross. Labels sprout as mini-hydras, as on the main hydra. Its stiff rods turn slightly at their knots in a slow wave across the fan, the main hydra's wave at a smaller amplitude and slower, while the post stays planted; it never changes mood, and its eyes stay open. Hover marks, rings, tags, and ghosts follow the sway, which fades while an action arc is open.
- Every change glides from the drawn pose to the new layout. A cut head drops and fades; each regrown copy leaves its original in turn, in a pastel tint of the action colour, and settles into its place. The camera holds while the dummy fits.
- Hovering a head, knot, or body opens an arc of round symbols for its applicable Add, Label, and Prune around it and previews the aimed action on stage. The arc turns with the hydra: it faces away from the parent (down for the body) unless another side covers less of the dummy, its badges and label sprouts, the Add and Label previews, the post, and the ordinal label. Clicking a knot opens its arc. Inside the arc, away from the node and from the core of any other node, the pointer previews nothing and a click does nothing. Hovering a head previews Cut by default: the cut head fades, the part that regrows turns pastel blue (faded when it regrows zero times), a ring marks where the copies attach, a tag at the start of the arc shows `×r` or `+1`, and after a short rest the new copies fade in as eyeless pastel ghosts where they will land. Add shows a ghost head, Prune fades the branch, and Label shows the next mini-hydra. Refused actions are faded in the arc and show a pale ring.

## Folding

The picture stays within the drawn limits of `DUMMY_FOLD`; the hydra itself is never changed. The dummy keeps the main hydra's rings around the body, but sibling branches pack by their outline on each level, so children stay near their parent.

- A run of identical siblings stands as one front copy with up to three paler shadows fanned behind it, and a `×n` badge from four copies on. Runs of at most `splitMax` copies are drawn in full while they fit, and runs drawn in full keep the first claim on room. Regrown copies peel off the front into the stack one by one.
- Past the limits, branches far from the focus fold into stubs: a rod between two bowed threads, ending in a button. The focus is where the last change landed; clicking a stub makes it the focus and opens it. A knot with folded branches and a trunk node act as stubs.
- Branches nearest the focus open first, and at most `reach` levels open above the trunk. When the focus path is stopped, or when folding for the limits and the result is no larger, focus path nodes more than `window` levels below the focus form a trunk: only the path continues, their other branches fold into the trunk node, the trunk shrinks toward the body, and the levels above its tip fan out from the tip as a narrower crown of their own, with room kept for them beside the root's other branches. Links deep in a single-child chain shorten, and high levels draw smaller and closer, so deeply nested necks recede.
- A long ordinal with more than three nested exponents shows abbreviated; the label shifts to stay on the stage, and a previewed ordinal that does not fit beside the current one moves under it, and one that reads the same stays hidden.
- Sizes ease with positions, and nodes leaving a stack or stub grow out of it.

## Ordinal

The ordinal the dummy stands for sits under its post in the Playground's label style: Cantor normal form for a plain dummy (the Kirby–Paris ordinal), the Buchholz term as written for a labelled one, both in the main game's notation. A collapse outside normal form stays written out, so `ψ(ψ(Ω₂))` does not shrink to its value `ψ(Ω)`; a different hydra always shows a different term. It changes when a change starts to unroll. While an action is hovered, its result follows after an arrow (`term → next`), fading with the ghost. A long term shrinks to fit and then abbreviates its nested slots to "…".

## Actions

| Action | Targets | Effect | Opens with |
| --- | --- | --- | --- |
| Cut | Heads, by direct click only | Cuts a head under the regrowth law; a root head raises `n` by 1 | Always |
| Add | Body (also direct click), knots, heads | Adds a head to the node | Always |
| Label | Knots and heads two or more edges above the body | Steps a label up by one, then back to plain; a step past the ordinal limit returns to plain | A labelled hydra encountered |
| Prune | Knots and heads | Removes the node with everything above it | Always |

Cuts follow the puzzle engine (`src/math/cut.ts`): a plain head regrows `r` copies of its trimmed parent, a labelled head grafts `r` nested copies under the Buchholz rule. A cut that would leave more than `DUMMY_DRAWN` nodes MUST be refused. Repeated Add or Label clicks keep the arc in place while the pointer stays on its symbols, with a faint line to the node once the node moves away; once the pointer leaves, the arc turns anew around its node while the pointer is near it, and closes otherwise. Undo (`Z`) steps back to the earlier picture exactly; Reset returns to the last build and its counter.

## Regrowth

`r` is 0, 1, 2, the counter law `r = n` (its Arena gate, or any solved puzzle), and `r =` root necks + root heads (its Arena gate). The counter `n` shows under the counter law, where `n` ranges from 0 to 12.

## Size Limit

The build limit is the largest that any reached Playground milestone grants (`src/config/dummy.ts`); regrowth may exceed it, but Add MUST NOT. Add and Label MUST also refuse a build whose ordinal would pass the largest the save has met: the first ordinal of each reached milestone (`DUMMY_CEILINGS`), each solved puzzle's hydra, and the first dummy. Cuts only lower the ordinal.

A solved puzzle with labelled heads also opens its labels. The build is kept in the browser and dropped when it no longer fits the save.
