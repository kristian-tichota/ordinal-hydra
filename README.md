# Ordinal Hydra

![The hydra of ω^(ω^(ω^(ω^ω+1)+ω²)·2+ω^(ω²+ω))+ω^(ω^(ω+1))+ω^ω·2+3](docs/ui/hydra.svg)

Ordinal Hydra is an incremental game about ordinals, drawn as a Kirby–Paris hydra. Its main game follows Ordinal Markup.

Play it at <https://kristian-tichota.github.io/ordinal-hydra/>. Progress saves in the browser.

## Development

| Command | Effect |
| --- | --- |
| `npm install` | Installs the dependencies. |
| `npm run dev` | Starts the development server. |
| `./run.sh` | Builds the game and opens it in the browser. |
| `npm run build` | Type-checks and builds the game into `dist`. |
| `npm run check` | Type-checks and runs the unit tests. |
| `npm run gate` | Replays the pinned bot runs and compares their results. |
| `npm run sim` | Runs the headless pacing bot and prints its timeline. |
| `npm run perf` | Measures frame times of the built game in headless Chromium. |
| `npm run scenes` | Opens the scene maker for story scenes. |

`main` is the released game; every push to it runs the tests and publishes the build to GitHub Pages. `dev` holds the stage after the Incrementyverse, which is in development. `hydra.debug()` in the browser console opens the debug tools.

## Credits

The main loop follows [Ordinal Markup](https://github.com/PatcailMemer/Ordinal-Markup) by PatcailMemer, published under the MIT License. The palette is Solarized by Ethan Schoonover.

## License

Ordinal Hydra is licensed under the GNU Affero General Public License, version 3 or any later version. `NOTICE.md` lists the MIT-licensed works it includes.

## AI Disclaimer

Large language models were used heavily in the making of this game. I have finger tendinosis and operate my PC through voice dictation and gesture recognition, so working this way is what makes a project of this size possible for me.
