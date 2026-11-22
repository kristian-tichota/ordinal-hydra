/** A stroke width and SVG path data; width 0 fills the path. */
export type GlyphPart = readonly [width: number, d: string];

export interface Glyph {
  readonly size: number;
  readonly parts: readonly GlyphPart[];
}

const r2 = (x: number): number => Math.round(x * 100) / 100;

/** Returns path data for a circle. */
function circle(cx: number, cy: number, r: number): string {
  return `M${r2(cx - r)} ${cy} a${r} ${r} 0 1 0 ${r2(2 * r)} 0 a${r} ${r} 0 1 0 ${r2(-2 * r)} 0Z`;
}

/** Returns path data for an ellipse turned by deg degrees. */
function oval(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const dx = rx * Math.cos((deg * Math.PI) / 180);
  const dy = rx * Math.sin((deg * Math.PI) / 180);
  return `M${r2(cx + dx)} ${r2(cy + dy)} a${rx} ${ry} ${deg} 1 0 ${r2(-2 * dx)} ${r2(-2 * dy)} a${rx} ${ry} ${deg} 1 0 ${r2(2 * dx)} ${r2(2 * dy)}Z`;
}

const small = (...parts: GlyphPart[]): Glyph => ({ size: 24, parts });
const large = (...parts: GlyphPart[]): Glyph => ({ size: 128, parts });

const HEAD = "M12 3.2L20.4 19Q12 14.6 3.6 19Z";
const STAR = "M12 1.6L14.5 9.5L22.4 12L14.5 14.5L12 22.4L9.5 14.5L1.6 12L9.5 9.5Z";
const TURN = "M13 1.2L13 8.8L7.6 5Z";

export const CURRENCY_GLYPHS = {
  op: small([0, HEAD], [2.2, HEAD]),
  boosters: small([3.4, "M4.8 12.4L12 5.2L19.2 12.4M4.8 19.6L12 12.4L19.2 19.6"]),
  incrementy: small([4.4, "M12 3.8V20.2M3.8 12H20.2"]),
  decrementy: small([4.4, "M3.8 12H20.2"]),
  manifolds: small([4.2, circle(12, 12, 6.9)]),
  darkManifolds: small([2.6, circle(12, 12, 7.6)], [0, circle(12, 12, 3.2)]),
  cardinals: small([0, STAR], [1, STAR]),
  alephOmega: small([3.6, "M6.4 4.4L17.6 19.6"], [2.5, "M12.6 11.8L15.4 10.8C17 10.2 17.8 8.8 17.8 4.4M11.4 12.2L8.6 13.2C7 13.8 6.4 15.2 6.4 19.6M4.2 19.6H8.6"]),
  functions: small([3, "M17.2 4.6C15.2 3.5 13 4.1 12.4 7.1L10 17.6C9.4 20.4 7.6 21 5.6 20M7.4 10.4H16.2"]),
  refund: small([3, "M12 5A7 7 0 1 1 5.2 10.4"], [0, TURN], [1.2, TURN]),
  laurels: small([0, "M11 21.4C5 19.6 2.6 13.4 4.2 6.6C9.4 8.6 12.2 14.4 11 21.4ZM13 21.4C19 19.6 21.4 13.4 19.8 6.6C14.6 8.6 11.8 14.4 13 21.4Z"]),
  apples: small(
    [0, "M12 8.4C10.2 6.2 3.6 5.8 3.6 12.8C3.6 18 6.8 21.6 9.4 21.6C10.8 21.6 11 21 12 21C13 21 13.2 21.6 14.6 21.6C17.2 21.6 20.4 18 20.4 12.8C20.4 5.8 13.8 6.2 12 8.4Z"],
    [0, oval(17.2, 4.4, 3, 1.5, -28)],
    [2, "M12 8C12 5.6 12.8 3.6 14.2 2.6"],
  ),
} as const satisfies Record<string, Glyph>;

export const MARK_GLYPHS = {
  check: small([3.4, "M4.6 12.6L9.8 17.6L19.4 6.8"]),
  perk: small([0, "M12 3L21 12L12 21L3 12Z"]),
} as const satisfies Record<string, Glyph>;

export const EMBLEM_GLYPHS = {
  club: large([12, "M34 104L70 60"], [0, oval(84, 42, 30, 22, -45.8)]),
  note: large([0, oval(46, 96, 20, 15, -22.9)], [12, "M63 92L63 26L100 40"]),
  flame: large([0, "M64 10C112 56 104 118 64 118C24 118 20 74 46 54C50 72 62 66 64 10Z"]),
  drop: large([0, "M64 12C100 62 104 114 64 114C24 114 28 62 64 12Z"]),
  arrow: large([12, "M22 106L98 30"], [0, "M108 20L104 62L66 24Z"]),
  caduceus: large(
    [12, "M64 44L64 118"],
    [0, circle(64, 26, 12)],
    [0, "M58 50C46 36 30 30 10 32C20 48 38 58 58 60ZM70 50C82 36 98 30 118 32C108 48 90 58 70 60Z"],
  ),
  bow: large([12, "M44 12C98 36 98 92 44 116"], [5, "M44 12L44 116"]),
  harpe: large([12, "M26 116L50 92"], [0, "M44 98C26 62 40 22 76 12C100 6 118 16 122 30C106 20 88 22 74 32C58 44 56 70 62 92Z"]),
  venom: large([12, "M22 106L90 38"], [0, "M108 20L104 62L66 24Z"], [0, "M100 72C112 88 113 104 100 104C87 104 88 88 100 72Z"]),
  hydria: large(
    [0, circle(64, 80, 36)],
    [0, "M48 28H80V58H48ZM46 14H82A8 8 0 0 1 90 22V24A8 8 0 0 1 82 32H46A8 8 0 0 1 38 24V22A8 8 0 0 1 46 14Z"],
    [8, "M30 66C16 66 14 84 28 86M98 66C112 66 114 84 100 86"],
  ),
  lyre: large([12, "M34 18C8 70 34 110 64 110C94 110 120 70 94 18M24 38L104 38"], [6, "M50 38V104M64 38V104M78 38V104"]),
  shield: large([0, "M64 10L112 26C112 78 94 106 64 120C34 106 16 78 16 26Z"]),
  flower: large(
    [0, [0, 1, 2, 3, 4].map((k) => circle(r2(64 + 27 * Math.cos(-Math.PI / 2 + (k * 2 * Math.PI) / 5)), r2(50 + 27 * Math.sin(-Math.PI / 2 + (k * 2 * Math.PI) / 5)), 19)).join("")],
    [12, "M64 78L64 120"],
  ),
} as const satisfies Record<string, Glyph>;

export type CurrencyId = keyof typeof CURRENCY_GLYPHS;
export type EmblemId = keyof typeof EMBLEM_GLYPHS;
