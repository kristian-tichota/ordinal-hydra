# Debug Tools

## Access

`hydra.debug()` in the browser console switches the Debug sub-tab of Options on or off; `hydra.debug(true)` and `hydra.debug(false)` set it. The interface has no other switch. The setting is stored apart from the save, so it survives loads and hard resets. `hydra.oracle()` enters the post-endgame Oracle stage at Ω₃, or resets it while inside.

## Checkpoints

`src/config/checkpoints.json` holds the saves that the pacing bot writes at each first milestone. The game loads the list lazily as its own chunk when the Debug sub-tab first opens. The list groups saves by layer and orders them by played time within each run. Rebuild it from bot runs:

```
npm run sim -- 1700 --save <fresh-dir>
npm run sim -- 40 --from verse --save <verse-dir>
npm run checkpoints -- <fresh-dir> <verse-dir>
```

A fresh run stops at the Incrementyverse portal, so the Incrementyverse saves come from the prepared portal stage, and their times count from that stage.

## Behaviour

- Every replacement of the state (checkpoint, snapshot, JSON) stores the previous state for Undo.
- Time skips run the offline routine. The game speed multiplies the real time of each simulation step and is not saved.
- Grants act on the live state without resets. Rules of the game still apply on the next step; for example, Omega Challenge 1 keeps Challenges 1–7 complete.
- Post-Endgame (`Enter Ω₃` / `Reset Ω₃`) enters or resets the Oracle meta-stage at Ω₃ while storing the prior state for Undo. Oracle grants expose Cycles, Witnesses, ring count, and States while active.
