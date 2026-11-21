# View

## Rendering

- PixiJS draws the hydra; the interface is DOM.
- The simulation runs at a fixed 60 Hz. Rendering runs at the display rate and animates with springs.
- The tree is rebuilt at most 30 times per second into typed arrays. Nodes are matched by path hash, so unchanged necks keep their motion.
- The hydra is a node-link tree. The body is the root, knots are branch points, and heads are arrowheads with slit eyes. Necks are one mesh of tapered cubic ribbons.
- Nodes rest on concentric depth rings of an upward fan. Each subtree receives an angle that keeps every node clear of its neighbors; a crowded fan widens all rings.
- Each node is a damped spring toward its rest point and inherits the displacement of its parent. Necks undulate, a heartbeat travels from the body to the heads, heads blink and turn toward the pointer, and overlapping heads push apart.
- At most `VIEW.headCap` ends are visible. Levels open breadth-first, then runs of identical siblings split, deepest first. An unsplit run shows one copy with a `×n` badge; a folded head also shows a second arrowhead behind it.
- The frame loop MUST NOT allocate. Ordinal and magnitude objects are created only by the 12 Hz interface update and by duels.

## Duel Animation

A duel shows up to three real battle steps, then pops every head and prints the final count. The game continues during the animation.

Each opponent is a token in its own color that carries its tool as a glyph: club, note, flame, drop, or arrow. For every blow the tool leaves the token and strikes the head that the style cuts. The hydra moves aside to clear the counter and the token, and its heads track the tool.

## Theme

The palette is Solarized. The light theme is the default and `T` switches to the dark theme.

## Frame Time

`npm run perf` loads a hydra of about 300 nodes with running automation, duels, and Markups, and removes the frame-rate limit.

| Renderer | Script time per frame, p50 | p99 |
| --- | --- | --- |
| AMD Radeon integrated, OpenGL ES | 0.05 ms | 0.80 ms |
| SwiftShader, software | 0.10 ms | 2.30 ms |

The budget for 180 Hz is 5.5 ms. Headless Chromium does not present at 180 Hz, so the presented frame interval is not measured.
