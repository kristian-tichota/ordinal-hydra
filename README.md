# Ordinal Hydra

![The hydra of ω^(ω^(ω^(ω^ω+1)+ω²)·2+ω^(ω²+ω))+ω^(ω^(ω+1))+ω^ω·2+3](docs/ui/hydra.svg)

Ordinal Hydra is an incremental game about ordinals. The ordinal grows as a Kirby–Paris hydra, and the main game follows Ordinal Markup from the first Markup through Collapse, the Singularity, and Omega Challenges to the Incrementyverse. Side tabs add an Arena with duels against opponents from Greek myth, hand-cut hydra puzzles, an upgrade tree, a Playground, and a training Dummy.

Play it at <https://kristian-tichota.github.io/ordinal-hydra/>. Progress saves in the browser.

## Commands

| Command | Effect |
| --- | --- |
| `./run.sh` | Builds the game and opens it in the browser. |
| `npm install` | Installs the dependencies. |
| `npm run dev` | Starts the development server. |
| `npm run build` | Type-checks and builds the game into `dist`. |
| `npm run check` | Type-checks and runs the unit tests. |
| `npm run gate` | Replays the pinned bot runs and compares their results. |
| `npm run sim` | Runs the headless pacing bot and prints its timeline. |
| `npm run perf` | Measures frame times of the built game in headless Chromium. |

Every push to `main` runs the tests and publishes the build to GitHub Pages.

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
| `C` | Collapse |
| `R` | Refund Booster upgrades |
| `I` | Incrementy |
| `D` | Repeat the last duel |
| `Esc` | Skip a duel or leave a puzzle |
| `Z` | Undo a cut |
| `T` | Switch between the light and dark theme |
| `1`–`9` | Open the visible tab at that position |
| `F3` | Toggle the frame-time graph |

Holding a tab pins it.

## Credits

The main loop follows [Ordinal Markup](https://github.com/PatcailMemer/Ordinal-Markup) by PatcailMemer, published under the MIT License. The palette is Solarized by Ethan Schoonover.

## License

Ordinal Hydra is licensed under the GNU Affero General Public License, version 3 or any later version. `NOTICE.md` lists the MIT-licensed works it includes.

## AI Disclaimer

Large language models were used heavily in the making of this game. I have finger tendinosis and operate my PC through voice dictation and gesture recognition, so working this way is what makes a project of this size possible for me.
