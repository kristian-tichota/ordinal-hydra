export const FILE_NAMES = ["story.md", "story.local.md"] as const;

export type FileName = (typeof FILE_NAMES)[number];

export type Files = Readonly<Record<FileName, string | null>>;

import type { StoryModule as Module } from "../src/game/story";

export type { Module };

/** Keys the preview passes to the tool page. */
export const TOOL_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "KeyP", "KeyR", "KeyA", "KeyF", "KeyL", "BracketLeft", "BracketRight"];

export interface Proposal {
  readonly entry: string;
  readonly scene: string;
  readonly name: string;
  readonly text: string;
  readonly time: number;
}

export interface Version {
  readonly id: string;
  readonly time: number;
  readonly size: number;
}

export interface Change {
  readonly object: string;
  readonly key: string;
  readonly value: number;
}

/** A source line range, start inclusive and end exclusive, from 0. */
export type Lines = readonly [number, number];

export interface Item {
  readonly kind: "text" | "directive";
  readonly lines: Lines;
  readonly source: string;
  readonly module: Module | null;
}

export interface StepInfo {
  /** Step index within the entry. */
  readonly index: number;
  readonly lines: Lines;
  readonly items: readonly Item[];
  readonly modules: readonly Module[];
}

export interface SceneInfo {
  readonly id: string;
  readonly title: string;
  readonly settled: boolean;
  /** Whether the scene has no heading in the manuscript. */
  readonly implicit: boolean;
  /** Heading line, or the first line of an implicit scene. */
  readonly lines: Lines;
  readonly steps: readonly StepInfo[];
  readonly modules: readonly Module[];
}

export interface EntryInfo {
  readonly id: string;
  readonly title: string;
  readonly file: FileName;
  readonly draft: boolean;
  readonly when: string;
  readonly lines: Lines;
  readonly scenes: readonly SceneInfo[];
  readonly steps: number;
}

export interface Analysis {
  readonly entries: readonly EntryInfo[];
  readonly errors: readonly string[];
}

export interface Status {
  readonly entry: string;
  readonly step: number;
  readonly playing: boolean;
  readonly seeking: boolean;
  readonly ended: boolean;
  /** The reader's action the scene waits for, or null. */
  readonly waits: "click" | "cut" | null;
  readonly sound: boolean;
}

export type Tunables = Record<string, Record<string, number>>;

/** Preview page interface, reached through the same-origin frame's `window.scenes`. */
export interface FrameApi {
  analyze(files: Files): Analysis;
  /** Loads an entry and lands at the start of a step; play resumes unless paused. */
  seek(files: Files, entry: string, step: number): Promise<void>;
  setPlaying(on: boolean): void;
  /** Answers an awaited click, as Enter does in the game. */
  next(): void;
  /** Ends the entry, as Escape does in the game. */
  skip(): void;
  setSpeed(rate: number): void;
  /** Takes each awaited click or cut by itself after a reading delay. */
  setAuto(on: boolean): void;
  /** Sends Escape to the tool instead of skipping the entry. */
  setEscape(capture: boolean): void;
  setTheme(dark: boolean): void;
  setSound(on: boolean): void;
  tunables(): Tunables;
  tune(object: string, key: string, value: number): void;
  status(): Status;
  listen(fn: (s: Status) => void, key: (code: string, shift: boolean) => void): void;
}
