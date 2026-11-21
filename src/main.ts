import { Application } from "pixi.js";
import { PERKS, VIEW } from "./config";
import * as act from "./game/actions";
import * as arena from "./game/arena";
import { base, canMarkup, psiMode, spentBoosters } from "./game/rules";
import { State, exportSave, fresh, importSave, load, save } from "./game/state";
import { offline, tick } from "./game/tick";
import type { Style } from "./math/battle";
import { psiTree } from "./math/psi";
import { Game, TAB, buildUi, duration } from "./ui/ui";
import "./ui/style.css";
import { DuelShow } from "./view/duel";
import { Fx } from "./view/fx";
import { HydraView } from "./view/hydra";
import { PerfGraph } from "./view/perf";
import { createTextures } from "./view/textures";
import { TreeBuf, buildNumber, buildPsi } from "./view/tree";

const SIM_MS = 1000 / VIEW.simHz;
const HUD_MS = 1000 / VIEW.hudHz;
const REBUILD_MS = 1000 / VIEW.rebuildHz;
const SAVE_MS = 10000;

async function boot(): Promise<void> {
  let s: State = load();
  const away = offline(s, Date.now());
  const app = new Application();
  await app.init({
    resizeTo: window,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    backgroundAlpha: 0,
    powerPreference: "high-performance",
    preference: "webgl",
  });
  document.getElementById("stage")!.appendChild(app.canvas);

  const tex = createTextures();
  const view = new HydraView(tex);
  const fx = new Fx(tex);
  const perf = new PerfGraph();
  const buf = new TreeBuf();
  app.stage.addChild(view.world, fx.layer);
  document.body.append(perf.canvas);

  let dirty = true;
  let ended = s.ended;
  let lastStyle: Style = "hercules";
  let duel: DuelShow | null = null;

  const applyTheme = (): void => {
    document.documentElement.dataset.theme = s.settings.dark ? "dark" : "light";
    view.setTheme(s.settings.dark);
    duel?.setTheme(s.settings.dark);
  };

  const popHydra = (): void => {
    const target = ui.opTarget();
    view.collectHeads();
    const sparks = view.popCount > 40 ? 1 : 2;
    for (let i = 0; i < view.popCount; i++) fx.pop(view.popX[i], view.popY[i], 22, view.popTint[i], target.x, target.y, sparks);
  };

  const game: Game = {
    get s() {
      return s;
    },
    set s(next: State) {
      s = next;
    },
    successor: () => {
      if (act.successor(s, true)) view.kick(0.5);
    },
    maximize: () => {
      if (act.maximize(s)) view.kick(1.2);
    },
    markup: () => {
      if (!canMarkup(s)) return;
      const first = !s.markupUnlocked;
      if (!duel?.active) popHydra();
      act.markup(s);
      dirty = true;
      if (first) ui.showTab(TAB.markup);
    },
    maxAll: () => act.maxAll(s),
    buySucc: () => void act.buySucc(s),
    buyLim: () => void act.buyLim(s),
    buyFactor: (i) => void act.buyFactor(s, i),
    shift: () => {
      const boosted = s.boostUnlocked;
      if (!act.factorShift(s)) return;
      dirty = true;
      ui.toast(!boosted && s.boostUnlocked ? "Factor Boost 1" : `Factor Shift ${s.shifts}`);
      if (!boosted && s.boostUnlocked) ui.showTab(TAB.boosters);
    },
    boost: () => {
      if (!act.factorBoost(s)) return;
      dirty = true;
      ui.toast(`Factor Boost ${s.boosts}`);
    },
    refund: () => {
      if (spentBoosters(s) > 0) act.refund(s);
    },
    upgrade: (u) => void act.buyUpgrade(s, u),
    buyIncrementy: (i) => void act.buyIncrementy(s, i),
    maxIncrementy: () => act.maxIncrementy(s),
    manifold: () => {
      if (act.manifold(s)) ui.toast(`Manifold ${s.manifolds}`);
    },
    enter: (c) => void act.enterChallenge(s, c),
    exit: () => void act.exitChallenge(s),
    complete: () => {
      const c = s.challenge;
      if (act.completeChallenge(s)) ui.toast(`Challenge ${c} · ${s.completions[c - 1]}/3`);
    },
    duel: (style) => {
      if (duel?.active) return;
      const result = arena.fight(s, style);
      if (!result) return;
      lastStyle = style;
      for (const p of result.perks) ui.toast(`◆ ${PERKS[p].name}`);
      if (s.settings.duelAnimation && duel) {
        duel.start(s, result, () => {
          dirty = true;
          fit();
        });
        fit();
        return;
      }
      const foe = arena.opponent(style);
      const won = result.after > result.before ? ` · +${result.laurels} Laurel${result.laurels === 1 ? "" : "s"}` : "";
      ui.toast(`${foe.name} ${result.after}/${foe.tiers.length}${won}`);
    },
    buyRegrowth: () => void arena.buyRegrowth(s),
    pickRegrowth: (rank) => void arena.pickRegrowth(s, rank),
    buyRage: () => void arena.buyRage(s),
    buyVigor: () => void arena.buyVigor(s),
    toggleTheme: () => {
      s.settings.dark = !s.settings.dark;
      applyTheme();
    },
    exportSave: () => exportSave(s),
    importSave: (text) => {
      try {
        s = importSave(text);
        s.lastTick = Date.now();
        applyTheme();
        dirty = true;
        return true;
      } catch {
        return false;
      }
    },
    hardReset: () => {
      s = fresh();
      save(s);
      applyTheme();
      dirty = true;
    },
    dueling: () => !!duel?.active,
    toast: (text) => ui.toast(text),
  };

  const ui = buildUi(game);
  duel = new DuelShow(view, fx, tex, ui, app.stage);
  applyTheme();
  if (s.markupUnlocked) ui.showTab(TAB.markup);

  let pointerX = window.innerWidth / 2;
  let pointerY = 0;
  window.addEventListener("pointermove", (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
  });
  app.canvas.addEventListener("pointerdown", () => (duel!.active ? duel!.hurry() : game.successor()));
  document.addEventListener("pointerup", (e) => {
    if (e.target instanceof HTMLButtonElement) e.target.blur();
  });

  let holdTimer = 0;
  const hold = (button: HTMLButtonElement, action: () => void): void => {
    button.addEventListener("pointerdown", () => {
      window.clearInterval(holdTimer);
      if (arena.hasPerk(s, "holdRepeat")) holdTimer = window.setInterval(action, VIEW.holdRepeatMs);
    });
  };
  hold(ui.holdTargets.successor, game.successor);
  hold(ui.holdTargets.maximize, game.maximize);
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => window.clearInterval(holdTimer));

  let lastRepeat = 0;
  const keys: Record<string, () => void> = {
    Space: game.successor,
    KeyF: game.maximize,
    Enter: game.markup,
    KeyM: game.maxAll,
    KeyS: game.shift,
    KeyB: ui.press.boost,
    KeyR: ui.press.refund,
    KeyI: game.maxIncrementy,
    KeyD: () => game.duel(lastStyle),
    KeyT: game.toggleTheme,
    Escape: () => duel!.skip(),
    F3: () => perf.toggle(),
  };
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return;
    const focused = document.activeElement instanceof HTMLButtonElement;
    if (focused && (e.code === "Space" || e.code === "Enter")) return;
    if (e.code.startsWith("Digit")) return ui.tabKey(Number(e.code.slice(5)));
    const action = keys[e.code];
    if (!action) return;
    e.preventDefault();
    if (e.repeat) {
      const repeatable = (e.code === "Space" || e.code === "KeyF") && arena.hasPerk(s, "holdRepeat");
      if (!repeatable || e.timeStamp - lastRepeat < VIEW.holdRepeatMs) return;
    }
    lastRepeat = e.timeStamp;
    action();
  });

  const fit = (): void => {
    const v = ui.viewport();
    if (!duel?.active) return view.setViewport(v.x, v.y, v.w, v.h);
    const top = Math.min(v.y + v.h * 0.5, Math.max(v.y, ui.duel.root.getBoundingClientRect().bottom));
    view.setViewport(v.x, top, v.w - 150, v.y + v.h - top);
  };
  window.addEventListener("resize", fit);
  window.addEventListener("beforeunload", () => save(s));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save(s);
  });

  let wall = Date.now();
  let simCarry = 0;
  let hudCarry = HUD_MS;
  let rebuildCarry = REBUILD_MS;
  let saveCarry = 0;
  let time = 0;
  let key = "";

  if (away > 0) ui.toast(`Offline · ${duration(away / 1000)}`);

  app.ticker.add((ticker) => {
    const started = performance.now();
    const now = Date.now();
    const elapsed = now - wall;
    wall = now;
    if (elapsed > 1000) {
      s.lastTick = now - elapsed;
      offline(s, now);
      dirty = true;
    } else {
      simCarry += elapsed;
      let steps = 0;
      while (simCarry >= SIM_MS && steps++ < 6) {
        tick(s, SIM_MS);
        simCarry -= SIM_MS;
      }
      if (simCarry >= SIM_MS) simCarry = 0;
    }
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    time += dt;

    rebuildCarry += ticker.deltaMS;
    if (!duel!.active && (dirty || rebuildCarry >= REBUILD_MS)) {
      const psi = psiMode(s);
      const b = base(s);
      const next = psi ? `p${s.ord}` : `${s.ord}|${s.over}|${b}`;
      if (dirty || next !== key) {
        key = next;
        if (psi) buildPsi(buf, psiTree(s.ord));
        else buildNumber(buf, s.ord, s.over, b);
        view.apply(buf);
      }
      dirty = false;
      rebuildCarry = 0;
    }

    view.update(dt, time, duel!.active ? duel!.lookX : pointerX, duel!.active ? duel!.lookY : pointerY);
    duel!.update(dt, time);
    fx.update(dt);

    hudCarry += ticker.deltaMS;
    if (hudCarry >= HUD_MS) {
      hudCarry = 0;
      ui.update();
      fit();
      s.lastTick = now;
      if (s.ended && !ended) ui.toast("Bachmann–Howard ordinal · end of content");
      ended = s.ended;
    }
    saveCarry += ticker.deltaMS;
    if (saveCarry >= SAVE_MS) {
      saveCarry = 0;
      save(s);
    }
    perf.record(ticker.deltaMS, performance.now() - started);
  });

  Object.assign(window, { hydra: { game, perf, view, ui } });
}

void boot();
