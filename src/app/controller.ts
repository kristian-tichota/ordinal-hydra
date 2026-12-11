import Decimal from "break_eternity.js";
import { sound } from "../audio/sound";
import { story } from "../config/story";
import { type Ability, CORE, KEY_UPGRADES, type Lesson, PERKS, PUZZLES, type PerkId, REPLAYS, SOUND, type Seat, type Style } from "../config";
import * as act from "../game/actions";
import * as arena from "../game/arena";
import { byHand } from "../game/cleared";
import * as col from "../game/collapse";
import type { DummyAction, DummyInfo, DummyMenu } from "../game/dummy";
import { type Run, type Weapon, nextPuzzle, puzzleOpen } from "../game/puzzles";
import * as tree from "../game/tree";
import * as omega from "../game/omega";
import * as oracle from "../game/oracle";
import { startOracleDebug } from "../game/debug";
import { canMarkup, inOracle, inReplay, singLevel } from "../game/rules";
import * as sing from "../game/singularity";
import { type State, deserialize, exportSave, fresh, importSave, save } from "../game/state";
import { lessons } from "../game/story";
import { away } from "../game/tick";
import * as verse from "../game/verse";
import { type GiftMode, type Rules, strengthText } from "../math/battle";
import { bigText, setNotation } from "../math/magnitude";
import { rewardText } from "../ui/format";
import { type Shown, awayText, holdings, liveShown } from "../ui/status";
import { type AutoLimit, type Autoprestiger, type Game, type SettingKey, type Switch, TAB, type Ui } from "../ui/ui";
import type { DuelShow } from "../view/duel";
import type { DummyShow } from "../view/dummy";
import type { Fx } from "../view/fx";
import type { GardenShow } from "../view/garden";
import type { Pace } from "../view/pace";
import type { HydraView } from "../view/hydra";
import { EXCITED } from "../view/mood";
import type { OracleShow } from "../view/oracle";
import type { PuzzleShow } from "../view/puzzle";
import type { StoryStage } from "../view/story";
import type { StoryPlayer } from "../ui/story";

const NOTATIONS = 3;

/** Applies player commands to the state and triggers their visual feedback. */
export class Controller implements Game {
  dirty = true;
  speed = 1;
  lastStyle: Style = "heracles";
  ui!: Ui;
  duelShow!: DuelShow;
  puzzleShow!: PuzzleShow;
  gardenShow!: GardenShow;
  dummyShow!: DummyShow;
  oracleShow!: OracleShow;
  storyStage!: StoryStage;
  story!: StoryPlayer;
  director: { update(s: State, now: number): void } | null = null;
  pace: Pace | null = null;
  /** Whether the player changed what the run can reach since the last frame. */
  restaged = false;
  private replayWas = 0;
  private replayDone = 0;
  private dummyWatcher: (() => void) | null = null;
  /** Sound level that toggleSound turns back on. */
  private heard: number = SOUND.on;

  constructor(
    public s: State,
    private readonly view: HydraView,
    private readonly fx: Fx,
  ) {}

  applyTheme = (): void => {
    document.documentElement.dataset["theme"] = this.s.settings.dark ? "dark" : "light";
    document.documentElement.toggleAttribute("data-replay", inReplay(this.s));
    setNotation(this.s.settings.notation);
    sound.setLevel(this.s.settings.sound);
    this.view.setTheme(this.s.settings.dark);
    this.duelShow.setTheme(this.s.settings.dark);
    this.puzzleShow.setTheme(this.s.settings.dark);
    this.gardenShow.setTheme(this.s.settings.dark);
    this.dummyShow.setTheme(this.s.settings.dark);
    this.oracleShow.setTheme(this.s.settings.dark);
    this.storyStage.setTheme(this.s.settings.dark);
  };

  fit = (): void => {
    if (!this.oracleShow) return;
    const v = this.ui.viewport();
    this.gardenShow.setViewport(v.x, v.y, v.w, v.h);
    this.dummyShow.setViewport(v.x, v.y, v.w, v.h);
    this.storyStage.setViewport(0, 0, window.innerWidth, window.innerHeight);
    if (this.puzzleShow.active) {
      const box = this.ui.puzzle.root;
      box.style.left = `${v.x}px`;
      box.style.width = `${v.w}px`;
      box.style.top = `${v.y}px`;
      const top = Math.min(v.y + v.h * 0.5, Math.max(v.y, box.getBoundingClientRect().bottom));
      this.puzzleShow.setViewport(v.x, top, v.w, v.y + v.h - top);
    }
    const oracleStage = inOracle(this.s) && !this.gardenShow.open && !this.dummyShow.open && !this.puzzleShow.active && !this.duelShow.active;
    const held = inOracle(this.s) ? this.ui.viewport(true) : v;
    if (inOracle(this.s)) this.oracleShow.setViewport(held);
    const stage = document.getElementById("stage");
    if (stage) {
      const rightClip = oracleStage ? Math.max(0, Math.floor(window.innerWidth - (held.x + held.w + 16))) : 0;
      stage.style.clipPath = rightClip > 0 ? `inset(0 ${rightClip}px 0 0)` : "";
    }
    this.view.setViewport(held.x, held.y, held.w, held.h);
    this.duelShow.fit();
  };

  private popHydra(): void {
    const target = this.ui.opTarget();
    const view = this.view;
    view.collectHeads();
    const sparks = view.popCount > 40 ? 1 : 2;
    for (let i = 0; i < view.popCount; i++) this.fx.pop(view.popX[i], view.popY[i], 22, view.popTint[i], target.x, target.y, sparks);
    if (view.popCount > 0) this.ui.pulseOp();
  }

  private collapsed(run: () => boolean): boolean {
    const before = new Decimal(this.s.collapse.cardinals);
    if (!this.duelShow.active) this.popHydra();
    if (!byHand(this.s, run)) return false;
    this.restage(true);
    const gain = this.s.collapse.cardinals.sub(before);
    this.ui.toast(`Collapse: +${bigText(gain)} Cardinal${gain.eq(1) ? "" : "s"}`, "collapse");
    return true;
  }

  private reload(next: State): void {
    this.puzzleLeave();
    this.gardenShow.reset();
    this.oracleShow.reset();
    this.s = next;
    this.replayWas = next.oracle.replay;
    if (this.gardenShow.open) this.gardenShow.sync(next);
    this.applyTheme();
    this.dirty = true;
    if (inOracle(next)) {
      this.ui.showTab(TAB.oracle);
      this.fit();
    }
  }

  /** Redraws after a change of what the run can reach, showing its new peak at once. */
  private restage(changed: boolean): void {
    if (!changed) return;
    this.dirty = true;
    this.restaged = true;
  }

  successor = (): void => void act.successor(this.s, true);
  maximize = (): void => void act.maximize(this.s);

  markup = (): void => {
    if (!canMarkup(this.s)) return;
    const first = !this.s.markupUnlocked;
    byHand(this.s, () => act.markup(this.s));
    this.ui.update();
    if (!this.duelShow.active) {
      if (this.s.ord === 0) this.popHydra();
      else this.ui.pulseOp();
      sound.play("markup");
    }
    this.dirty = true;
    if (first) this.ui.showTab(TAB.markup);
  };

  maxAll = (): void => act.maxAll(this.s);
  maxAutos = (): void => act.maxAutos(this.s);
  maxFactors = (): void => act.maxFactors(this.s);
  buySucc = (): void => void act.buySucc(this.s);
  buyLim = (): void => void act.buyLim(this.s);
  buyFactor = (i: number): void => void act.buyFactor(this.s, i);

  shift = (): void => {
    const boosted = this.s.boostUnlocked;
    if (!byHand(this.s, () => act.factorShift(this.s))) return;
    this.dirty = true;
    const first = !boosted && this.s.boostUnlocked;
    this.ui.toast(first ? "Factor Boost 1" : `Factor Shift ${this.s.shifts}`, "shift");
    if (first) this.ui.showTab(TAB.boosters);
  };

  boost = (): void => {
    if (!byHand(this.s, () => act.factorBoost(this.s))) return;
    this.dirty = true;
    this.ui.toast(`Factor Boost ${this.s.boosts}`, "boost");
  };

  refund = (): void => {
    if (byHand(this.s, () => act.refund(this.s))) this.restage(true);
  };

  buyUpgrade = (u: number): void => {
    if (u !== KEY_UPGRADES.collapse || this.s.collapse.unlocked) return void act.buyUpgrade(this.s, u);
    if (act.upgradeAvailable(this.s, u) && this.collapsed(() => act.buyUpgrade(this.s, u))) this.ui.showTab(TAB.collapse);
  };

  applyPreset = (i: number): void => {
    const p = this.s.presets[i];
    if (p) this.restage(act.applyPreset(this.s, p.ups) > 0);
  };

  addPreset = (): number => act.addPreset(this.s);
  renamePreset = (i: number, name: string): void => act.renamePreset(this.s, i, name);
  pickPresetUpgrade = (i: number, u: number): void => act.pickPresetUpgrade(this.s, i, u);
  deletePreset = (i: number): void => act.deletePreset(this.s, i);

  buyIncrementy = (i: number): void => void act.buyIncrementy(this.s, i);
  maxIncrementy = (): void => act.maxIncrementy(this.s);

  manifold = (): void => {
    if (act.manifold(this.s)) this.ui.toast(`Manifold ${this.s.manifolds}`, "manifold");
  };

  enterChallenge = (c: number): void => this.restage(byHand(this.s, () => act.enterChallenge(this.s, c)));
  exitChallenge = (): void => this.restage(byHand(this.s, () => act.exitChallenge(this.s)));

  completeChallenge = (): void => {
    const c = this.s.challenge;
    if (!byHand(this.s, () => act.completeChallenge(this.s))) return;
    this.restage(true);
    const done = this.s.completions[c - 1];
    this.ui.toast(`Challenge ${c} · ${done > CORE.completions ? `✓ ${done}` : `${done} / ${CORE.completions}`}`);
  };

  enterOmega = (n: number, pair: readonly number[]): void => this.restage(byHand(this.s, () => omega.enterOmega(this.s, n, pair)));
  exitOmega = (): void => this.restage(byHand(this.s, () => omega.exitOmega(this.s)));

  duel = (style: Style): void => {
    if (this.puzzleShow.active || (this.duelShow.active && !this.duelShow.teaching)) return;
    const s = this.s;
    const result = arena.resolve(s, style);
    if (!result) return;
    this.duelShow.stop();
    this.lastStyle = style;
    const pay = (): void => {
      if (this.s !== s) return;
      arena.payout(s, result);
      for (const p of result.perks) this.ui.toast(`◆ ${PERKS[p].name}`);
    };
    if (s.settings.duelAnimation) {
      this.duelShow.start(result, () => {
        pay();
        this.dirty = true;
        this.fit();
      });
      this.fit();
      return;
    }
    pay();
    const foe = arena.opponent(style);
    const won = result.after > result.before;
    this.ui.toast(`${foe.name} (${result.after}/${foe.tiers.length}): Score ${strengthText(result.strength)}${won ? "" : `, lost, ${Math.ceil(result.restMs / 1000)} s cooldown`}`, "duel");
    if (won) this.ui.toast(rewardText(result.laurels, result.apples), "duel-pay");
  };

  lesson = (style: Style, rules: Rules, lesson: Lesson, who: string, text: string): void => {
    if (this.puzzleShow.active || (this.duelShow.active && !this.duelShow.teaching)) return;
    this.duelShow.stop();
    this.duelShow.start(
      arena.lessonDuel(style, rules, lesson),
      () => {
        this.dirty = true;
        this.fit();
      },
      { who, text },
    );
    this.fit();
  };

  private refunded(act: () => boolean): void {
    const before = arena.laurels(this.s);
    if (act()) this.ui.toast(`Refund +${arena.laurels(this.s) - before}`, "refund");
  }

  teaching = (): boolean => this.duelShow.teaching;
  dueling = (): boolean => this.duelShow.active || this.puzzleShow.active;

  playStory = (id: string, lesson?: number): void => {
    const entry = story().find((e) => e.id === id);
    const play = entry && lesson !== undefined ? lessons(entry)[lesson]?.entry : entry;
    if (play && !this.dueling()) this.story.play(play);
  };
  buySteady = (): void => void arena.buySteady(this.s);
  buyLaw = (i: number): void => void arena.buyLaw(this.s, i);
  pickRegrowth = (rung: number): void => void arena.pickRegrowth(this.s, rung);
  buyGift = (): void => void arena.buyGift(this.s);
  pickGift = (rank: number): void => void arena.pickGift(this.s, rank);
  buyBrood = (): void => void arena.buyBrood(this.s);
  pickGiftMode = (mode: GiftMode): void => void arena.pickGiftMode(this.s, mode);
  useAspect = (i: number): void => void arena.useAspect(this.s, i);
  refundAbility = (kind: Ability, i?: number): void => this.refunded(() => arena.refundAbility(this.s, kind, i));
  refundAllArena = (): void => this.refunded(() => arena.refundAll(this.s));
  togglePerk = (id: PerkId): void => void arena.togglePerk(this.s, id);
  placeLeaf = (r: number, k: number): void => void byHand(this.s, () => tree.placeLeaf(this.s, r, k));
  pickLeaf = (r: number, k: number): void => void byHand(this.s, () => tree.pickLeaf(this.s, r, k));
  raiseRoot = (): void => void byHand(this.s, () => tree.raiseRoot(this.s));

  puzzleRun = (): Run | null => this.puzzleShow.run;

  puzzle = (id: string): void => {
    const spec = PUZZLES.find((p) => p.id === id);
    if (!spec || this.duelShow.active || !puzzleOpen(this.s, spec)) return;
    this.puzzleShow.open(spec, (won) => {
      if (!this.s.puzzles.includes(won.id)) this.s.puzzles.push(won.id);
    });
    this.fit();
  };

  puzzleSeat = (seat: Seat): void => this.puzzleShow.sit(seat);
  puzzleArm = (weapon: Weapon): void => this.puzzleShow.arm(weapon);
  puzzleSing = (): void => this.puzzleShow.sing();
  puzzleFreeze = (): void => this.puzzleShow.freeze();
  puzzleUndo = (): void => this.puzzleShow.undo();
  puzzleRestart = (): void => this.puzzleShow.restart();

  puzzleNext = (): void => {
    const next = nextPuzzle(this.s, this.puzzleShow.run?.spec.id);
    if (next) this.puzzle(next.id);
  };

  puzzleLeave = (): void => {
    if (!this.puzzleShow.active) return;
    this.puzzleShow.close();
    this.dirty = true;
    this.fit();
  };

  playground = (open: boolean): void => {
    this.gardenShow.open = open;
    if (open) this.gardenShow.sync(this.s);
    else this.dirty = true;
    this.fit();
  };

  playgroundPick = (i: number): void => this.gardenShow.pick(i);
  playgroundPicked = (): number => this.gardenShow.picked;
  playgroundSpot = (i: number): { x: number; foot: number; top: number } | null => this.gardenShow.spot(i);

  dummy = (open: boolean): void => {
    this.dummyShow.open = open;
    if (open) {
      this.dummyShow.setMenuListener(this.dummyWatcher);
      this.dummyShow.sync(this.s);
    } else this.dirty = true;
    this.fit();
  };

  dummyLaw = (i: number): void => this.dummyShow.setLaw(i);
  dummyStep = (delta: number): void => this.dummyShow.step(delta);
  dummyUndo = (): void => this.dummyShow.undo();
  dummyReset = (): void => this.dummyShow.reset();
  dummyInfo = (): DummyInfo => this.dummyShow.info;
  dummySpot = (): { x: number; y: number; left: number; room: number } | null => this.dummyShow.spot();
  dummyMenu = (): DummyMenu => this.dummyShow.menu;
  dummyMenuWatch = (fn: (() => void) | null): void => {
    this.dummyWatcher = fn;
    this.dummyShow?.setMenuListener(fn);
  };
  dummyAim = (action: DummyAction | null): void => this.dummyShow?.aimMenu(action);
  dummyAct = (action: DummyAction): void => this.dummyShow?.actMenu(action);
  dummyLeave = (): void => this.dummyShow?.leave();

  collapse = (): void => {
    if (act.canCollapse(this.s)) this.collapsed(() => act.collapse(this.s));
  };

  restartCollapse = (): void => this.restage(byHand(this.s, () => act.restartCollapse(this.s)));
  assign = (i: number, all: boolean): void => void col.assign(this.s, i, all);
  distribute = (): void => void col.distribute(this.s);
  buyOmega = (half: boolean): void => void col.buyOmega(this.s, half);
  buyAleph = (n: number): void => void col.buyAleph(this.s, n);
  buyAutoprestiger = (kind: Autoprestiger): void => this.restage(col.buyAutoprestiger(this.s, kind));
  maxAutoprestigers = (): void => this.restage(col.maxAutoprestigers(this.s));

  setAutoLimit = (key: AutoLimit, value: number): void => {
    const whole = Math.max(0, Math.floor(value));
    this.s.collapse.qol[key] = key === "completeAt" ? Math.min(CORE.completions, whole) : whole;
    this.restage(true);
  };

  buyDark = (i: number): void => void sing.buyDark(this.s, i);
  getDarkManifolds = (): void => void sing.getDarkManifolds(this.s);

  raiseSingularity = (lever: sing.Lever): void => {
    if (!sing.raiseSingularity(this.s, lever)) return;
    this.restage(true);
    this.ui.toast(`Singularity ${singLevel(this.s)}`, "singularity");
  };

  lowerSingularity = (): void => {
    if (!sing.lowerSingularity(this.s)) return;
    this.restage(true);
    this.ui.toast(`Singularity ${singLevel(this.s)}`, "singularity");
  };

  maximizeSingularity = (): void => this.restage(omega.maximizeSingularity(this.s));
  singularityToOne = (): void => this.restage(omega.singularityToOne(this.s));
  setManifoldLevel = (m: number): void => this.restage(omega.setManifoldLevel(this.s, m));
  buyFunction = (id: number): void => this.restage(sing.buyFunction(this.s, id));
  buyMaxFunctions = (): void => this.restage(omega.buyMaxFunctions(this.s));
  respecFunctions = (): void => this.restage(omega.respecFunctions(this.s));

  enterVerse = (): void => {
    if (!verse.enterVerse(this.s)) return;
    this.dirty = true;
    this.ui.showTab(TAB.verse);
  };

  buyVerseIncrementy = (i: number): void => void verse.buyVerseIncrementy(this.s, i);
  toggleVerseAuto = (i: number): void => void verse.toggleVerseAuto(this.s, i);
  buyVerseUpgrade = (id: number): void => void verse.buyVerseUpgrade(this.s, id);
  buyMachine = (i: number): void => void verse.buyMachine(this.s, i);
  fractalShift = (): void => void verse.fractalShift(this.s);
  buyFractalUpgrade = (i: number): void => void verse.buyFractalUpgrade(this.s, i);
  toggleOrb = (i: number): void => void verse.toggleOrb(this.s, i);

  enterOracle = (): void => {
    if (!oracle.enterOracle(this.s)) return;
    this.oracleShow.reset();
    this.dirty = true;
    this.ui.showTab(TAB.oracle);
    this.fit();
  };

  debugEnterOracle = (): void => {
    const reset = inOracle(this.s);
    startOracleDebug(this.s);
    this.oracleShow.reset();
    this.dirty = true;
    this.ui.showTab(TAB.oracle);
    this.fit();
    this.ui.toast(reset ? "ITTM reset · Ω₃" : "ITTM · Ω₃", "oracle");
  };

  buyOracleFreq = (ring: number): void => void oracle.buyFreq(this.s.oracle, ring);
  buyOracleFreqMax = (): void => void oracle.buyFreqMax(this.s.oracle);
  toggleOracleAuto = (): void => void (this.s.oracle.auto = !this.s.oracle.auto);

  oracleLimit = (): void => {
    if (!oracle.limit(this.s.oracle)) return;
    this.oracleShow.reset();
    this.dirty = true;
    this.ui.toast("Limit · Ωω · Program", "oracle-fold");
  };

  oracleHalt = (): void => {
    const gain = oracle.haltGain(this.s.oracle);
    if (!oracle.halt(this.s.oracle)) return;
    this.dirty = true;
    this.ui.toast(`Halt · +${gain} State${gain === 1 ? "" : "s"}`, "oracle-halt");
  };

  oracleClose = (): void => {
    if (!oracle.close(this.s.oracle)) return;
    this.dirty = true;
    this.ui.toast("Close · ΩΩ", "oracle-fold");
  };

  setOracleTape = (cells: number): void => {
    if (!oracle.retape(this.s.oracle, cells)) return;
    this.dirty = true;
    this.ui.toast(`Label tape · ${this.s.oracle.tape} cells`, "oracle-tape");
  };

  buyOracleUpgrade = (i: number): void => {
    if (oracle.buyUpgrade(this.s.oracle, i)) this.dirty = true;
  };

  refundOracle = (): void => {
    if (oracle.refund(this.s.oracle)) this.dirty = true;
  };

  enterReplay = (r: number): void => {
    if (oracle.enterReplay(this.s, r)) this.syncReplay();
  };

  exitReplay = (): void => {
    if (oracle.exitReplay(this.s)) this.syncReplay();
  };

  /** Redraws, retints, and changes tab once a replay swaps the main game in or out. */
  syncReplay(): void {
    const o = this.s.oracle;
    if (o.replay === this.replayWas) return;
    const was = this.replayWas;
    this.replayWas = o.replay;
    this.applyTheme();
    this.restage(true);
    if (o.replay > 0) {
      this.replayDone = o.replays[o.replay - 1];
      this.ui.closeTabs();
      return;
    }
    if (o.replays[was - 1] > this.replayDone) this.ui.toast(`${REPLAYS[was - 1].name} replay complete · Ω₁ speed ×${REPLAYS[was - 1].speed[this.replayDone]}`, "oracle-halt");
    this.ui.showTab(TAB.machine);
  }

  toggle = (key: Switch): void => {
    const s = this.s;
    switch (key) {
      case "autoMax":
      case "autoMarkup":
        s[key] = !s[key];
        break;
      case "autoShift":
      case "autoBoost":
        s.collapse[key] = !s.collapse[key];
        break;
      case "collapseFirst":
        s.omega.collapseFirst = !s.omega.collapseFirst;
        break;
      case "advancedShift":
        s.baseless.advancedShift = !s.baseless.advancedShift;
        break;
      case "darkMax":
        s.dark.max = !s.dark.max;
        break;
      default:
        s.collapse.qol[key] = !s.collapse.qol[key];
    }
    this.restage(true);
  };

  toggleSetting = (key: SettingKey): void => {
    this.s.settings[key] = !this.s.settings[key];
  };

  cycleNotation = (): void => {
    this.s.settings.notation = (this.s.settings.notation + 1) % NOTATIONS;
    setNotation(this.s.settings.notation);
  };

  cycleSound = (): void => {
    this.s.settings.sound = (this.s.settings.sound + 1) % SOUND.levels.length;
    sound.setLevel(this.s.settings.sound);
    sound.unlock();
  };

  toggleSound = (): void => {
    const level = this.s.settings.sound;
    if (level > 0) this.heard = level;
    this.s.settings.sound = level > 0 ? 0 : this.heard;
    sound.setLevel(this.s.settings.sound);
    sound.unlock();
  };

  shown = (): Shown => this.pace ?? liveShown(this.s);

  toggleTheme = (): void => {
    this.s.settings.dark = !this.s.settings.dark;
    this.applyTheme();
  };

  exportSave = (): string => exportSave(this.s);

  importSave = (text: string): boolean => this.replace(() => importSave(text));
  loadJson = (text: string): boolean => this.replace(() => deserialize(text));

  private replace(read: () => State): boolean {
    try {
      const next = read();
      arena.settleLaurels(next);
      next.lastTick = Date.now();
      this.reload(next);
      return true;
    } catch {
      return false;
    }
  }

  skip = (ms: number): void => {
    if (this.dueling()) return;
    const before = holdings(this.s);
    away(this.s, ms);
    this.dirty = true;
    this.ui.toast(awayText(ms, before, this.s, "Skip"), "skip");
  };

  edit = (change: (s: State) => void): void => {
    change(this.s);
    this.dirty = true;
  };

  hardReset = (): void => {
    this.reload(fresh());
    save(this.s);
  };

  toast = (text: string, key?: string): void => this.ui.toast(text, key);

  cheer = (x: number, y: number): void => {
    const show = this.oracleShow?.shown;
    const hx = show ? this.oracleShow.toHydraX(x) : x;
    const hy = show ? this.oracleShow.toHydraY(y) : y;
    this.view.feel(EXCITED, 0.8, hx, hy, 1.4);
  };
}
