import type Decimal from "break_eternity.js";
import { type Strength, strengthHtml } from "./battle";
import { OmegaNum, arrowIncrease, topArrow } from "./hyper";
import { numText } from "./magnitude";
import { finiteValue, isZero, type Ord } from "./ordinal";

/** A count drawn as powers of ten: a tower, a chain of towers, Knuth arrows, or Graham-like layers. */
export type TowerShape =
  | { kind: "tower"; tens: number; top: number }
  | { kind: "chain"; towers: number; tens: number; top: number }
  | { kind: "arrows"; arrows: number; arg: number }
  | { kind: "layers"; layers: number; arrows: number };

const LITERAL_TENS = 3;
const LITERAL_TOWERS = 3;
const LITERAL_ARROWS = 4;
const STEP_LIMIT = 1e10;

/** Returns the picture of a count, or null when plain text shows it. */
export function towerShape(s: Strength): TowerShape | null {
  if (s.kind === "num") return s.mag.isFinite() && s.mag.layer >= 2 ? { kind: "tower", tens: s.mag.layer, top: s.mag.mag } : null;
  if (s.kind !== "fgh" || !s.arg.isFinite()) return null;
  const [lead] = s.index;
  if (s.index.length === 1 && lead.coef === 1 && isSuccOmega(lead.exp)) {
    const n = s.arg.toNumber();
    return Number.isSafeInteger(n) ? { kind: "layers", layers: n, arrows: n - 1 } : null;
  }
  const value = hardyValue(s.index, s.arg);
  if (!value) return null;
  const a = value.array;
  const t = topArrow(value);
  if (t <= 1) return (a[1] ?? 0) >= 2 ? { kind: "tower", tens: a[1], top: a[0] } : null;
  if (t === 2) return { kind: "chain", towers: a[2] + 1, tens: a[1] ?? 0, top: a[0] };
  return { kind: "arrows", arrows: t + 1, arg: a[t] + 2 };
}

/** Whether an ordinal is ω + 1. */
function isSuccOmega(a: Ord): boolean {
  return a.length === 2 && finiteValue(a[0].exp) === 1 && a[0].coef === 1 && isZero(a[1].exp) && a[1].coef === 1;
}

/** Estimates H_index(arg) term by term, H_ω^k(y) as 10↑^(k−1) y from k = 3; null past finite exponents. */
function hardyValue(index: Ord, arg: Decimal): OmegaNum | null {
  let y = arg.layer === 0 ? new OmegaNum(arg.mag) : OmegaNum.fromArray([arg.mag, arg.layer]);
  for (let i = index.length - 1; i >= 0; i--) {
    const k = finiteValue(index[i].exp);
    const c = index[i].coef;
    if (k === null) return null;
    if (k === 0) y = y.add(c);
    else if (k === 1) y = y.mul(OmegaNum.pow(2, c));
    else if (k === 2 && y.lt(STEP_LIMIT) && c < 64) for (let j = 0; j < c; j++) y = OmegaNum.pow(2, y).mul(y);
    else y = arrowIncrease(y, k - 1, new OmegaNum(c));
  }
  return y;
}

const RIGHT = `<span class="tw-rb"><i></i><i></i><i></i><i></i></span>`;
const UNDER = `<span class="tw-ub"><i></i><i></i><i></i><i></i></span>`;

/** Returns a staircase of tens under the given top, shortened by an ellipsis past three tens. */
function stair(count: number, top: string): string {
  const rungs = count <= LITERAL_TENS ? Array<string>(count).fill("10") : ["10", "10", "⋰", "10"];
  let html = top;
  for (let i = rungs.length - 1; i >= 0; i--) html = html ? `${rungs[i]}<sup>${html}</sup>` : rungs[i];
  return `<span class="tw-x">${html}</span>`;
}

function label(n: number, unit: string): string {
  return `<span class="tw-n">${numText(n)} ${unit}</span>`;
}

function arrowRun(n: number): string {
  return n <= LITERAL_ARROWS ? "↑".repeat(n) : "↑↑…↑";
}

/** Returns base, arrows, and argument with a brace under the arrows and an optional caption below it. */
function arrowLine(base: string, arrows: string, arg: string, caption: string): string {
  const tail = caption ? `<span></span><span></span>${caption}` : "";
  return `<span class="tw-arrows"><span>${base}</span><span>${arrows}</span><span>${arg}</span><span></span>${UNDER}${tail}</span>`;
}

/** Returns the count as a picture of powers of ten where one fits, else as its usual text. */
export function towerHtml(s: Strength): string {
  const shape = towerShape(s);
  if (!shape) return strengthHtml(s);
  return shapeHtml(shape, s.kind === "num" ? "" : `<span class="tw-near">≈</span>`);
}

function shapeHtml(p: TowerShape, near: string): string {
  if (p.kind === "tower") {
    const top = numText(p.top, true);
    if (p.tens <= LITERAL_TENS) return near + stair(p.tens, top);
    return `<span class="tw">${near}${stair(p.tens, top)}${RIGHT}${label(p.tens, "tens")}</span>`;
  }
  if (p.kind === "chain") {
    const plain = stair(LITERAL_TENS + 1, "");
    const parts = Array<string>(Math.min(p.towers, LITERAL_TOWERS) - 1).fill(plain);
    if (p.towers > LITERAL_TOWERS) parts.push(`<span class="tw-dots">⋯</span>`);
    parts.push(stair(p.tens, numText(p.top, true)));
    return `<span class="tw-chain"><span class="tw-row">${near}${parts.join(RIGHT)}</span>${RIGHT}${label(p.tens, "tens")}${UNDER}${label(p.towers, "towers")}</span>`;
  }
  if (p.kind === "arrows") {
    if (p.arrows <= LITERAL_ARROWS) return `${near}10${arrowRun(p.arrows)}${numText(p.arg)}`;
    return arrowLine(`${near}10`, arrowRun(p.arrows), numText(p.arg), label(p.arrows, "arrows"));
  }
  const line = arrowLine("10", arrowRun(LITERAL_ARROWS + 1), "10", "");
  const bottom = arrowLine("10", arrowRun(LITERAL_ARROWS + 1), "10", label(p.arrows, "arrows"));
  return `<span class="tw-layers">${near}<span class="tw-stack">${line}${line}<span class="tw-dots">⋮</span>${bottom}</span>${RIGHT}${label(p.layers, "layers")}</span>`;
}
