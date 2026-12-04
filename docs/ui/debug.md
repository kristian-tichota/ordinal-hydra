# Debug Tools

## Access

Five clicks on the Keys heading in Settings within three seconds switch the Debug sub-tab of Options on or off; `?debug` in the URL also switches it on. Adding `?oracle` starts directly in the post-endgame Oracle stage at Ω₃, and `?compare` opens the side-by-side hydra transition comparison stage. The debug switch is stored apart from the save, so it survives loads and hard resets.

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
- Post-Endgame (`Enter Ω₃` / `Reset Ω₃`) enters or resets the Oracle meta-stage at Ω₃ while storing the prior state for Undo. Oracle grants expose Cycles, Witnesses, and ring count while active.
