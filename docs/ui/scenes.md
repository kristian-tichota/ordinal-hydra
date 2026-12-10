# Scene Maker

`npm run scenes` starts the dev server and opens `/scenes/`, a browser tool for the story scenes. It needs the dev server, because it reads and writes the story files. The production build does not contain it.

## Layout

- The list on the left shows each story entry and its named scenes (`### Name` lines in the manuscript, `docs/game/story.md`). A circle marks a scene open, a green tick settled; a click on the circle toggles it and saves only that mark. A diamond marks programmatic scenes, a blue dot a scene changed since it was last marked seen.
- The preview in the middle is the game's own story player in a frame, sized like the tool window and scaled to fit. F shows it at full size.
- The bar below the preview steps through the entry. A step runs from one reader pause to the next; "Intro 8.3" is step 3 of scene 8, and the address bar keeps it.
- The panel on the right has three tabs. Text holds the scene's paragraphs as fields, its directives as chips, a note per scene and per step, and the raw story-file text. Parameters holds the tunables of the scene's programmatic code. Proposals lists alternative versions of the scene.

## Play

The preview plays a step exactly as the game does: clicks, cuts, typing, and battles. A seek replays the entry from its start at high speed with the reader's clicks and cuts taken as `readerHead` picks them, then plays the target step live. P pauses all motion, `[` and `]` change the speed, and Auto answers each pause after 2 s.

## Standard and Programmatic Code

Standard steps use only the directives over the game's hydra renderer. Programmatic steps run bespoke code: the solo battle (`SOLO_LOOK`), its counter picture (`TOWER_LOOK`), the fall, the endless nest (`NEST_LOOK`), and the zoom. These tables live in `src/config/story.ts`; the Parameters tab changes them live and Save writes them there.

## Files

- Save writes `src/config/story.md` and `src/config/story.local.md`. It refuses to overwrite a file that changed on disk without a confirmation.
- The git-ignored directory `.scenes/` holds the local data: `history/` (the version each save replaced; Versions loads one back), `notes.json`, `seen.json`, and `proposals/<entry>/<scene>/<name>.md`. A proposal holds the scene's text; Adopt writes it into the story file and archives it.
- Edits made outside the tool reload the preview at the same step.
