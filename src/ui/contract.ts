import type { Lever } from "../game/singularity";
import type { State } from "../game/state";
import type { Ability, Lesson, PerkId, Seat, Style } from "../config";
import type { GiftMode, Rules } from "../math/battle";
import type { Run, Weapon } from "../game/puzzles";
import type { DummyAction, DummyInfo, DummyMenu } from "../game/dummy";
import type { Shown } from "./status";
import type { LoopDepth } from "./steady";

export type Switch = "autoMax" | "autoMarkup" | "autoShift" | "autoBoost" | "autoBuy" | "ignoreTen" | "ignoreEight" | "autoComplete" | "autoCollapse" | "collapseFirst" | "advancedShift" | "darkMax";
export type AutoLimit = "completeAt" | "eightAt" | "collapseAfter";
export type Autoprestiger = "shiftAuto" | "boostAuto";
/** Screen rectangle of the stage beside the panel. */
export type Box = { x: number; y: number; w: number; h: number };
export type SettingKey = Exclude<keyof State["settings"], "dark" | "perks" | "notation" | "sound">;

/** Ordinal, Markup, Tier 1 autoclickers, Factors, and Factor Shift. */
interface MarkupCommands {
  successor(): void;
  maximize(): void;
  markup(): void;
  maxAll(): void;
  maxAutos(): void;
  maxFactors(): void;
  buySucc(): void;
  buyLim(): void;
  buyFactor(i: number): void;
  shift(): void;
}

/** Factor Boost, Refund, Booster Upgrades and their presets, Incrementy, and Manifolds. */
interface BoosterCommands {
  boost(): void;
  refund(): void;
  buyUpgrade(u: number): void;
  applyPreset(i: number): void;
  /** Appends an empty preset and returns its index, or -1 at the limit. */
  addPreset(): number;
  renamePreset(i: number, name: string): void;
  /** Adds or removes upgrade u in preset i together with its column prerequisites or dependants. */
  pickPresetUpgrade(i: number, u: number): void;
  deletePreset(i: number): void;
  buyIncrementy(i: number): void;
  maxIncrementy(): void;
  manifold(): void;
}

/** Challenges, including Challenge 9, and Omega Challenges. */
interface ChallengeCommands {
  enterChallenge(c: number): void;
  exitChallenge(): void;
  completeChallenge(): void;
  enterOmega(n: number, pair: readonly number[]): void;
  exitOmega(): void;
}

/** Duels and Laurel purchases. */
interface ArenaCommands {
  readonly lastStyle: Style;
  duel(style: Style): void;
  /** Plays a lesson under rules with the given header lines. */
  lesson(style: Style, rules: Rules, lesson: Lesson, who: string, text: string): void;
  /** Whether a lesson is playing. */
  teaching(): boolean;
  dueling(): boolean;
  buySteady(): void;
  buyLaw(i: number): void;
  pickRegrowth(rung: number): void;
  buyGift(): void;
  pickGift(rank: number): void;
  buyBrood(): void;
  pickGiftMode(mode: GiftMode): void;
  useAspect(i: number): void;
  refundAbility(kind: Ability, i?: number): void;
  refundAllArena(): void;
  togglePerk(id: PerkId): void;
  /** Places or removes leaf k of route r. */
  placeLeaf(r: number, k: number): void;
  pickLeaf(r: number, k: number): void;
  raiseRoot(): void;
}

/** Puzzles: hand-cut challenges on a foe hydra. */
interface PuzzleCommands {
  /** Active puzzle run, or null. */
  puzzleRun(): Run | null;
  puzzle(id: string): void;
  puzzleSeat(seat: Seat): void;
  puzzleArm(weapon: Weapon): void;
  puzzleSing(): void;
  puzzleFreeze(): void;
  puzzleUndo(): void;
  puzzleRestart(): void;
  puzzleNext(): void;
  puzzleLeave(): void;
}

/** Playground: milestone hydras and their toys on stage. */
interface PlaygroundCommands {
  /** Shows the playground on stage while its tab is open. */
  playground(open: boolean): void;
  /** Selects milestone i, or none with −1. */
  playgroundPick(i: number): void;
  /** Selected milestone, or −1. */
  playgroundPicked(): number;
  /** Screen points of the foot and top of milestone i's hydra, or null before layout. */
  playgroundSpot(i: number): { x: number; foot: number; top: number } | null;
}

/** Story: full-screen interludes and the Journal. */
interface StoryCommands {
  /** Plays a story entry full screen, or only its tutorial segment of a given index. */
  playStory(id: string, lesson?: number): void;
}

/** Dummy: a training hydra built and cut by hand. */
interface DummyCommands {
  /** Shows the dummy on stage while its tab is open. */
  dummy(open: boolean): void;
  dummyLaw(i: number): void;
  /** Dials the counter by delta. */
  dummyStep(delta: number): void;
  dummyUndo(): void;
  dummyReset(): void;
  dummyInfo(): DummyInfo;
  /** Screen point under the dummy's post and the stage width, or null while off stage. */
  dummySpot(): { x: number; y: number; left: number; room: number } | null;
  dummyMenu(): DummyMenu;
  dummyMenuWatch(fn: (() => void) | null): void;
  dummyAim(action: DummyAction | null): void;
  dummyAct(action: DummyAction): void;
  dummyLeave(): void;
}

/** Collapse, Cardinals, Aleph Upgrades, and Tier 3. */
interface CollapseCommands {
  collapse(): void;
  restartCollapse(): void;
  assign(i: number, all: boolean): void;
  distribute(): void;
  buyOmega(half: boolean): void;
  buyAleph(n: number): void;
  buyAutoprestiger(kind: Autoprestiger): void;
  maxAutoprestigers(): void;
  setAutoLimit(key: AutoLimit, value: number): void;
}

/** Dark Upgrades, Singularity, Functions, and Refund Points. */
interface SingularityCommands {
  buyDark(i: number): void;
  getDarkManifolds(): void;
  raiseSingularity(lever: Lever): void;
  lowerSingularity(): void;
  maximizeSingularity(): void;
  singularityToOne(): void;
  setManifoldLevel(m: number): void;
  buyFunction(id: number): void;
  buyMaxFunctions(): void;
  respecFunctions(): void;
}

/** The Incrementyverse: Incrementy, upgrades, Fractal Engine, and Energy Orbs. */
interface VerseCommands {
  enterVerse(): void;
  buyVerseIncrementy(i: number): void;
  toggleVerseAuto(i: number): void;
  buyVerseUpgrade(id: number): void;
  buyMachine(i: number): void;
  fractalShift(): void;
  buyFractalUpgrade(i: number): void;
  toggleOrb(i: number): void;
}

/** The post-endgame Oracle machine: ring dials counting new rings, the Program, and its Challenges. */
interface OracleCommands {
  enterOracle(): void;
  debugEnterOracle(): void;
  buyOracleFreq(ring: number): void;
  buyOracleFreqMax(): void;
  toggleOracleAuto(): void;
  oracleLimit(): void;
  oracleHalt(): void;
  oracleClose(): void;
  /** Steps the label tape length by ±1 cell; restarts the run. */
  /** Sets the label tape to the given cells and restarts the run. */
  setOracleTape(cells: number): void;
  buyOracleUpgrade(i: number): void;
  /** Returns every upgrade's States and restarts the run. */
  refundOracle(): void;
  /** Sets the main game aside and plays replay r in its place. */
  enterReplay(r: number): void;
  exitReplay(): void;
}

/** Switches, settings, theme, and saves. */
interface OptionCommands {
  toggle(key: Switch): void;
  toggleSetting(key: SettingKey): void;
  /** Steps the number notation: standard, scientific, engineering. */
  cycleNotation(): void;
  cycleSound(): void;
  /** Turns sound off, or back on at the last level used. */
  toggleSound(): void;
  /** The ordinal the hydra shows: the live one, steadied through fast resets. */
  shown(): Shown;
  /** Active animated Buchholz term during an Oracle transition, or null. */
  toggleTheme(): void;
  exportSave(): string;
  importSave(text: string): boolean;
  hardReset(): void;
  toast(text: string, key?: string): void;
}

/** Playtesting tools: game speed, time skips, whole saves, and direct edits. */
interface DebugCommands {
  /** Factor on the real time the loop plays; 0 pauses. */
  speed: number;
  /** Plays real milliseconds as time away. */
  skip(ms: number): void;
  /** Replaces the state with a plain JSON save; false when unreadable. */
  loadJson(text: string): boolean;
  edit(change: (s: State) => void): void;
}

/** Live state and the commands the interface invokes. */
export interface Game extends MarkupCommands, BoosterCommands, ChallengeCommands, ArenaCommands, PuzzleCommands, PlaygroundCommands, DummyCommands, StoryCommands, CollapseCommands, SingularityCommands, VerseCommands, OracleCommands, OptionCommands, DebugCommands {
  s: State;
  /** Fits stage viewports to the current panel layout. */
  fit(): void;
  /** Lets the hydra celebrate a notice shown at a screen point. */
  cheer(x: number, y: number): void;
}

export interface DuelOverlay {
  root: HTMLElement;
  who: HTMLElement;
  goal: HTMLElement;
  count: HTMLElement;
  total: HTMLElement;
  verdict: HTMLElement;
  end: HTMLButtonElement;
}

export interface FightOverlay extends DuelOverlay {
  /** Shows a fading label at a screen position. */
  mark(x: number, y: number, html: string): void;
}

export interface PuzzleOverlay extends DuelOverlay {
  /** Goal value, the line under it, and the line under the cut pips. */
  goal: HTMLElement;
  goalSub: HTMLElement;
  cutsSub: HTMLElement;
  pips: HTMLElement;
  target: HTMLElement;
  turn: HTMLElement;
  update(run: Run | null, hasNext: boolean): void;
}

/** Handles the entry, input, and duel view use to drive the interface. */
export interface Ui {
  update(): void;
  toast(text: string, key?: string): void;
  /** Returns the stage beside the panel; held keeps the open panel's edge while the panel is folded. */
  viewport(held?: boolean): Box;
  opTarget(): { x: number; y: number };
  /** Bounces the OP box as collected OP arrives. */
  pulseOp(): void;
  showTab(index: number): void;
  /** Folds the side panel. */
  closeTabs(): void;
  tabKey(n: number): void;
  press: { boost(): void; refund(): void; collapse(): void };
  /** Deepest automatic reset that loops fast, from RESET, or 0. */
  loopDepth(): LoopDepth;
  holdTargets: { successor: HTMLButtonElement; maximize: HTMLButtonElement; markup: HTMLButtonElement };
  duel: FightOverlay;
  puzzle: PuzzleOverlay;
}
