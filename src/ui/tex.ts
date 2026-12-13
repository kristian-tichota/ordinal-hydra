import katex from "katex";
import "katex/dist/katex.min.css";

const SYMBOL: Readonly<Record<string, string>> = {
  ω: "\\omega ",
  Ω: "\\Omega ",
  ψ: "\\psi ",
  ε: "\\varepsilon ",
  Γ: "\\Gamma ",
  φ: "\\varphi ",
  ℵ: "\\aleph ",
  "×": "\\times ",
  "÷": "\\div ",
  "{": "\\{",
  "}": "\\}",
  "·": "\\cdot ",
  "↑": "{\\uparrow}",
  "≈": "\\approx ",
  "≥": "\\geq ",
  "≤": "\\leq ",
  "…": "\\cdots ",
  "→": "\\to ",
  "∞": "\\infty ",
  "−": "-",
  "%": "\\%",
  ",": "{,}\\,",
  ⁿ: "^{n}",
};
const WORDS: ReadonlySet<string> = new Set(["BHO", "max", "min", "log"]);
const READABLE = /^(?:<\/?su[bp]>|[A-Za-z0-9 +\-=().,ωΩψεΓφℵ×·↑≈≥≤…∞−→])*$/u;
const PART = /<(\/?)(sup|sub)>|[A-Za-z]{2,}|\d,(?=\d)|[ωΩψεΓφℵ×·↑≈≥≤…∞−→,]/gu;
const memo = new Map<string, string>();

function remember(key: string, out: string): string {
  if (memo.size > 1024) memo.clear();
  memo.set(key, out);
  return out;
}

/** Renders TeX source inline, or returns null when KaTeX rejects it. */
function render(src: string): string | null {
  try {
    return katex.renderToString(src, { throwOnError: true });
  } catch {
    return null;
  }
}

/** Converts ordinal or number HTML to TeX source, or null when it holds other markup or words. */
function sourceOf(html: string, floor: boolean): string | null {
  if (!READABLE.test(html)) return null;
  const script = floor ? "{\\scriptstyle " : "{";
  let ok = true;
  const src = html.replace(PART, (m, close: string | undefined, tag: string | undefined) => {
    if (tag) return close ? "}" : (tag === "sup" ? "^" : "_") + script;
    if (m.length === 2 && m[1] === ",") return `${m[0]}{,}`;
    if (m.length > 1) {
      if (!WORDS.has(m)) ok = false;
      return `\\mathrm{${m}}`;
    }
    return SYMBOL[m]!;
  });
  return ok ? src : null;
}

/** Typesets ordinal or number HTML as TeX; unreadable HTML passes through unchanged. */
export function texHtml(html: string, floor = true): string {
  const key = `${floor ? 1 : 0}${html}`;
  const known = memo.get(key);
  if (known !== undefined) return known;
  const src = sourceOf(html, floor);
  return remember(key, (src !== null && render(src)) || html);
}

/** Typesets TeX source inline; KaTeX's error text replaces source it rejects. */
export function tex(src: string): string {
  const key = `$${src}`;
  return memo.get(key) ?? remember(key, katex.renderToString(src, { throwOnError: false }));
}

const DECIMAL = String.raw`\d+(?:,\d{3})*(?:\.\d+)?`;
const NUM = String.raw`${DECIMAL}(?:e-?\d+)?`;
const TOKEN = new RegExp(String.raw`${NUM}|[A-Za-z]+(?: [A-Za-z]+)*|\S`, "gu");
const SCI = /e\d+$/;

/** Converts caret notation such as `ω^(ω^2·2)` or `0.5ⁿ` to TeX source, writing e-notation through num. */
function caretTex(text: string, num: (x: number) => string): string {
  const toks = text.match(TOKEN) ?? [];
  let i = 0;
  const word = (t: string): string => {
    if (t.includes("e-")) return t.replace(/e(-\d+)$/, "\\times 10^{$1}");
    if (/^\d/.test(t)) return SCI.test(t) ? (sourceOf(num(Number(t.replace(/,/g, ""))), true) ?? t) : t.replace(/,/g, "{,}");
    if (/^[A-Za-z]$/.test(t)) return t;
    if (/^[A-Za-z]/.test(t)) return WORDS.has(t) && t !== "BHO" ? `\\${t}` : `\\text{${t}}`;
    return SYMBOL[t] ?? t;
  };
  const group = (): string => {
    i++;
    const inner = seq(")");
    i++;
    return inner;
  };
  const power = (): string => {
    if (toks[i] === "(") return `^{\\scriptstyle ${group()}}`;
    let base = toks[i] === undefined ? "" : word(toks[i++]!);
    if (toks[i] === "^") {
      i++;
      base += power();
    }
    return `^{\\scriptstyle ${base}}`;
  };
  const seq = (end?: string): string => {
    let out = "";
    while (i < toks.length && toks[i] !== end) {
      const t = toks[i]!;
      if (t === "^") {
        i++;
        out += power();
      } else if (t === "(") out += `(${group()})`;
      else {
        i++;
        out += word(t);
      }
    }
    return out;
  };
  return seq();
}

const SUPERS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const digits = (s: string): string => [...s].map((c) => (c === "ⁿ" ? "n" : SUPERS.indexOf(c))).join("");
const POWER = String.raw`${DECIMAL}(?:\^\(10\^\(${DECIMAL}\)\)|\^${NUM}|[${SUPERS}ⁿ]+)`;
const SCALED = String.raw`(?:${DECIMAL}×)?${POWER}`;
const ARROWS = String.raw`10(?:↑{2,3}|\{\d+\})(?:\(${SCALED}\)|${SCALED}|${DECIMAL})`;
const AUTO = new RegExp(
  [
    String.raw`(?<![\p{L}\d])(?<aleph>ℵ[₀-₉ω]?)`,
    String.raw`(?<![\p{L}\d])(?<ord>[ωψΩε](?:[\p{L}\d^()·+]*[\p{L}\d)])?)`,
    String.raw`(?<![\p{L}\d.])(?<amount>[×÷+−]?(?:${ARROWS}|${SCALED}|${DECIMAL}e-\d+))(?<suffix>/s|%)?`,
    String.raw`(?<base>[^\s$]+) ?\^(?<exp>${NUM}|\([^()]*\))`,
    String.raw`(?<sbase>[^\s$⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)(?<sup>[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)`,
    String.raw`(?<![\p{L}\d)])(?<op>[×÷+−])(?<arg>${NUM}%?(?:/s)?|\([^()]*\))`,
    String.raw`(?<frac>[½⅓⅔¼¾])`,
    String.raw`(?<![\p{L}\d.])(?<sci>\d+(?:\.\d+)?e\d+)(?<per>/s)?(?![\p{L}\d])`,
    String.raw`(?<![\p{L}\d.,])(?<rate>${NUM})(?<unit>%|/s)(?![\p{L}\d])`,
  ].join("|"),
  "gu",
);
const TAIL = /^[,.;:!?]+/;
const SUBS = "₀₁₂₃₄₅₆₇₈₉";
const FRACS: Readonly<Record<string, string>> = { "½": "\\tfrac{1}{2}", "⅓": "\\tfrac{1}{3}", "⅔": "\\tfrac{2}{3}", "¼": "\\tfrac{1}{4}", "¾": "\\tfrac{3}{4}" };
const depth = (s: string): number => (s.match(/\(/g)?.length ?? 0) - (s.match(/\)/g)?.length ?? 0);

/** Typesets math found in plain text and formats the rest through plain. */
function autoMath(text: string, plain: (part: string) => string, num: (x: number) => string): string {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(AUTO)) {
    const g = m.groups!;
    let lead = "";
    let src: string;
    let end = m.index + m[0].length;
    if (g["amount"] !== undefined) {
      const amount = g["amount"].replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+/gu, (s) => "^" + digits(s));
      src = caretTex(amount, num) + (g["suffix"] === "/s" ? "/\\mathrm{s}" : g["suffix"] === "%" ? "\\%" : "");
    } else if (g["exp"] !== undefined) {
      lead = plain(g["base"]!);
      src = `{}^{${caretTex(g["exp"].replace(/^\((.*)\)$/, "$1"), num)}}`;
    } else if (g["sup"] !== undefined) {
      lead = plain(g["sbase"]!);
      src = `{}^{${digits(g["sup"])}}`;
    } else if (g["frac"] !== undefined) {
      src = FRACS[g["frac"]]!;
    } else if (g["aleph"] !== undefined) {
      const sub = g["aleph"].slice(1);
      src = `\\aleph${sub ? `_{${sub === "ω" ? "\\omega" : SUBS.indexOf(sub)}}` : ""}`;
    } else if (g["rate"] !== undefined) {
      src = `${caretTex(g["rate"], num)}${g["unit"] === "%" ? "\\%" : "/\\mathrm{s}"}`;
    } else if (g["op"] !== undefined) {
      const arg = g["arg"]!.replace(/\/s$/, "");
      src = `${SYMBOL[g["op"]] ?? g["op"]}${caretTex(arg, num)}${g["arg"]!.endsWith("/s") ? "/\\mathrm{s}" : ""}`;
    } else if (g["ord"] !== undefined) {
      let ord = g["ord"];
      while (depth(ord) < 0) {
        ord = ord.slice(0, -1);
        end--;
      }
      src = caretTex(ord, num);
    } else {
      const shown = num(Number(g["sci"]));
      if (!shown.includes("<")) {
        out += plain(text.slice(at, m.index)) + plain(shown + (g["per"] ?? ""));
        at = end;
        continue;
      }
      src = `${sourceOf(shown, true) ?? g["sci"]!}${g["per"] ? "/\\mathrm{s}" : ""}`;
    }
    const tail = TAIL.exec(text.slice(end))?.[0] ?? "";
    out += `${plain(text.slice(at, m.index))}<span class="tx-g">${lead}${tex(src)}${tail}</span>`;
    at = end + tail.length;
  }
  return out + plain(text.slice(at));
}

const INLINE = /\$([^$]+)\$([,.;:!?)]*)/g;

/** Renders `$…$` spans as TeX, finds the other math in the text, and formats the rest through plain. */
export function mathText(text: string, plain: (part: string) => string, num: (x: number) => string): string {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    out += `${autoMath(text.slice(at, m.index), plain, num)}<span class="tx-g">${tex(m[1]!)}${m[2]}</span>`;
    at = m.index + m[0].length;
  }
  return out + autoMath(text.slice(at), plain, num);
}

const FORMULA = /[A-Za-zωΩψεΓφ]/;

/** Typesets HTML holding a formula as TeX; plain amounts pass through unchanged. */
export function formulaHtml(html: string): string {
  return FORMULA.test(html.replace(/<\/?su[bp]>/g, "")) ? texHtml(html) : html;
}
