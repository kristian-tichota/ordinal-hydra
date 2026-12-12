# Story

The story lives in one manuscript, `src/config/story.md`. Each entry unlocks once, at a gate, and plays as a full-screen interlude that hides the whole interface. The Journal button in the tab strip opens a centered reader dialog where each unlocked entry can be opened individually for reading or replayed.

## Entries

An entry starts with `## Title`. Header lines follow directly, then a blank line, then the body.

| Header | Meaning |
| --- | --- |
| `when: <gate>` | Required. The gate that unlocks the entry. |
| `id: <word>` | Saved identifier. The default is the title in lower case with dashes. A changed id unlocks the entry again as unread. |
| `quiet: yes` | The entry goes to the Journal with a notice and does not play. |
| `draft: yes` | The entry is hidden from players. With debug tools on, the Journal lists it and plays it. |

A line `### Name` after a blank line inside an entry starts a named scene for the scene maker (`docs/ui/scenes.md`); a line `settled: yes` directly below it marks the scene settled. A scene MUST start where the previous one waits for the reader. Scenes do not change play.

The git-ignored file `src/config/story.local.md`, when present, holds local entries in the same format; they follow the manuscript entries.

Gates: `start` (the opening), `markup`, `boost`, `challenge`, `manifold`, `aleph`, `collapse`, `singularity`, `omega`, `verse` (the first of each layer), `puzzle`, `duel` (the first solved puzzle or reached Arena goal), any Playground milestone id (`graham`, `kirby-paris`, `tree`, `bho`, …), and `achievement <id>` (row × 10 + column − 10). A milestone gate opens when the main ordinal first reaches the milestone, with or without the Playground: `kirby-paris` at the main hydra's first index, ψ(Ω), and `bho` at its first 2-head index, the BHO.

## Body

- Text lines form a paragraph. One paragraph shows at a time; the next one replaces it. Text MAY contain `<sup>`, `<sub>`, `<i>`, inline TeX `$…$`, and display TeX `$$…$$`.
- A paragraph appears character by character, with short stops after sentences and clauses; a formula sweeps in from the left. Input does not skip the reveal and only registers once the paragraph is complete.
- A blank line ends a block. After a block that showed text, the scene waits until the reader clicks or presses Space or Enter, unless a `[wait]` or `[wait cut]` already ended the block. A faint line under the text names the awaited action.
- The end of the entry waits the same way, then the interface returns.

| Directive | Effect |
| --- | --- |
| `[hydra 0(00)0]` | Shows a hydra in puzzle notation; `[hydra]` shows a bare body. |
| `[law n]`, `[law root]`, `[law 2]` | Regrowth: the counter (default), the root heads, or a constant. |
| `[counter 3]`, `[counter off]` | Sets and shows the counter n, or hides it. |
| `[ordinal]`, `[ordinal off]` | Shows the hydra's ordinal under it, or hides it. |
| `[count]`, `[count off]` | Adds the counter at which the hydra dies, from the duel engine, or removes it. |
| `[tutorial]`, `[tutorial off]` | Marks a tutorial segment. The Journal shows a card in its place with a faint picture of the hydra where it begins; the card plays the segment alone, from the scene as it stands there. |
| `[highlight 2 copy]`, `[highlight off]` | Highlights a head's regrowth rule (1-based leaf, optional `head`/`hat`/`knot`/`copy`/`all`) or clears it. On a head with an index (its hat), `hat` rings the index alone, `knot` walks a dot down past knots with an index to the first knot with a smaller one, `copy` lights everything above that knot, and `all` adds the gold ring where the copies grow. Once `[highlight]` has appeared, `[wait cut]` and `[wait cut mark]` preview the heads they may take on hover. |
| `[cut 12]`, `[cut 12 grown]` | Cuts 12 heads in the standard order, each faster than the last; with `grown`, nearby heads do not flinch, and new heads grow in and cut heads shrink away somewhat faster as the cuts speed up. Regrowth on the stage stops at 64 copies; a lone one-head mark cut past that nests without end instead, copy after copy, each smaller, vanishing at a point; the next paragraph waits until every visible copy has grown. The next `[hydra]` folds the nest back into the body before the new hydra grows. |
| `[wait]`, `[wait cut]`, `[wait cut mark]` | Waits for a click, or for the reader to cut a head or a marked head. A cut head with an index keeps its place: its index shrinks away as the first copy grows on it, and each further copy grows on the newest copy of the head, the next spot ringed in gold with the copies still to come. `[wait cut mark 1]` shows 1 copy and holds the rest. |
| `[wait grow]` | Waits for a click, which grows 1 more held copy of an index cut at once; without held copies it does not wait. |
| `[grow]`, `[grow 1]` | Grows the held copies of an index cut, or 1 more of them, without a click. |
| `[fall]` | The unmarked branches fall at once. The counter becomes the one they die at, drawn as powers of ten above the hydra; marked branches stay. |
| `[wait battle tower]`, `[wait battle]` | Lets the battle run until its counter or beat index first reaches a mark, then stands it still until the next click; `[wait battle]` waits until it shows its final counter. Marks: `beat 4`, `counter 128`, `tower`, `chain`, `arrows 10`, `layers 2`. |
| `[hold 2]` | Waits 2 seconds after the paragraph has appeared. |
| `[zoom 0.01 20]`, `[zoom tip 5]` | Zooms to 1 % over 20 seconds about the hydra's centre, or over 5 seconds onto its deepest heads; `[zoom 1]` returns. |
| `[battle]`, `[battle 60]` | The plain hydra changes into its Arena pose and fights itself by the Arena's frond rules without an opponent, its beats ending within 60 battle seconds (default 68). Story battles and growth run at half the game's speed. Beats play at the base rate, except two stretches: from the first beat past exact counters until one root run is left, the smaller runs fall whole, faster and faster; once a second copy of that run has opened, the rest fall one by one, faster and faster. The counter is drawn as a power of two, a tower of tens, a chain of towers, Knuth arrows, and Graham-like layers, one layer for each fallen copy of the root run; a run too long to show recedes out of sight. The scene continues during the battle; while it waits for a click, the battle stops after its running beat or holds its final counter. The hydra returns dead; its final counter stays drawn above it while the counter is shown. |

## Play Rules

- The opening (`when: start`) plays on a save that has not begun. A save that has already begun only lists it.
- An entry whose gate is met during play becomes due and plays after a short delay, never during a duel or puzzle. When several gates open in one step, only the latest entry plays. The others appear in the Journal.
- Gates already met when a save loads unlock silently. A gate met during the offline progress at load counts as met during play. Escape or Skip ends an entry; an ended entry counts as read. A switch beside Skip turns sound off, or on at the last level used (Medium at first).
- The Journal button shows a dot while an entry that unlocked without playing is unread. Opening the Journal clears the dot until another entry unlocks or the game reloads.
