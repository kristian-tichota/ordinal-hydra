# Hydra Garden

Hydra Garden is an incremental game about ordinals. The ordinal grows as a Kirby–Paris hydra, a Markup trades it for Ordinal Points, and an Arena measures how many blows the hydra withstands against five opponents.

## Commands

| Command | Effect |
| --- | --- |
| `npm install` | Installs the dependencies. |
| `npm run dev` | Starts the development server. |
| `npm run build` | Type-checks and builds the game into `dist`. |
| `npm test` | Runs the unit tests. |
| `npm run sim` | Runs the headless pacing bot and prints its timeline. |
| `npm run perf` | Measures frame times of the built game in headless Chromium. |

## Controls

Every action has an on-screen button. A click on the hydra performs a Successor.

| Key | Action |
| --- | --- |
| `Space` | Successor |
| `F` | Maximize |
| `Enter` | Markup |
| `M` | Max All |
| `S` | Factor Shift |
| `B` | Factor Boost |
| `R` | Refund Booster upgrades |
| `D` | Repeat the last duel |
| `T` | Switch between the light and dark theme |
| `1`–`5` | Select a tab |
| `F3` | Toggle the frame-time graph |

## Credits

The main loop follows [Ordinal Markup](https://github.com/PatcailMemer/Ordinal-Markup) by PatcailMemer, published under the MIT License. The hydra silhouette follows the episode "Kill the Mathematical Hydra" of PBS Infinite Series. The palette is Solarized by Ethan Schoonover.
