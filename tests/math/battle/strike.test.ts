import { describe, expect, it } from "vitest";
import { type Regrowth, type Rules, prepare } from "../../../src/math/battle/core";
import { evaluate } from "../../../src/math/battle/evaluate";
import { shown } from "../../../src/math/battle/blow";
import { seek, strike } from "../../../src/math/battle/strike";
import { fromInt, toText } from "../../../src/math/ordinal";
import { initBattle, mkFighter } from "./fighters";

describe("battle playback", () => {
  const sets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }, { hubris: true }, { lull: true, hubris: true }];
  const regrowths: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 3 }, { kind: "lin" }, { kind: "chorus" }];

  it("ends at the evaluated count under every rule set", () => {
    for (const rules of sets) {
      for (const regrowth of regrowths) {
        for (const [n, base] of [[23, 10], [111, 10], [100, 10], [120, 10]]) {
          const f = prepare(rules, mkFighter(fromInt(n, base), 3, regrowth));
          const r = evaluate(rules, f);
          let b = initBattle(f);
          for (let i = 0; i < 1e5 && b.ord.length > 0 && !b.collapsed; i++) b = strike(b, rules, f, i % 3 === 0 ? 1 : 7);
          expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
          expect(r.kind === "num" ? r.mag.toNumber() : NaN).toBe(shown(b, rules, f.n0).toNumber());
        }
      }
    }
  });
});

describe("winning blow", () => {
  it("finds the exact state at every count that single blows pass through", () => {
    const sets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }, { hubris: true }];
    const regrowths: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 20 }, { kind: "lin" }];
    for (const rules of sets) {
      for (const regrowth of regrowths) {
        const f = prepare(rules, mkFighter(fromInt(121, 10), 3, regrowth));
        const start = initBattle(f);
        let b = start;
        for (let blows = 0; blows < 3000 && b.ord.length > 0; blows++) {
          const next = strike(b, rules, f, 1);
          const total = shown(next, rules, f.n0);
          if (total.gt(shown(b, rules, f.n0))) {
            const found = seek(start, rules, f, total);
            expect(found && shown(found, rules, f.n0).eq(total)).toBe(true);
            expect(found && toText(found.ord)).toBe(toText(next.ord));
          }
          b = next;
        }
      }
    }
  });
});
