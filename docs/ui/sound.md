# Sound

## Synthesis

- `src/audio/synth.ts` renders five voices into sample buffers when a gesture first unlocks audio: pop, bell, knock, tick, and breath. No audio files exist.
- A voice is a sum of decaying sine partials with an optional pitch glide and noise burst, filtered by a two-pole low-pass and a one-pole high-pass. Each buffer is normalized to a peak of 1.
- Notes play the buffer at a playback rate that sets the pitch. Pitches are steps of a G major pentatonic scale from 196 Hz, so overlapping notes stay consonant.
- All notes pass through one gain bus and a gentle compressor. At most 24 notes sound at once, and one cue repeats at most every 35 ms.

## Cues

- `src/config/sound.ts` holds the voices and every cue as a list of notes (voice, step, gain, delay).
- Voice follows the role: pop is a hydra head, bell is a gain or a result, knock is an opponent's blow or an impact, tick is an interface press, and breath is air or fire.
- Pitch follows size: a cut head sounds higher the deeper it sits, regrowth stages and falling heads rise step by step.
- Cues sound for player commands and what they cause: button presses, clicks on the hydra, Markup, puzzle cuts and their verdicts, duel blows, goals and abilities, and toys in the Playground. Every message rings a bell. Automatic purchases, resets, and growth are silent, and no cue plays while the page is hidden.
- The Sound setting in Options is Off, Low, Medium (default for a new save), or High.
