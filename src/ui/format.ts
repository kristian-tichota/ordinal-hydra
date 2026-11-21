import Decimal from "break_eternity.js";
import { bigText, numText } from "../math/magnitude";

export const ICON = {
  op: '<i class="dot op"></i>',
  laurel: '<i class="dot laurel"></i>',
  booster: '<i class="dot booster"></i>',
  incrementy: '<i class="dot inc"></i>',
  pip: '<i class="dot pip"></i>',
  gem: '<i class="dot gem"></i>',
  gear: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="3.6" stroke-dasharray="3.22 3.22"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>',
} as const;

/** Formats a number or Decimal as html. */
export function fmt(x: number | Decimal): string {
  return typeof x === "number" ? numText(x, true) : bigText(x, true);
}

const SHORT_FROM = 1e6;

/** Formats a cost for a narrow cell, scientific from a million. */
export function shortHtml(x: number): string {
  if (x < SHORT_FROM || !Number.isFinite(x)) return fmt(x);
  const e = Math.floor(Math.log10(x) + 1e-12);
  return `${(x / 10 ** e).toFixed(2)}×10<sup>${e}</sup>`;
}

/** Escapes text for html and formats its e-notation numbers. */
export function prose(text: string): string {
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escaped.replace(/\b\d+(?:\.\d+)?e\d+\b/g, (m) => fmt(Number(m)));
}

/** Formats seconds as a short duration with one unit. */
export function duration(sec: number): string {
  if (!Number.isFinite(sec)) return "∞";
  if (sec < 90) return `${Math.ceil(sec)} s`;
  if (sec < 5400) return `${Math.round(sec / 60)} min`;
  if (sec < 172800) return `${(sec / 3600).toFixed(1)} h`;
  if (sec < 3.16e7) return `${(sec / 86400).toFixed(1)} d`;
  return `${fmt(sec / 3.156e7)} y`;
}

export const challengeName = (c: number): string => `Challenge ${c}`;
export const opHtml = (x: number): string => `${fmt(x)} OP`;
export const boldHtml = (n: number): string => `<b>${n}</b>`;
export const amountHtml = (x: number | Decimal): string => `<b>${fmt(x)}</b>`;
export const omegaHtml = (x: number): string => `${shortHtml(x)} ℵω`;
