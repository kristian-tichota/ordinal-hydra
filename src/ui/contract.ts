import type { State } from "../game/state";
import type { Style } from "../math/battle";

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
  press: { boost(): void; refund(): void };
  holdTargets: { successor: HTMLButtonElement; maximize: HTMLButtonElement };
  duel: DuelOverlay;
}
