# Scene Maker

`npm run scenes` starts the dev server and opens `/scenes/`, a browser tool for the story scenes. It needs the dev server, because it reads and writes the story files. The production build does not contain it, and the server accepts writes only from its own pages.

## Layout

- The list on the left shows each story entry and its named scenes (`### Name` lines, `docs/game/story.md`). A green tick marks a settled scene; a click on the circle toggles it and saves only that mark. A diamond marks programmatic scenes, a blue dot a scene whose saved text changed since it was last marked seen, a pencil its notes, a blue number its proposals. L folds the list into scene numbers.
- The preview in the middle is the game's own story player in a frame, sized like the tool window and scaled to fit. F shows it at full size.
- The bar below the preview steps through the entry. A step runs from one reader pause to the next; "Intro 8.3" is step 3 of scene 8, and the address bar keeps it.
- The panel on the right has three tabs. Text holds the scene's paragraphs as fields, its directives as chips, notes per scene and step, and the raw story-file text for structural edits. Parameters holds the tunables of the scene's programmatic code. Proposals lists alternative versions of the scene.

## Play

The preview plays a step as the game does: clicks, cuts, typing, and battles. A jump rebuilds the entry from its start out of sight, without typing, taking the reader's clicks and cuts as `readerHead` picks them and ending a battle at once when the target lies past it; then the target step plays live. P pauses all motion; while paused, a step shows its end state, and play continues from there. `[` and `]` change the speed, and Auto answers each pause after 2 s. Ctrl+Z, outside text fields, takes back the last edit made in the tool.

## Standard and Programmatic Code

Standard steps use only the directives over the game's hydra renderer. Programmatic steps run bespoke code: the solo battle (`SOLO_LOOK`), its counter picture (`TOWER_LOOK`), the fall, the endless nest (`NEST_LOOK`), and the zoom. These tables live in `src/config/story.ts`; the Parameters tab changes them live and Save writes them there. Versions lists earlier parameter sets; Use loads one as unsaved values.

## Editing

- Text fields change wording only; text with blank lines, directives, or headings stays unsaved in the field until moved into "Edit story-file text". Save refuses while such text waits and names its scenes. Unsaved text whose place in the story changed shows with Copy and Discard. A chip or an edit that breaks the manuscript is refused or shown as an error, and the preview keeps the last valid version.
- Renaming a scene, toggling its settled mark, and adopting a proposal save at once and clear Ctrl+Z for that file, as does a change made on disk. Adopting over unsaved edits in the scene asks first and replaces them.
- While a field of the panel has focus, the panel stays on its scene, even when the preview moves on.
- Ctrl+Z names each edit it takes back and stops once at an action it cannot take back: a saved mark, a rename, an adoption, or parameter changes.
- A change of a story file on disk updates open tool pages without a reload and replays the preview only when the playing entry changed; a game page from `npm run dev` needs a reload to show it.
- Save writes `src/config/story.md` and `src/config/story.local.md`. A change made on disk merges into the unsaved edits scene by scene; for a scene changed on both sides the version here stays, and Save names those scenes and asks before it overwrites the disk version. A save that meets a newer disk version merges it first and asks to save again.

## Local Data

The git-ignored directory `.scenes/` holds `history/` (the version each save replaced; Versions loads one back as unsaved edits, after saving any unsaved edits), `notes.json` (scene notes, and step notes keyed by the step's first words; notes whose step or scene changed show with Attach and Delete), `seen.json`, `proposals/<entry>/<scene>/<name>.md` (a scene's text; Adopt writes it into the story file; a renamed scene takes its proposals along), and `archive/` (adopted and dismissed proposals). Open tool pages follow each other's saves.
