# View

## Rendering

- PixiJS draws the hydra; the interface is DOM.
- The simulation runs at a fixed 60 Hz. Rendering runs at the display rate and animates with springs.
- The tree is rebuilt at most 30 times per second into typed arrays. Nodes are matched by path hash, so unchanged necks keep their motion.
- Necks are one mesh of tapered quadratic ribbons. Heads are pooled sprites.
- The frame loop MUST NOT allocate. Ordinal and magnitude objects are created only by the 12 Hz interface update and by duels.

## Duel Animation

A duel shows up to three real battle steps, then pops every head and prints the final count. The game continues during the animation.

## Theme

The palette is Solarized. The light theme is the default and `T` switches to the dark theme.

## Frame Time

`npm run perf` loads a hydra of about 300 nodes with running automation, duels, and Markups, and removes the frame-rate limit.

| Renderer | Script time per frame, p50 | p99 |
| --- | --- | --- |
| AMD Radeon integrated, OpenGL ES | 0.05 ms | 0.55 ms |
| SwiftShader, software | 0.15 ms | 3.30 ms |

The budget for 180 Hz is 5.5 ms. Headless Chromium does not present at 180 Hz, so the presented frame interval is not measured.
