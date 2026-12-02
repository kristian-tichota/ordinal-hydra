import { describe, expect, it } from "vitest";
import { norm, normal, termHtml, writtenHtml } from "../../src/math/buchholz";
import { parse, termOf } from "../../src/math/cut";

const written = (spec: string): string => writtenHtml(termOf(parse(spec)));
const value = (spec: string): string => termHtml(norm(termOf(parse(spec))));

/** Lists every forest of exactly size nodes with labels below labels, in the notation of parse. */
function forests(size: number, labels: number): string[] {
  if (size === 0) return [""];
  const out: string[] = [];
  for (let first = 1; first <= size; first++) {
    for (const tree of trees(first, labels)) for (const rest of forests(size - first, labels)) out.push(tree + rest);
  }
  return out;
}

function trees(size: number, labels: number): string[] {
  const out: string[] = [];
  for (let l = 0; l < labels; l++) for (const kids of forests(size - 1, labels)) out.push(kids ? `${l}(${kids})` : String(l));
  return out;
}

describe("written terms", () => {
  it("keeps a collapse outside normal form as ψ of its written argument", () => {
    expect(written("0(0(1))")).toBe("ψ(ψ(Ω))");
    expect(written("0(0(0(1)))")).toBe("ψ(ψ(ψ(Ω)))");
    expect(written("0(0(2))")).toBe("ψ(ψ(Ω<sub>2</sub>))");
    expect(written("0(0(1)0)")).toBe("ψ(ψ(Ω)+1)");
  });

  it("keeps terms already in normal form", () => {
    for (const [spec, html] of [
      ["0(1(1(1)))", "ψ(Ω<sup>Ω</sup>)"],
      ["0(2(1))", "ψ(Ω<sub>2</sub>Ω)"],
      ["0(1(0(1)))", "ψ(Ωψ(Ω))"],
      ["0(0(00)0)", "ω<sup>ω<sup>2</sup>+1</sup>"],
    ]) {
      expect(written(spec!)).toBe(html);
      expect(termHtml(termOf(parse(spec!)))).toBe(html);
    }
  });

  it("writes every small normal hydra as its term and no two hydras alike", () => {
    const seen = new Map<string, string>();
    for (let size = 1; size <= 5; size++) {
      for (const spec of forests(size, 3)) {
        const t = termOf(parse(spec));
        const html = writtenHtml(t);
        if (normal(t)) expect([spec, html]).toEqual([spec, termHtml(t)]);
        const key = JSON.stringify(t);
        if (seen.has(html)) expect([spec, seen.get(html)]).toEqual([spec, key]);
        seen.set(html, key);
      }
    }
  });
});

describe("Buchholz values", () => {
  it("collapses a ψ plateau to the term at its end", () => {
    expect(value("0(0(1))")).toBe("ψ(Ω)");
    expect(value("0(0(0(1)))")).toBe("ψ(Ω)");
    expect(value("0(0(2))")).toBe("ψ(Ω)");
    expect(value("0(0(1)0)")).toBe("ψ(Ω)");
  });

  it("absorbs smaller summands into a plateau but keeps natural sums of children", () => {
    expect(value("0(0(1)0(1))")).toBe("ψ(Ω)");
    expect(value("0(0(2)0(1))")).toBe("ψ(Ω)");
    expect(value("0(1)0(0(2))")).toBe("ψ(Ω)2");
  });

  it("raises an argument that outgrows its collapse to the next Ω", () => {
    expect(value("0(1(0(2)))")).toBe("ψ(Ω<sup>2</sup>)");
    expect(value("0(1(2))")).toBe("ψ(Ω<sub>2</sub>)");
  });

  it("keeps terms already in normal form", () => {
    for (const [spec, html] of [
      ["0(1(1(1)))", "ψ(Ω<sup>Ω</sup>)"],
      ["0(2(1))", "ψ(Ω<sub>2</sub>Ω)"],
      ["0(1(0(1)))", "ψ(Ωψ(Ω))"],
      ["0(0(00)0)", "ω<sup>ω<sup>2</sup>+1</sup>"],
    ]) {
      expect(value(spec!)).toBe(html);
      expect(termHtml(termOf(parse(spec!)))).toBe(html);
    }
  });

  it("gives every small hydra a normal value that normalises to itself, and keeps normal terms", () => {
    for (let size = 1; size <= 5; size++) {
      for (const spec of forests(size, 3)) {
        const t = termOf(parse(spec));
        const v = norm(t);
        expect([spec, normal(v)]).toEqual([spec, true]);
        expect(norm(v)).toEqual(v);
        if (normal(t)) expect(v).toEqual(t);
      }
    }
  });
});
