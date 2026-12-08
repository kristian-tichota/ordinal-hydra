import Decimal from "break_eternity.js";
import { type Strength, cmpStrength, strengthHtml } from "./battle";
import { OmegaNum, arrowIncrease, topArrow } from "./hyper";
import { numText } from "./magnitude";
import { OMEGA, cmp, finiteValue, isZero, nat, type Ord } from "./ordinal";

/** A count drawn as powers of ten: a tower, a chain of towers, Knuth arrows, or Graham-like layers. */
export type TowerShape =
  | { kind: "tower"; tens: number; top: number }
  | { kind: "chain"; towers: number; tens: number; top: number }
  | { kind: "arrows"; arrows: number; arg: number }
  | { kind: "layers"; layers: number; arrows: number; arg: number };

const LITERAL_TENS = 3;
const LITERAL_TOWERS = 3;
const STEP_LIMIT = 1e10;

/** Returns the picture of a count, or null when plain text shows it. */
export function towerShape(s: Strength): TowerShape | null {
  if (s.kind === "num") return s.mag.isFinite() && s.mag.layer >= 2 ? { kind: "tower", tens: s.mag.layer, top: s.mag.mag } : null;
  if (s.kind !== "fgh" || !s.arg.isFinite()) return null;
  const [lead] = s.index;
  const layers = s.index.length !== 1 ? 0 : isSuccOmega(lead.exp) && lead.coef === 1 ? s.arg.toNumber() : cmp(lead.exp, OMEGA) === 0 ? lead.coef : 0;
  if (layers > 0) return layered(layers, s.arg.toNumber());
  const value = hardyValue(s.index, s.arg);
  if (!value) return null;
  const a = value.array;
  const t = topArrow(value);
  if (t <= 1) return (a[1] ?? 0) >= 2 ? { kind: "tower", tens: a[1], top: a[0] } : null;
  if (t === 2) return { kind: "chain", towers: a[2] + 1, tens: a[1] ?? 0, top: a[0] };
  return { kind: "arrows", arrows: t + 1, arg: a[t] + 2 };
}

const STAGES = ["counter", "tower", "chain", "arrows", "layers"];

function size(p: TowerShape): number {
  return p.kind === "tower" ? p.tens : p.kind === "chain" ? p.towers : p.kind === "arrows" ? p.arrows : p.layers;
}

/** Whether count s has reached a stage: a counter value, or a picture of a stage at or past a size. */
export function reaches(s: Strength, stage: string, at: number): boolean {
  if (stage === "counter") return cmpStrength(s, { kind: "num", mag: new Decimal(at) }) >= 0;
  const p = towerShape(s);
  const by = p ? STAGES.indexOf(p.kind) - STAGES.indexOf(stage) : -1;
  return by > 0 || (by === 0 && size(p!) >= at);
}

/** Returns H_(ω^ω·layers)(n) drawn as layers of arrows over one copy of ω^ω, opened at n. */
function layered(layers: number, n: number): TowerShape | null {
  if (!Number.isSafeInteger(n) || n < 3) return null;
  const bottom = towerShape({ kind: "fgh", index: [{ exp: nat(n - 1), coef: n }], arg: new Decimal(n), approx: true });
  if (bottom?.kind !== "arrows") return null;
  return layers === 1 ? bottom : { kind: "layers", layers, arrows: bottom.arrows, arg: bottom.arg };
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
const INNER = `<span class="tw-rb tw-in"><i></i><i></i><i></i><i></i></span>`;
const UNDER = `<span class="tw-ub"><i></i><i></i><i></i><i></i></span>`;
/** Scale per receding step of a tower, chain, arrow run, and layer stack; opacity per step. */
const LEVEL = 0.72;
const TOWER = 0.64;
const ARROW = 0.8;
const LAYER = 0.64;
const FADE = 0.86;
/** Steps drawn of an endless run, and towers of a chain that keep braces. */
const DEPTH = 24;
const BRACED = 5;
const EXPONENT = `font-size:${LEVEL}em;opacity:${FADE};vertical-align:0.75em`;

/** Returns the style of the k-th step of a run receding by scale. */
function far(k: number, scale: number): string {
  return `font-size:${(scale ** k).toFixed(4)}em;opacity:${(FADE ** k).toFixed(3)}`;
}

/** Returns a tower of tens, each exponent smaller and fainter, topped by top within DEPTH. */
function stair(count: number, top: string): string {
  const shown = Math.min(count, DEPTH);
  let html = count > DEPTH ? "" : top;
  for (let i = shown - 1; i >= 0; i--) html = html ? `10<sup style="${EXPONENT}">${html}</sup>` : "10";
  return `<span class="tw-x">${html}</span>`;
}

function label(n: number, unit: string): string {
  return `<span class="tw-n">${numText(n)} ${unit}</span>`;
}

/** Returns n arrows, each smaller and fainter, receding out of sight past DEPTH. */
function arrowRun(n: number): string {
  let html = "";
  for (let i = 0; i < Math.min(n, DEPTH); i++) html += `<span style="${far(i, ARROW)}">↑</span>`;
  return `<span class="tw-run">${html}</span>`;
}

/** Returns base, arrows, and argument with a brace under the arrows and an optional caption below it. */
function arrowLine(base: string, arrows: string, arg: string, caption: string): string {
  const tail = caption ? `<span></span><span></span>${caption}` : "";
  return `<span class="tw-arrows"><span>${base}</span>${arrows}<span>${arg}</span><span></span>${UNDER}${tail}</span>`;
}

const NEAR = `<span class="tw-near">≈</span>`;
const POWER_FROM = 2 ** 20;
/** Arrows that a count climbs to on its way from one line of arrows to two layers, and the share where the layers show. */
const CLIMB_ARROWS = 1e6;
const LAYER_FROM = 0.96;

/** Returns an exact power of two from 2²⁰ on as 2 with its exponent, else null. */
function power(x: Decimal): string | null {
  if (x.lt(POWER_FROM) || x.layer > 1) return null;
  const k = Math.round(x.log2().toNumber());
  return Math.abs(x.log2().toNumber() - k) < 1e-9 && k < 1024 ? `2<sup>${k}</sup>` : null;
}

/** Returns the count as a picture of powers of ten where one fits, else as its usual text. */
export function towerHtml(s: Strength): string {
  const shape = towerShape(s);
  if (!shape) return (s.kind === "num" && power(s.mag)) || strengthHtml(s);
  return shapeHtml(shape, s.kind !== "num");
}

/** Returns an interpolated counter picture at share p in [0, 1] between two solo strengths, or null. */
export function towerStepHtml(from: Strength, to: Strength, p: number): string | null {
  const u = p <= 0 ? 0 : p >= 1 ? 1 : p;
  if (u <= 0) return towerHtml(from);
  if (u >= 1) return towerHtml(to);
  const toShape = towerShape(to);
  const fromShape = towerShape(from);
  if (!toShape) {
    if (from.kind !== "num" || to.kind !== "num" || !from.mag.isFinite() || !to.mag.isFinite()) return null;
    if (from.mag.layer === 0 && to.mag.layer === 0 && to.mag.mag <= 1e6) {
      return numText(Math.round(from.mag.mag + (to.mag.mag - from.mag.mag) * u));
    }
    if (from.mag.layer <= 1 && to.mag.layer <= 1) {
      const a = from.mag.log2().toNumber();
      const b = to.mag.log2().toNumber();
      if (Number.isFinite(a) && Number.isFinite(b) && b > a + 1) {
        return towerHtml({ kind: "num", mag: Decimal.pow(2, Math.round(a + (b - a) * u)) });
      }
    }
    return null;
  }
  if (toShape.kind === "tower") {
    const a = fromShape?.kind === "tower" ? fromShape.tens : 1;
    if (toShape.tens <= a) return null;
    const tens = Math.round(a + (toShape.tens - a) * u);
    return tens < 2 ? towerHtml(from) : shapeHtml({ kind: "tower", tens, top: toShape.top }, to.kind !== "num");
  }
  if (toShape.kind === "chain") {
    const a = fromShape?.kind === "chain" ? fromShape.towers : 1;
    if (toShape.towers <= a) return null;
    const towers = Math.round(a + (toShape.towers - a) * u);
    return towers < 2 ? towerHtml(from) : shapeHtml({ kind: "chain", towers, tens: toShape.tens, top: toShape.top }, true);
  }
  if (toShape.kind === "arrows" && toShape.arg > 4) {
    const same = fromShape?.kind === "arrows" && fromShape.arrows === toShape.arrows;
    const a = same ? fromShape.arg : 3;
    if (toShape.arg <= a) return null;
    if (u < 0.06) return towerHtml(from);
    const arg = Math.round(a + (toShape.arg - a) * u);
    return shapeHtml({ kind: "arrows", arrows: toShape.arrows, arg }, true);
  }
  if (toShape.kind === "layers" && toShape.layers === 2 && fromShape?.kind === "arrows") {
    if (u < 0.06) return towerHtml(from);
    if (u >= LAYER_FROM) return towerHtml(to);
    const arrows = Math.round(fromShape.arrows * (CLIMB_ARROWS / fromShape.arrows) ** ((u - 0.06) / (LAYER_FROM - 0.06)));
    return shapeHtml({ kind: "arrows", arrows: Math.max(fromShape.arrows + 1, arrows), arg: 3 }, true);
  }
  return null;
}

/** Returns a tower top rounded to a whole number, and whether rounding moved it. */
function topText(top: number): [string, boolean] {
  const r = Math.round(top);
  return [numText(r, true), Math.abs(r - top) > 1e-9];
}

function shapeHtml(p: TowerShape, approx: boolean): string {
  if (p.kind === "tower") {
    const [top, moved] = topText(p.top);
    const near = approx || moved ? NEAR : "";
    if (p.tens <= LITERAL_TENS) return near + stair(p.tens, top);
    return `<span class="tw">${near}${stair(p.tens, top)}${RIGHT}${label(p.tens, "tens")}</span>`;
  }
  const near = approx ? NEAR : "";
  if (p.kind === "chain") {
    const shown = Math.min(p.towers, DEPTH);
    const parts: string[] = [];
    for (let i = 0; i < shown; i++) {
      const last = i === p.towers - 1;
      const tower = last ? stair(p.tens, topText(p.top)[0]) : stair(Infinity, "");
      parts.push(`<span class="tw-far" style="${far(i, TOWER)}">${tower}${last || i >= BRACED ? "" : INNER}</span>`);
    }
    const seen = p.towers <= LITERAL_TOWERS ? `${RIGHT}${label(p.tens, "tens")}` : "";
    return `<span class="tw-chain"><span class="tw-row">${near}${parts.join("")}</span>${seen}${UNDER}${label(p.towers, "towers")}</span>`;
  }
  if (p.kind === "arrows") return arrowLine(`${near}10`, arrowRun(p.arrows), numText(p.arg), label(p.arrows, "arrows"));
  const lines: string[] = [];
  for (let i = Math.min(p.layers, DEPTH) - 1; i >= 1; i--) lines.push(`<span class="tw-far" style="${far(i, LAYER)}">${arrowLine("10", arrowRun(Infinity), "3", "")}</span>`);
  const bottom = arrowLine(`${near}10`, arrowRun(p.arrows), numText(p.arg), label(p.arrows, "arrows"));
  return `<span class="tw-layers"><span class="tw-stack">${lines.join("")}${bottom}</span>${RIGHT}${label(p.layers, "layers")}</span>`;
}
