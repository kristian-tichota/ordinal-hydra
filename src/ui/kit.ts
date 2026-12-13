import type { State } from "../game/state";
import { bindHtml, button, h, put, replay, setClass, setHtmlOf, setOff, setShown, setText, setTitle } from "./dom";
import type { Guarded } from "./confirm";
import { type Amount, challengeProse, fmt, prose } from "./format";

export { liveTip } from "./popover";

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

export interface Card {
  el: HTMLElement;
  side: HTMLElement;
}

export interface Upgrade {
  el: HTMLButtonElement;
  cost: HTMLElement;
  level: HTMLElement;
}

/** Appends a section whose heading holds a title, a value, an optional control, and an optional hover. */
export function section(parent: HTMLElement, title: string, extra?: HTMLElement, hint = ""): Section {
  const box = h("div", "sec");
  const head = h("h3");
  if (hint) setTitle(head, hint);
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

/** Prefixes a line's name with a glyph. */
export function glyphed(l: Line, icon: string): Line {
  l.label.insertAdjacentHTML("afterbegin", icon);
  return l;
}

/** Dims a line's value, for rates and fixed notes. */
export function faint(l: Line): Line {
  l.value.classList.add("faint");
  return l;
}

/** Splits a line's value into a bold amount and a faint rate. */
export function amountRate(l: Line): [HTMLElement, HTMLElement] {
  return [l.value.appendChild(h("b")), l.value.appendChild(h("span", "faint rate"))];
}

/** Appends a card whose title row holds a name and a side value. */
export function card(parent: HTMLElement, titleHtml: string, cls = ""): Card {
  const el = h("div", cls ? `card ${cls}` : "card");
  const title = h("div", "title");
  const name = h("span");
  name.innerHTML = titleHtml;
  const side = h("span", "side");
  put(title, name, side);
  el.append(title);
  parent.append(el);
  return { el, side };
}

export interface ChallengeRow {
  el: HTMLElement;
  done: HTMLElement;
  value: HTMLElement;
  goal: HTMLElement;
  rules: HTMLElement;
}

export const rulesHtml = (rule: string): string => rule.split(" · ").map((r) => `<span>${challengeProse(r)}</span>`).join(" ");

/** Appends a Challenge row: glyph, completions, reward, goal, and entry over the rules. */
export function challengeRow(parent: HTMLElement, idHtml: string, rule: string, reward: string, entry: Guarded, hint = ""): ChallengeRow {
  const el = h("div", "chal");
  const id = h("span", "chal-id");
  id.innerHTML = idHtml;
  const done = h("span", "chal-done");
  const gain = h("span", reward ? "chal-gain" : "chal-gain chal-plain");
  if (hint) setTitle(gain, hint);
  bindHtml(gain.appendChild(h("span")), () => (reward ? `${challengeProse(reward)}&nbsp;` : rulesHtml(rule)));
  const value = gain.appendChild(h("b"));
  const goal = h("span", "chal-goal");
  entry.el.dataset["mood"] = "fight";
  put(el, id, done, gain, goal, entry.el);
  const rules = reward ? el.appendChild(h("div", "chal-rules")) : gain;
  if (reward) bindHtml(rules, () => rulesHtml(rule));
  parent.append(el);
  return { el, done, value, goal, rules };
}

/** Appends a grid of equal columns for upgrade buttons. */
export function grid(parent: HTMLElement, columns: number): HTMLElement {
  const el = h("div", "grid");
  el.style.setProperty("--cols", String(columns));
  parent.append(el);
  return el;
}

/** Appends an upgrade button: its effect line, a price, and a hidden level badge. */
export function upgrade(parent: HTMLElement, effect: string, act: (() => void) | HTMLButtonElement, price?: () => string): Upgrade {
  const el = typeof act === "function" ? button("", act) : act;
  el.classList.add("up");
  const text = h("span");
  bindHtml(text, () => prose(effect));
  const cost = h("b");
  if (price) bindHtml(cost, price);
  const level = h("span", "lv");
  level.hidden = true;
  put(el, text, cost, level);
  parent.append(el);
  return { el, cost, level };
}

/** Adds a live effect line above an upgrade's price. */
export function effectLine(u: Upgrade): HTMLElement {
  return u.el.insertBefore(h("span", "now"), u.cost);
}

/** Marks an upgrade as permanently unavailable. */
export function lock(u: Upgrade): void {
  u.el.classList.add("locked");
  bindHtml(u.cost, () => "—");
}

const shownOnce = new WeakSet<HTMLElement>();

/** Shows an upgrade as bought, flashing live purchases, and enables it while affordable. */
export function setUpgrade(u: Upgrade, can: boolean, bought: boolean): void {
  if (bought && shownOnce.has(u.el) && !u.el.classList.contains("bought")) replay(u.el, "got");
  shownOnce.add(u.el);
  setClass(u.el, "bought", bought);
  setOff(u.el, !can);
}

/** Shows a repeatable upgrade's level once it is bought. */
export function setLevel(u: Upgrade, n: Amount): void {
  const bought = typeof n === "number" ? n > 0 : n.sign > 0 && (!("array" in n) || n.array.length > 1 || n.array[0] > 0);
  setShown(u.level, bought);
  if (bought) setHtmlOf(u.level, n, fmt);
}

/** Creates an On or Off switch that exposes its state. */
export function toggle(act: () => void, hint = ""): HTMLButtonElement {
  const b = button("Off", act, "toggle", hint);
  b.setAttribute("aria-pressed", "false");
  return b;
}

/** Shows a switch as On or Off. */
export function setToggle(b: HTMLButtonElement, on: boolean): void {
  const pressed = on ? "true" : "false";
  if (b.getAttribute("aria-pressed") !== pressed) b.setAttribute("aria-pressed", pressed);
  setText(b, on ? "On" : "Off");
}

/** Marks a selectable button as chosen. */
export function setPicked(b: HTMLButtonElement, on: boolean): void {
  if ((b.getAttribute("aria-pressed") === "true") === on) return;
  b.setAttribute("aria-pressed", on ? "true" : "false");
}

/** Creates a whole-number input that reports committed values. */
export function numberInput(min: number, max: number, onChange: (value: number) => void, label = ""): HTMLInputElement {
  const input = h("input");
  input.type = "number";
  input.min = String(min);
  if (Number.isFinite(max)) input.max = String(max);
  input.step = "1";
  if (label) input.setAttribute("aria-label", label);
  input.addEventListener("change", () => {
    if (Number.isFinite(input.valueAsNumber)) onChange(input.valueAsNumber);
  });
  return input;
}

/** Appends a row of empty tags. */
export function tags(parent: HTMLElement, count: number): HTMLSpanElement[] {
  const box = h("div", "tags");
  const items = Array.from({ length: count }, () => box.appendChild(h("span", "tag")));
  parent.append(box);
  return items;
}
