import type { State } from "../game/state";
import { h, put, setClass, setText } from "./dom";

/** A block of interface that refreshes from the state. */
export interface View {
  readonly root: HTMLElement;
  update(s: State): void;
}

export interface Section {
  box: HTMLElement;
  value: HTMLElement;
}

export interface Line {
  el: HTMLElement;
  label: HTMLElement;
  value: HTMLElement;
}

export interface Tags {
  box: HTMLElement;
  items: HTMLSpanElement[];
}

/** Appends a section whose heading holds a title, a value, and an optional control. */
export function section(parent: HTMLElement, title: string, extra?: HTMLElement): Section {
  const box = h("div", "sec");
  const head = h("h3");
  const value = h("span", "val");
  put(head, h("span", "", title), value);
  if (extra) head.append(extra);
  box.append(head);
  parent.append(box);
  return { box, value };
}

/** Appends a row with a name, a growing value, and its actions. */
export function line(parent: HTMLElement, name: string, ...actions: HTMLButtonElement[]): Line {
  const el = h("div", "row");
  const label = h("span", "name", name);
  const value = h("span", "grow");
  put(el, label, value, ...actions);
  parent.append(el);
  return { el, label, value };
}

/** Creates a whole-number input that reports committed values. */
export function numberInput(min: number, max: number, onChange: (value: number) => void): HTMLInputElement {
  const input = h("input");
  input.type = "number";
  input.min = String(min);
  if (Number.isFinite(max)) input.max = String(max);
  input.step = "1";
  input.addEventListener("change", () => {
    if (Number.isFinite(input.valueAsNumber)) onChange(input.valueAsNumber);
  });
  return input;
}

/** Appends a row of empty tags. */
export function tags(parent: HTMLElement, count: number): Tags {
  const box = h("div", "tags");
  const items = Array.from({ length: count }, () => box.appendChild(h("span", "tag")));
  parent.append(box);
  return { box, items };
}

/** Shows an On or Off switch. */
export function setToggle(b: HTMLButtonElement, on: boolean): void {
  setText(b, on ? "On" : "Off");
  setClass(b, "off", !on);
}
