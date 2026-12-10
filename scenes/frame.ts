import type { Ticker } from "pixi.js";
import { sound } from "../src/audio/sound";
import { NEST_LOOK, SOLO_LOOK, STORY_LOOK, type StoryEntry, TOWER_LOOK } from "../src/config/story";
import { createApp } from "../src/app/loop";
import { storySteps } from "../src/game/story";
import { duelOverlay } from "../src/ui/duel";
import { StoryPlayer } from "../src/ui/story";
import "../src/ui/style.css";
import { StoryStage } from "../src/view/story";
import { createTextures } from "../src/view/textures";
import { analyze } from "./analyze";
import { type FrameApi, type Status, TOOL_KEYS, type Tunables } from "./bridge";

const DT = 1 / 30;
const BUDGET_MS = 40;
const READ_S = 0.5;
const SETTLE_S = 1.5;
const AUTO_S = 2;
const SOUND_LEVEL = 2;
const LOOKS: Record<string, object> = { STORY_LOOK, NEST_LOOK, SOLO_LOOK, TOWER_LOOK };

const yieldNow = (): Promise<void> => new Promise((r) => {
  const c = new MessageChannel();
  c.port1.onmessage = (): void => r();
  c.port2.postMessage(0);
});

async function boot(): Promise<void> {
  let onStatus: (s: Status) => void = () => undefined;
  let onKey: (code: string, shift: boolean) => void = () => undefined;
  let capture = false;
  window.addEventListener(
    "keydown",
    (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const save = mod && (e.code === "KeyS" || e.code === "KeyZ");
      const tool = save ? (e.code === "KeyS" ? "Save" : "Undo") : e.key === "?" ? "Help" : capture && e.key === "Escape" ? "Close" : e.code;
      if (!save && (mod || e.altKey || !(TOOL_KEYS.includes(tool) || tool !== e.code))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onKey(tool, e.shiftKey);
    },
    { capture: true },
  );
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, sound.unlock, { capture: true, passive: true });
  const pointer = { x: Number.NaN, y: Number.NaN };
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });

  const app = await createApp();
  if (!app) return;
  const tex = createTextures();
  const battle = duelOverlay();
  const stage = new StoryStage(tex, battle);
  app.stage.addChild(stage.layer);
  let soundOn = false;
  let ended = false;
  const audio = {
    on: () => soundOn,
    toggle: () => api.setSound(!soundOn),
  };
  const player = new StoryPlayer(stage, battle.root, () => (ended = true), audio);
  document.body.append(player.root);
  const fit = (): void => stage.setViewport(0, 0, window.innerWidth, window.innerHeight);
  window.addEventListener("resize", fit);
  fit();

  let entry: StoryEntry | null = null;
  let steps: number[] = [];
  let playing = true;
  let seeking = false;
  let landing = false;
  let landTo = 0;
  let speed = 1;
  let auto = false;
  let autoT = 0;
  let token = 0;
  let rate = 1;
  let last = "";

  const step = (): number => {
    const at = player.beat - 1;
    let k = 0;
    while (k + 1 < steps.length && steps[k + 1]! <= at) k++;
    return k;
  };
  const status = (): Status => ({ entry: entry?.id ?? "", step: landing ? landTo : step(), playing, seeking, ended, waits: seeking ? null : player.pause, sound: soundOn });
  const animate = (): void => {
    const want = playing && !seeking ? speed : 0;
    if (want === 1 && rate === 1) return;
    rate = want;
    for (const a of document.getAnimations()) {
      if (want === 0) {
        if (a.playState === "running") a.pause();
      } else {
        if (a.playbackRate !== want) a.playbackRate = want;
        if (a.playState === "paused") a.play();
      }
    }
  };
  const settleLanding = (): void => {
    if (!landing || !playing) return;
    landing = false;
    player.answer();
  };

  const api: FrameApi = {
    analyze: (files) => analyze(files).analysis,
    seek: async (files, id, to) => {
      const mine = ++token;
      const found = analyze(files).entries.get(id);
      if (!found) return;
      entry = found;
      steps = storySteps(found);
      const target = Math.max(0, Math.min(to, steps.length - 1));
      seeking = true;
      landing = false;
      ended = false;
      sound.setLevel(0);
      player.halt();
      player.root.style.visibility = app.canvas.style.visibility = "hidden";
      const stop = playing ? target - 1 : target;
      player.instant = stop >= 0;
      player.play(found);
      let answered = 0;
      let waited = 0;
      let t0 = performance.now();
      const pace = async (): Promise<boolean> => {
        if (performance.now() - t0 > BUDGET_MS) {
          await yieldNow();
          t0 = performance.now();
        }
        return mine === token;
      };
      while (stop >= 0 && player.active) {
        if (player.pause !== null && waited >= READ_S) {
          if (answered === stop || !player.answer()) break;
          answered++;
          waited = 0;
        } else {
          const end = stage.striking ? found.beats.findIndex((b, i) => i >= player.beat - 1 && b.kind === "wait" && b.until === "battle" && b.mark === null) : -1;
          if (end >= 0 && end < (steps[target] ?? 0)) stage.skip();
          player.update(stage.striking ? DT * 4 : DT, Number.NaN, Number.NaN);
          waited = player.pause !== null ? waited + DT : 0;
        }
        if (!(await pace())) return;
      }
      for (let t = 0; stop >= 0 && t < SETTLE_S; t += DT) {
        player.update(DT, Number.NaN, Number.NaN);
        if (!(await pace())) return;
      }
      player.instant = false;
      player.root.style.visibility = app.canvas.style.visibility = "";
      for (const a of document.getAnimations()) {
        try {
          a.finish();
        } catch {
          a.cancel();
        }
      }
      seeking = false;
      sound.setLevel(soundOn ? SOUND_LEVEL : 0);
      landing = playing && target > 0 && player.pause !== null;
      landTo = target;
      settleLanding();
    },
    setPlaying: (on) => {
      playing = on;
      settleLanding();
    },
    skip: () => player.finish(),
    next: () => {
      if (!seeking && player.pause === "click") player.answer();
    },
    setSpeed: (r) => void (speed = r),
    setAuto: (on) => void (auto = on),
    setEscape: (on) => void (capture = on),
    setTheme: (dark) => {
      document.documentElement.dataset["theme"] = dark ? "dark" : "light";
      stage.setTheme(dark);
    },
    setSound: (on) => {
      soundOn = on;
      if (on) sound.unlock();
      if (!seeking) sound.setLevel(on ? SOUND_LEVEL : 0);
    },
    tunables: () => {
      const out: Tunables = {};
      for (const [name, look] of Object.entries(LOOKS)) out[name] = { ...(look as Record<string, number>) };
      return out;
    },
    tune: (object, key, value) => {
      const look = LOOKS[object] as Record<string, number> | undefined;
      if (look && key in look) look[key] = value;
    },
    status,
    listen: (fn, key) => {
      onStatus = fn;
      onKey = key;
      last = "";
    },
  };
  Object.assign(window, { scenes: api });

  app.ticker.remove(app.render, app);
  app.ticker.add((ticker: Ticker) => {
    if (!seeking) {
      const dt = Math.min(0.1, ticker.deltaMS / 1000) * (playing ? speed : 0);
      player.update(dt, pointer.x, pointer.y);
      if (player.pause === null) landing = false;
      autoT = auto && player.pause !== null ? autoT + dt : 0;
      if (autoT > AUTO_S) player.answer();
    }
    animate();
    const s = status();
    const key = JSON.stringify(s);
    if (key !== last) {
      last = key;
      onStatus(s);
    }
    if (!seeking) app.render();
  });
  sound.setLevel(0);
  parent.postMessage({ scenes: "ready" }, location.origin);
}

void boot();
