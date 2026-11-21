import type { Lever } from "../game/singularity";
import type { State } from "../game/state";
import type { Style } from "../math/battle";

export type AutoKey = "autoMax" | "autoMarkup" | "autoShift" | "autoBoost" | "autoBuy" | "autoComplete" | "autoCollapse" | "collapseFirst" | "advancedShift";
export type AutoLimit = "completeAt" | "eightAt" | "collapseAfter";
export type Autoprestiger = "shiftAuto" | "boostAuto";
export type SettingKey = Exclude<keyof State["settings"], "dark">;

/** Live state and the commands the interface invokes. */
export interface Game {
  s: State;
  successor(): void;
  maximize(): void;
  markup(): void;
  maxAll(): void;
  buySucc(): void;
  buyLim(): void;
  buyFactor(i: number): void;
  shift(): void;
  boost(): void;
  refund(): void;
  upgrade(u: number): void;
  buyIncrementy(i: number): void;
  maxIncrementy(): void;
  manifold(): void;
  enter(c: number): void;
  exit(): void;
  complete(): void;
  duel(style: Style): void;
  buyRegrowth(): void;
  pickRegrowth(rank: number): void;
  buyRage(): void;
  buyVigor(): void;
  collapse(): void;
  restartCollapse(): void;
  assign(i: number, all: boolean): void;
  distribute(): void;
  buyOmega(half: boolean): void;
  buyAleph(n: number): void;
  buyAutoprestiger(kind: Autoprestiger): void;
  maxAutoprestigers(): void;
  toggleAuto(key: AutoKey): void;
  setAutoLimit(key: AutoLimit, value: number): void;
  toggleSetting(key: SettingKey): void;
  buyDark(i: number): void;
  getDarkManifolds(): void;
  toggleDarkMax(): void;
  raiseSingularity(lever: Lever): void;
  lowerSingularity(): void;
  buyFunction(id: number): void;
  enterOmega(n: number, pair: readonly number[]): void;
  exitOmega(): void;
  respecFunctions(): void;
  buyMaxFunctions(): void;
  maximizeSingularity(): void;
  singularityToOne(): void;
  setManifoldLevel(m: number): void;
  enterVerse(): void;
  buyVerseIncrementy(i: number): void;
  toggleVerseAuto(i: number): void;
  buyVerseUpgrade(id: number): void;
  buyMachine(i: number): void;
  fractalShift(): void;
  buyFractalUpgrade(i: number): void;
  toggleOrb(i: number): void;
  toggleTheme(): void;
  exportSave(): string;
  importSave(text: string): boolean;
  hardReset(): void;
  dueling(): boolean;
  toast(text: string): void;
}

export interface DuelOverlay {
  root: HTMLElement;
  who: HTMLElement;
  count: HTMLElement;
  verdict: HTMLElement;
}

/** Handles the entry, input, and duel view use to drive the interface. */
export interface Ui {
  update(): void;
  toast(text: string): void;
  viewport(): { x: number; y: number; w: number; h: number };
  opTarget(): { x: number; y: number };
  showTab(index: number): void;
  tabKey(n: number): void;
  press: { boost(): void; refund(): void; collapse(): void };
  holdTargets: { successor: HTMLButtonElement; maximize: HTMLButtonElement };
  duel: DuelOverlay;
}
