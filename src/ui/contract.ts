import type { Lever } from "../game/singularity";
import type { State } from "../game/state";
import type { Ability, PerkId, Seat, Style } from "../config";
import type { Run, Weapon } from "../game/puzzles";
import type { Rect } from "./section";

export type Switch = "autoMax" | "autoMarkup" | "autoShift" | "autoBoost" | "autoBuy" | "autoComplete" | "autoCollapse" | "collapseFirst" | "advancedShift" | "darkMax";
export type AutoLimit = "completeAt" | "eightAt" | "collapseAfter";
export type Autoprestiger = "shiftAuto" | "boostAuto";
export type SettingKey = Exclude<keyof State["settings"], "dark" | "perks">;

/** Ordinal, Markup, Tier 1 autoclickers, Factors, and Factor Shift. */
interface MarkupCommands {
  successor(): void;
  maximize(): void;
  markup(): void;
  maxAll(): void;
  buySucc(): void;
  buyLim(): void;
  buyFactor(i: number): void;
  shift(): void;
}

/** Factor Boost, Refund, Booster Upgrades, Incrementy, and Manifolds. */
interface BoosterCommands {
  boost(): void;
  refund(): void;
  buyUpgrade(u: number): void;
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
  duel(style: Style): void;
  dueling(): boolean;
  buySteady(): void;
  buyGrowing(): void;
  pickRegrowth(rung: number): void;
  useCharm(i: number): void;
  refundAbility(kind: Ability, i?: number): void;
  buyRage(): void;
  togglePerk(id: PerkId): void;
  raiseBoon(i: number): void;
  lowerBoon(i: number): void;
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
  /** Moves a Lemma level into or out of Theorem i. */
  raiseTheorem(i: number): void;
  lowerTheorem(i: number): void;
}

/** Playground: milestone hydras and their toys on stage. */
interface PlaygroundCommands {
  /** Shows the playground on stage while its tab is open. */
  playground(open: boolean): void;
  /** Selects milestone i, or none with −1. */
  playgroundPick(i: number): void;
  /** Selected milestone, or −1. */
  playgroundPicked(): number;
  /** Screen point of the foot of milestone i's hydra and the top of its hydra, or null before layout. */
  playgroundSpot(i: number): { x: number; foot: number; top: number } | null;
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

/** Switches, settings, theme, and saves. */
interface OptionCommands {
  toggle(key: Switch): void;
  toggleSetting(key: SettingKey): void;
  toggleTheme(): void;
  exportSave(): string;
  importSave(text: string): boolean;
  hardReset(): void;
  toast(text: string, key?: string): void;
}

/** Live state and the commands the interface invokes. */
export interface Game extends MarkupCommands, BoosterCommands, ChallengeCommands, ArenaCommands, PuzzleCommands, PlaygroundCommands, CollapseCommands, SingularityCommands, VerseCommands, OptionCommands {
  s: State;
  /** Lets the hydra celebrate a notice shown at a screen point. */
  cheer(x: number, y: number): void;
}

export interface DuelOverlay {
  root: HTMLElement;
  who: HTMLElement;
  count: HTMLElement;
  total: HTMLElement;
  verdict: HTMLElement;
  end: HTMLButtonElement;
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
  viewport(): { x: number; y: number; w: number; h: number };
  opTarget(): { x: number; y: number };
  /** Bounces the OP box as collected OP arrives. */
  pulseOp(): void;
  showTab(index: number): void;
  tabKey(n: number): void;
  /** Name of the open overlay, or "". */
  section(): string;
  closeSection(): void;
  openSection(key: string): void;
  /** The open overlay's stage and panel, or null. */
  stage(): Rect | null;
  frame(): Rect | null;
  press: { boost(): void; refund(): void; collapse(): void };
  holdTargets: { successor: HTMLButtonElement; maximize: HTMLButtonElement; markup: HTMLButtonElement };
  duel: DuelOverlay;
  puzzle: PuzzleOverlay;
}
