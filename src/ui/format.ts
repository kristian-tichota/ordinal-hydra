import Decimal from "break_eternity.js";
import { CHALLENGE_GLYPHS, CORE, CURRENCY_GLYPHS, type CurrencyId, EMBLEM_GLYPHS, type EmblemId, type Glyph, MARK_GLYPHS, OMEGA_CHALLENGE_GLYPHS, type OpponentSpec, PRIZE_NAMES, type Prize, TAB_GLYPHS, type TabGlyphId, type TierGoal, opponentSigns } from "../config";
import { OmegaNum, hugeText, hugeToDecimal, topArrow } from "../math/hyper";
import { bigText, log10Of, mantissaText, numText, shownExponent } from "../math/magnitude";
import { fromInt, parseOrd, toHtml } from "../math/ordinal";
import { BHO, psiHtml } from "../math/psi";
import { RESET, type Reset } from "../game/tree";
import { mathText } from "./tex";

/** Names of the resets, by depth. */
export const RESET_NAME: Record<Reset, string> = { [RESET.shift]: "Factor Shift", [RESET.boost]: "Factor Boost", [RESET.collapse]: "Collapse", [RESET.verse]: "Incrementyverse ordinal" };

export type Amount = number | Decimal | OmegaNum;

/** Renders a glyph as inline SVG with the given classes. */
export function glyphSvg(glyph: Glyph, cls: string): string {
  const paths = glyph.parts.map(([width, d]) => (width === 0 ? `<path d="${d}"/>` : `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}"/>`)).join("");
  return `<svg class="${cls}" viewBox="0 0 ${glyph.size} ${glyph.size}" fill="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

const CURRENCY = Object.fromEntries(Object.entries(CURRENCY_GLYPHS).map(([id, glyph]) => [id, glyphSvg(glyph, "g cur")])) as Record<CurrencyId, string>;

export const TAB_ICON = Object.fromEntries(Object.entries(TAB_GLYPHS).map(([id, glyph]) => [id, glyphSvg(glyph, "g tab-g")])) as Record<TabGlyphId, string>;

const CHALLENGE_ICONS = CHALLENGE_GLYPHS.map((glyph) => glyphSvg(glyph, "g chal-g"));
const OMEGA_ICONS = OMEGA_CHALLENGE_GLYPHS.map((glyph) => glyphSvg(glyph, "g chal-g"));

export const ICON = {
  ...CURRENCY,
  check: glyphSvg(MARK_GLYPHS.check, "g"),
  perk: glyphSvg(MARK_GLYPHS.perk, "g"),
  play: glyphSvg(MARK_GLYPHS.play, "g"),
  soundOn: glyphSvg(MARK_GLYPHS.soundOn, "g"),
  soundOff: glyphSvg(MARK_GLYPHS.soundOff, "g"),
  pin: glyphSvg(MARK_GLYPHS.pin, "g pin-g"),
  clock: glyphSvg(MARK_GLYPHS.clock, "g"),
  shape: glyphSvg(MARK_GLYPHS.shape, "g"),
  portal: glyphSvg(MARK_GLYPHS.portal, "g"),
  dual: glyphSvg(MARK_GLYPHS.dual, "g"),
  auto: glyphSvg(MARK_GLYPHS.auto, "g tab-g"),
  journal: glyphSvg(MARK_GLYPHS.journal, "g tab-g"),
  limit: `<i class="limit">${glyphSvg(EMBLEM_GLYPHS.limit, "")}</i>`,
  gear: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="3.6" stroke-dasharray="3.22 3.22"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>',
} as const;

/** Renders the sign of a rule. */
export const emblemSvg = (id: EmblemId, cls: string): string => glyphSvg(EMBLEM_GLYPHS[id], cls);

/** Renders an opponent's rule signs as tokens of class cls: one, or side by side for a combined opponent. */
export const foeTokens = (spec: OpponentSpec, cls = "tok"): string =>
  opponentSigns(spec)
    .map((id) => `<i class="${cls}">${emblemSvg(id, "")}</i>`)
    .join("");

/** Renders the abstract ink icon of Challenge c, counting from one. */
export const challengeSvg = (c: number): string => CHALLENGE_ICONS[c - 1] ?? "";

/** Renders the abstract ink icon of Omega Challenge n, counting from one. */
export const omegaChallengeSvg = (n: number): string => OMEGA_ICONS[n - 1] ?? "";

/** Formats a number, Decimal, or OmegaNum as html. */
export function fmt(x: Amount): string {
  if (typeof x === "number") return numText(x, true);
  return x instanceof OmegaNum ? hugeText(x, true) : bigText(x, true);
}

/** Formats a count met behind the check glyph. */
export const checkHtml = (n: number): string => `${ICON.check}${fmt(n)}`;

const SHORT_FROM = 1e6;
const SHORT_UNTIL = 1e300;
const SHORT_POWER_UNTIL = 1e6;

/** Formats a cost for a narrow cell: scientific from a million, bare powers of ten. */
export function shortHtml(x: Amount): string {
  if (x instanceof OmegaNum) return topArrow(x) <= 1 ? shortHtml(hugeToDecimal(x)) : fmt(x);
  if (typeof x !== "number") {
    if (x.lt(SHORT_UNTIL)) return shortHtml(x.toNumber());
    const lg = log10Of(x);
    return lg < SHORT_POWER_UNTIL && Math.abs(lg - Math.round(lg)) < 1e-9 ? `10<sup>${Math.round(lg)}</sup>` : fmt(x);
  }
  if (x < SHORT_FROM || !Number.isFinite(x)) return fmt(x);
  const raw = Math.floor(Math.log10(x) + 1e-12);
  if (x / 10 ** raw === 1) return `10<sup>${raw}</sup>`;
  const e = shownExponent(raw);
  const mantissa = x / 10 ** e;
  return mantissa === 1 ? `10<sup>${e}</sup>` : mantissaText(mantissa, e, true, true);
}

const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const superscript = (digits: string): string => [...digits].map((c) => (c >= "0" && c <= "9" ? SUPER[Number(c)] : c === "-" ? "⁻" : c)).join("");

export function shortText(x: Amount): string {
  if (typeof x === "number" && x !== 0 && Math.abs(x) < 1) {
    return Math.abs(x) < 0.01 ? x.toExponential(2) : String(Number(x.toPrecision(4)));
  }
  const html = shortHtml(x);
  if (html.includes("<sup>10<sup>")) return html.replace(/<sup>/g, "^(").replace(/<\/sup>/g, ")");
  return html.replace(/<sup>(-?\d+)<\/sup>/g, (_, e: string) => superscript(e));
}

const PSI_BASE = 3;
const ORDINAL_TERMS = 3;

/** Formats a stored ordinal in base b: Cantor normal form, ψ marks, or BHO multiples. */
export function ordinalHtml(x: number, b: number): string {
  if (!Number.isFinite(x)) return "—";
  if (b > PSI_BASE || x < CORE.psiModeOrd) return toHtml(fromInt(x, b), ORDINAL_TERMS);
  return psiOpHtml(x);
}

/** Formats OP past the ψ threshold as a ψ mark or a BHO multiple; slots past depth read "…". */
export function psiOpHtml(x: number, depth = Infinity): string {
  return x > BHO * (1 + 1e-9) ? `BHO ×${fmt(x / BHO)}` : psiHtml(x, depth);
}

/** Escapes text for use inside HTML markup. */
export const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Escapes plain message text and raises its caret exponents. */
export const messageHtml = (text: string): string => escapeHtml(text).replace(/×10\^(-?\d+)/g, "×10<sup>$1</sup>");
const challengeRef = (c: string): string => `<span class="chal-ref">${challengeSvg(Number(c))}${c}</span>`;
const plainProse = (text: string): string => escapeHtml(keepFormulas(text)).replace(/ · /g, "\u00a0· ").replace(/ → /g, "\u00a0→\u00a0");
const plainChallenge = (text: string): string =>
  escapeHtml(keepFormulas(text))
    .replace(/Challenges (\d)–(\d)/g, (_, a: string, b: string) => `${challengeRef(a)}–${challengeRef(b)}`)
    .replace(/Challenge (\d)/g, (_, c: string) => challengeRef(c));

/** Escapes text for html and typesets its math in TeX. */
export const prose = (text: string): string => mathText(text, plainProse, shortHtml);

/** Joins the words inside parentheses with no-break spaces. */
function keepFormulas(text: string): string {
  let depth = 0;
  let out = "";
  for (const c of text) {
    if (c === "(") depth++;
    else if (c === ")") depth--;
    out += c === " " && depth > 0 ? "\u00a0" : c;
  }
  return out;
}

/** Renders Challenge text with its math in TeX and Challenges as glyphs. */
export const challengeProse = (text: string): string => mathText(text, plainChallenge, shortHtml);

/** Formats seconds as a short duration with one unit. */
export function duration(sec: number): string {
  if (!Number.isFinite(sec)) return "∞";
  if (sec < 90) return `${Math.ceil(sec)} s`;
  if (sec < 5400) return `${Math.round(sec / 60)} min`;
  if (sec < 172800) return `${(sec / 3600).toFixed(1)} h`;
  if (sec < 3.16e7) return `${(sec / 86400).toFixed(1)} d`;
  return `${fmt(sec / 3.156e7)} y`;
}

/** Formats a multiplier, with fixed decimals while it stays small. */
export function times(x: number, digits = -1): string {
  return digits >= 0 && x < SHORT_FROM ? `×${x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}` : `×${shortHtml(x)}`;
}

/** Returns a formatter that prefixes a short amount with a currency icon. */
const priced =
  (icon: string) =>
  (x: Amount): string =>
    icon + shortHtml(x);

export const opCost = priced(ICON.op);
export const boosterCost = priced(ICON.boosters);
export const incrementyCost = priced(ICON.incrementy);
export const fnCost = priced(ICON.functions);
export const omegaCost = priced(ICON.alephOmega);
export const laurelCost = (n: number): string => ICON.laurels + n;
export const appleCost = (n: number): string => ICON.apples + n;
export const lemmaCost = (n: number): string => ICON.lemmas + n;

/** Formats an Arena goal compactly as HTML. */
export function goalHtml(goal: TierGoal): string {
  if (typeof goal === "number") return goal >= SHORT_FROM ? shortHtml(goal) : fmt(goal);
  if ("e" in goal) return `10<sup>${goal.e}</sup>`;
  if ("ee" in goal) return `10<sup>10<sup>${goal.ee}</sup></sup>`;
  if ("tower" in goal) return `10↑↑${goal.tower}`;
  return `f<sub>${toHtml(parseOrd(goal.fgh))}</sub>(10)`;
}

/** Names an amount of a side-game currency, as in "2 Shields". */
export const prizeText = (id: Prize, n: number): string => `${n} ${PRIZE_NAMES[id][n === 1 ? 0 : 1]}`;

/** Names the Shields and Trophies a duel won. */
export function rewardText(laurels: number, apples: number): string {
  const parts: string[] = [];
  if (laurels > 0) parts.push(`+${prizeText("laurels", laurels)}`);
  if (apples > 0) parts.push(`+${prizeText("apples", apples)}`);
  return parts.join(", ");
}

/** Shows the Shields and Trophies a duel won as glyphs. */
export function rewardHtml(laurels: number, apples: number): string {
  const parts: string[] = [];
  if (laurels > 0) parts.push(`+${laurelCost(laurels)}`);
  if (apples > 0) parts.push(`+${appleCost(apples)}`);
  return parts.join(" ");
}

export const challengeName = (c: number): string => `Challenge ${c}`;

/** Names the base whose OP cap is reached, for hovers. */
export const opCapText = (b: number): string => `OP cap in base ${b}`;
export const boldHtml = (x: Amount): string => `<b>${fmt(x)}</b>`;
export const powerHtml = (exponent: number): string => `10<sup>${fmt(exponent)}</sup>`;

const EXACT_DECREMENTY = 6;

export const DECREMENTY_HINT = `In Challenge 8, decrementy divides Tier 1 speed. Base growth of log₁₀(decrementy) per second = ${shortText(CORE.decrementyPerMs * 1000)} × (pending OP before multipliers)^0.2. Dark Upgrade 2 and Functions 22, 32 and 42 modify this rate.`;
/** Formats decrementy from its base-10 exponent: exact below a million, else a power of ten. */
export const decrementyText = (exponent: number): string => (exponent < EXACT_DECREMENTY ? fmt(10 ** exponent) : powerHtml(exponent));
/** Formats decrementy's growth from its exponent's rise per second, as a factor per second. */
export const decrementyRateHtml = (perSecond: number): string => `×${decrementyText(perSecond)}/s`;
export const speedHtml = (x: Amount): string => `${shortHtml(x)}/s`;
export const gainHtml = (x: Amount): string => `+${shortHtml(x)}/s`;
export const timesHtml = (x: number): string => times(x);

/** Formats a live multiplier with fixed decimals below 1,000, so its width holds steady. */
export const liveTimesHtml = (x: number): string => times(x, x < 1e3 ? 2 : 0);

/** Formats a live huge multiplier with two decimals up to 1,000. */
export const hugeTimesHtml = (x: OmegaNum): string => (x.lte(1e3) ? times(x.toNumber(), 2) : `×${shortHtml(x)}`);

const ROMAN: readonly [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

/** Writes n, up to a few dozen, as a Roman numeral. */
export function roman(n: number): string {
  let out = "";
  for (const [value, mark] of ROMAN) for (; n >= value; n -= value) out += mark;
  return out;
}
