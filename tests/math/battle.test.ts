import { CLASSES, OPPONENTS } from "../../src/config";
import { classLimit, goalStrength, tierRules } from "../../src/game/arena";
import { Stride } from "../../src/math/stride";
import { describe, expect, it } from "vitest";
import {
  type AspectId,
  type Battle,
  type DuelLevel,
  type Fighter,
  type Regrowth,
  type Rules,
  type TermBattle,
  TermUnfold,
  Unfold,
  battle,
  cmpStrength,
  evaluate,
  hardy,
  prepare,
  seek,
  shaveTerm,
  shown,
  shownTerm,
  slow,
  strengthText,
  strike,
  strikeTerm,
  tally,
  termDepth,
  windingDown,
} from "../../src/math/battle";
import Decimal from "break_eternity.js";
import * as Bu from "../../src/math/buchholz";
import { bigText } from "../../src/math/magnitude";
import { OMEGA, ONE, type Ord, add, evalAt, fromInt, hydraStep, isZero, mulNat as mulOrd, nat, omegaPow, toText } from "../../src/math/ordinal";
import { BHO, psiTerm } from "../../src/math/psi";

const H = (a: Ord, n: number) => strengthText(hardy(a, new Decimal(n)));
const w = (e: Ord, c = 1) => omegaPow(e, c);
type Worn = AspectId | "none" | readonly AspectId[];
const wornList = (a: Worn): AspectId[] => (a === "none" ? [] : typeof a === "string" ? [a] : [...a]);
const mkFighter = (ord: Ord, n0: number, regrowth: Regrowth, aspect: Worn = "none", brood = 0): Fighter => ({
  ord,
  term: null,
  label: "",
  n0,
  rawN0: n0,
  regrowth,
  aspects: wornList(aspect),
  brood,
  divisor: 1,
  canopy: false,
  pulse: false,
});
const mkTerm = (term: Bu.B, n0: number, regrowth: Regrowth, aspect: Worn = "none", brood = 0): Fighter => ({
  ord: [],
  term,
  label: "",
  n0,
  rawN0: n0,
  regrowth,
  aspects: wornList(aspect),
  brood,
  divisor: 1,
  canopy: false,
  pulse: false,
});

function countdown(a: Ord, n: number): number {
  while (!isZero(a)) ({ ord: a, n } = hydraStep(a, n));
  return n;
}

function initBattle(f: Fighter): Battle {
  return { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
}

function exactSim(rules: Rules, raw: Fighter, limit = 1e5): { count: Decimal; collapsed: boolean } {
  const f = prepare(rules, raw);
  let b = initBattle(f);
  for (let i = 0; i < limit && b.ord.length > 0 && !b.collapsed; i++) b = strike(b, rules, f, 1);
  expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
  return { count: shown(b, rules, f.n0), collapsed: Boolean(b.collapsed) };
}

describe("magnitudes", () => {
  it("orders across tiers and prints the readout ladder", () => {
    const list = [new Decimal(5), new Decimal(1e87), Decimal.fromComponents(1, 1, 1e5), Decimal.fromComponents(1, 2, 87.3), Decimal.fromComponents(1, 12, 5e9)];
    for (let i = 1; i < list.length; i++) expect(list[i - 1].cmp(list[i])).toBeLessThan(0);
    expect(bigText(new Decimal(1234567))).toBe("1,234,567");
    expect(bigText(new Decimal(4.21e87))).toBe("4.21×10^87");
    expect(bigText(Decimal.fromComponents(1, 2, 87.3))).toBe("10^10^87.3");
    expect(bigText(Decimal.fromComponents(1, 11, 2e9))).toMatch(/^10↑↑1[23]\.\d\d$/);
  });

  it("keeps precision when a product overflows", () => {
    expect(bigText(new Decimal(1e200).mul(1e200))).toBe("1.00×10^400");
    expect(bigText(Decimal.pow(2, 10240))).toBe("3.52×10^3082");
  });
});

describe("Hardy battle count", () => {
  it("matches closed forms", () => {
    expect(H(OMEGA, 7)).toBe("14");
    expect(H(w(ONE, 2), 7)).toBe("28");
    expect(H(w(nat(2)), 10)).toBe("10,240");
    expect(H(w(nat(3)), 2)).toBe("2,048");
    expect(H(w(OMEGA), 2)).toBe("8");
  });

  it("equals the step-by-step countdown and the phase identity", () => {
    for (const [a, n] of [[add(w(nat(2)), nat(3)), 2], [w(ONE, 3), 5], [add(w(nat(2)), OMEGA), 2], [w(nat(3)), 1]] as [Ord, number][]) {
      expect(H(a, n)).toBe(countdown(a, n).toLocaleString("en-US"));
    }
    const beta = w(nat(2));
    const inner = countdown(OMEGA, 3);
    expect(countdown(add(beta, OMEGA), 3)).toBe(countdown(beta, inner));
  });

  it("falls back to towers and symbols", () => {
    expect(H(w(nat(3)), 10)).toMatch(/^10↑↑1[01]\.\d\d$/);
    expect(H(w(nat(3), 2), 10)).toMatch(/^f_3\(10↑↑/);
    expect(H(add(w(add(OMEGA, ONE)), nat(1)), 6)).toBe("f_ω+1(7)");
  });
});

describe("composable rules and aspects", () => {
  const hydra = fromInt(1234, 10);
  const lin: Regrowth = { kind: "lin" };
  const chorus: Regrowth = { kind: "chorus" };

  it("matches step-by-step exact counts across rule and ally sets, laws, Brood, and worn Aspects", () => {
    const ruleSets: Rules[] = [
      {},
      { lull: true },
      { torch: true },
      { blood: true },
      { volley: true },
      { hubris: true },
      { lull: true, hubris: true },
      { blood: true, volley: true },
      { lull: true, blood: true },
      { torch: true, blood: true },
      { blood: true, hubris: true },
      { lull: true, blood: true, hubris: true },
      { torch: true, blood: true, volley: true },
    ];
    const laws: Regrowth[] = [{ kind: "const", c: 2 }, { kind: "const", c: 3 }, { kind: "const", c: 10 }, lin, chorus];
    const aspects: Worn[] = ["none", "hydria", "spire", "aegis", ["spire", "hydria"], ["spire", "aegis"]];
    const ords = [add(w(nat(2)), nat(2)), add(w(ONE, 2), nat(3)), add(w(nat(2)), w(ONE)), add(w(mulOrd(OMEGA, 2)), add(w(ONE), nat(1)))];
    for (const rules of ruleSets) {
      for (const law of laws) {
        for (const aspect of aspects) {
          for (const [ord, n0] of ords.flatMap((o) => [[o, 1], [o, 5]] as const)) {
            const raw = mkFighter(ord, n0, law, aspect, 2);
            const ev = battle(rules, raw);
            if (ev.kind !== "num" || ev.mag.gt(2e4)) continue;
            const sim = exactSim(rules, raw);
            expect(ev.mag.toNumber()).toBe(sim.count.toNumber());
          }
        }
      }
    }
  });

  it("reads slow-growing value under Volley with Steady, and compounds Chorus under breadth-first cutting", () => {
    expect(strengthText(battle({ volley: true }, mkFighter(hydra, 0, { kind: "const", c: 10 })))).toBe(evalAt(hydra, 10).toLocaleString("en-US"));
    expect(bigText(slow(w(w(OMEGA)), 3))).toBe((3 ** 27).toLocaleString("en-US"));
    const a = w(nat(5));
    const plainLin = battle({ volley: true }, mkFighter(a, 10, lin));
    const hydriaLin = battle({ volley: true }, mkFighter(a, 10, lin, "hydria"));
    const chorusBuild = battle({ volley: true }, mkFighter(a, 10, chorus, "none", 4));
    expect(cmpStrength(plainLin, hydriaLin)).toBeLessThan(0);
    expect(cmpStrength(hydriaLin, chorusBuild)).toBeLessThan(0);
  });

  it("resets counter under Lull, while Spire+Steady and Aegis+Chorus bypass it", () => {
    const a = w(nat(4));
    const plain = battle({ lull: true }, mkFighter(a, 10, lin));
    const spire = battle({ lull: true }, mkFighter(a, 10, { kind: "const", c: 5 }, "spire"));
    const aegisChorus = battle({ lull: true }, mkFighter(a, 10, chorus, "aegis", 4));
    expect(strengthText(plain)).toBe("2");
    expect(cmpStrength(plain, spire)).toBeLessThan(0);
    expect(cmpStrength(plain, aegisChorus)).toBeLessThan(0);
  });

  it("burns depth-2 stumps under Torch, while Spire+Brood lifts into a fresh tower", () => {
    const a = w(nat(4));
    const plain = battle({ torch: true }, mkFighter(a, 10, lin));
    const lifted = battle({ torch: true }, mkFighter(a, 6, lin, "spire", 4));
    expect(cmpStrength(plain, lifted)).toBeLessThan(0);
  });

  it("collapses plain Hardy under Blood-Price on ω^ω while Hydria hits the r=3 fixed point", () => {
    const a = w(OMEGA);
    const plain = battle({ blood: true }, mkFighter(a, 40, lin));
    const hydria = battle({ blood: true }, mkFighter(a, 10, lin, "hydria"));
    expect(plain.kind).toBe("num");
    expect(hydria.kind).toBe("fgh");
    expect(cmpStrength(plain, hydria)).toBeLessThan(0);
    expect(exactSim({ blood: true }, mkFighter(w(nat(4)), 6, lin)).collapsed).toBe(true);
    const compound = add(w(w(ONE)), add(w(nat(4)), w(nat(3))));
    const plainCompound = battle({ blood: true }, mkFighter(compound, 10, lin));
    const hydriaCompound = battle({ blood: true }, mkFighter(compound, 10, lin, "hydria"));
    expect(cmpStrength(plainCompound, hydriaCompound)).toBeLessThan(0);
    const heraclesPlain = battle({}, mkFighter(compound, 14, lin));
    const heraclesHydria = battle({}, mkFighter(compound, 14, lin, "hydria"));
    expect(cmpStrength(heraclesPlain, heraclesHydria)).toBeGreaterThanOrEqual(0);
  });

  it("punishes Rage under Hubris while Rage=0 and Brood break through", () => {
    const a = add(w(OMEGA), nat(10));
    const rage = battle({ hubris: true }, mkFighter(a, 20, lin));
    const zeroRage = battle({ hubris: true }, mkFighter(a, 5, lin));
    const brood = battle({ hubris: true }, mkFighter(w(OMEGA), 5, lin, "none", 10));
    expect(cmpStrength(rage, zeroRage)).toBeLessThan(0);
    expect(cmpStrength(rage, brood)).toBeLessThan(0);
  });

  it("solves Hermes with Aegis+Chorus+Brood and Philoctetes with Hydria+Steady(5) or Hydria+Hardy", () => {
    const hermesPlain = battle({ lull: true, hubris: true }, mkFighter(w(OMEGA), 10, lin));
    const hermesBuild = battle({ lull: true, hubris: true }, mkFighter(w(OMEGA), 5, chorus, "aegis", 16));
    expect(cmpStrength(hermesPlain, hermesBuild)).toBeLessThan(0);

    const a = w(nat(10));
    const philo10 = battle({ blood: true, volley: true }, mkFighter(a, 10, { kind: "const", c: 10 }, "hydria"));
    const philo5 = battle({ blood: true, volley: true }, mkFighter(a, 10, { kind: "const", c: 5 }, "hydria"));
    const philoHardy = battle({ blood: true, volley: true }, mkFighter(a, 10, lin, "hydria"));
    expect(cmpStrength(philo10, philo5)).toBeLessThan(0);
    expect(cmpStrength(philo5, philoHardy)).toBeLessThan(0);
  });

  it("orders strengths across kinds", () => {
    const num = battle({}, mkFighter(w(nat(3)), 10, lin));
    const fgh = battle({}, mkFighter(w(OMEGA), 10, lin));
    const psi = battle({}, mkTerm(psiTerm(4e270), 3, lin));
    expect(cmpStrength(num, fgh)).toBeLessThan(0);
    expect(cmpStrength(fgh, psi)).toBeLessThan(0);
    expect(cmpStrength(fgh, fgh)).toBe(0);
  });
});

describe("exactness and limits", () => {
  const lin: Regrowth = { kind: "lin" };
  const play = (rules: Rules, raw: Fighter, level: DuelLevel): Battle => {
    const f = prepare(rules, raw);
    const u = new Unfold();
    let b = initBattle(f);
    for (let i = 0; i < 400 && b.ord.length > 0 && !b.collapsed; i++) b = u.step(b, rules, f, level);
    return b;
  };

  it("plays huge Drain, Chorus, and Hydria counters at every level without deep recursion", () => {
    const cases: [Rules, Fighter][] = [
      [{ blood: true }, mkFighter(add(w(nat(3)), w(nat(2))), 5, lin)],
      [{ blood: true }, mkFighter(fromInt(5 ** 4 + 300, 5), 5, lin, "hydria")],
      [{ volley: true }, mkFighter(w(nat(3)), 3, { kind: "chorus" }, "none", 60)],
      [{}, mkFighter(w(nat(4)), 60, lin, "hydria")],
    ];
    for (const [rules, raw] of cases) {
      for (const level of [2, 3, 4, 5] as const) {
        const b = play(rules, raw, level);
        expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
      }
    }
  });

  it("cuts every head at counter 1 into one head, or vanishes under Hubris", () => {
    for (const ord of [nat(400), add(w(nat(3)), nat(300)), fromInt(3 ** 27 - 1, 3)]) {
      for (const rules of [{}, { lull: true }] as Rules[]) expect(strengthText(battle(rules, mkFighter(ord, 9, lin, "spire")))).toBe("2");
      for (const rules of [{ hubris: true }, { lull: true, hubris: true }] as Rules[]) expect(strengthText(battle(rules, mkFighter(ord, 9, lin, "spire")))).toBe("1");
    }
    expect(strengthText(battle({ torch: true }, mkFighter(nat(400), 9, lin, "spire", 4)))).toBe("406");
  });

  it("counts whole blows: Torch runs past 256 copies, cut counts on limits, and Drain with Hydria rising in n₀", () => {
    expect(strengthText(battle({ torch: true }, mkFighter(w(ONE, 300), 5, lin)))).toBe("605");
    const pulse = battle({}, mkFighter(w(OMEGA), 4, { kind: "const", c: 10 }, "hydria"));
    expect(pulse.kind === "num" && pulse.mag.eq(pulse.mag.floor())).toBe(true);
    expect(strengthText(pulse)).toBe(exactSim({}, mkFighter(w(OMEGA), 4, { kind: "const", c: 10 }, "hydria")).count.toNumber().toLocaleString("en-US"));
    let last = battle({ blood: true }, mkFighter(w(nat(2)), 119, lin, "hydria"));
    for (let n0 = 120; n0 <= 140; n0++) {
      const next = battle({ blood: true }, mkFighter(w(nat(2)), n0, lin, "hydria"));
      expect(cmpStrength(last, next)).toBeLessThan(0);
      last = next;
    }
    for (const n0 of [5, 20, 60]) expect(strengthText(battle({ blood: true }, mkFighter(w(nat(2)), n0, lin, "hydria")))).toBe(exactSim({ blood: true }, mkFighter(w(nat(2)), n0, lin, "hydria"), 1e7).count.toNumber().toLocaleString("en-US"));
  });

  it("counts depth-first Chorus exactly on large runs", () => {
    for (const ord of [add(w(nat(2), 70), nat(25)), add(w(nat(3), 20), nat(4))]) {
      for (const aspect of ["none", "hydria", "spire"] as Worn[]) {
        const raw = mkFighter(ord, 4, { kind: "chorus" }, aspect, 2);
        expect(strengthText(battle({}, raw))).toBe(exactSim({}, raw, 1e7).count.toNumber().toLocaleString("en-US"));
      }
    }
  });

  it("grows breadth-first Chorus like the fast-growing level two above each exponent, without a jump", () => {
    const at = (ord: Ord, brood: number) => battle({ volley: true }, mkFighter(ord, 3, { kind: "chorus" }, "none", brood));
    for (const ord of [w(OMEGA), w(w(nat(2)))]) {
      let prev = at(ord, 490);
      for (let brood = 491; brood <= 510; brood++) {
        const next = at(ord, brood);
        expect(cmpStrength(prev, next)).toBeLessThan(0);
        prev = next;
      }
    }
    expect(strengthText(at(w(w(nat(2))), 600))).toMatch(/^f_4\(/);
    expect(cmpStrength(at(w(OMEGA), 600), { kind: "fgh", index: w(nat(4)), arg: new Decimal(10), approx: false })).toBeLessThan(0);
  });
});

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

  it("visits only exact ordinals from the literal step-by-step expansion across every rule, regrowth, and level", () => {
    const unfold = new Unfold();
    const fullSets: Rules[] = [{}, { lull: true }, { torch: true }, { volley: true }, { hubris: true }, { blood: true }, { lull: true, hubris: true }, { blood: true, volley: true }];
    for (const rules of fullSets) {
      for (const regrowth of regrowths) {
        for (const aspect of ["none", "hydria", "spire", "aegis"] as const) {
          const raw = mkFighter(fromInt(121, 10), 4, regrowth, aspect, 1);
          const ev = battle(rules, raw);
          if (ev.kind !== "num" || ev.mag.gt(12000)) continue;
          const f = prepare(rules, raw);
          const visited = new Set<string>();
          let lit = initBattle(f);
          visited.add(toText(lit.ord));
          for (let i = 0; i < 20000 && lit.ord.length > 0 && !lit.collapsed; i++) {
            lit = strike(lit, rules, f, 1);
            visited.add(toText(lit.ord));
          }
          expect(lit.ord.length === 0 || Boolean(lit.collapsed)).toBe(true);
          for (const mode of [1, 2, 3, 4, 5, "escalate"] as const) {
            let b = initBattle(f);
            let last = tally(rules, f, b)!;
            unfold.reset();
            const cap = mode === 1 ? 20000 : 400;
            for (let i = 0; i < cap && b.ord.length > 0 && !b.collapsed; i++) {
              const level = mode === "escalate" ? (Math.min(5, 1 + Math.floor(i / 8)) as DuelLevel) : mode;
              const prevOrd = b.ord;
              b = unfold.step(b, rules, f, level);
              expect(visited.has(toText(b.ord))).toBe(true);
              if (!b.collapsed) expect(cmpStrength(last, tally(rules, f, b)!)).toBeLessThanOrEqual(0);
              if (b.ord.length > 0) expect(toText(b.ord)).not.toBe(toText(prevOrd));
              last = tally(rules, f, b)!;
            }
            if (mode === 1 || mode === 5 || mode === "escalate") {
              expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
              expect(shown(b, rules, f.n0).toNumber()).toBe(shown(lit, rules, f.n0).toNumber());
            }
          }
        }
      }
    }
  });

  it("keeps an exact strictly rising count past doubles across Levels 1 to 5 and ends at the evaluated count", () => {
    const unfold = new Unfold();
    const growing: Regrowth[] = [{ kind: "const", c: 10 }, { kind: "lin" }, { kind: "chorus" }];
    for (const rules of [{}, { lull: true }, { torch: true }, { volley: true }] as Rules[]) {
      for (const regrowth of growing) {
        const f = prepare(rules, mkFighter(fromInt(159632, 5), 7, regrowth));
        let b = initBattle(f);
        let last = tally(rules, f, b)!;
        let beats = 0;
        unfold.reset();
        for (; beats < 200 && b.ord.length > 0 && !b.collapsed; beats++) {
          const level = Math.min(5, 1 + Math.floor(beats / 12)) as DuelLevel;
          const prev = b.ord;
          b = unfold.step(b, rules, f, level);
          expect(toText(b.ord)).not.toBe(toText(prev));
          const now = tally(rules, f, b);
          expect(now).not.toBeNull();
          expect(cmpStrength(last, now!)).toBeLessThanOrEqual(0);
          last = now!;
        }
        expect(b.ord.length).toBe(0);
        expect(strengthText(last)).toBe(strengthText(evaluate(rules, f)));
      }
    }
  });

  it("escalates cleanly on Spire and double-exponential hydras without collapsing in one beat", () => {
    const cases: [Rules, Fighter][] = [
      [{}, mkFighter(fromInt(3 ** 27 - 1, 3), 3, { kind: "lin" })],
      [{}, mkFighter(fromInt(3 ** 27 - 1, 3), 3, { kind: "const", c: 5 }, "spire", 4)],
      [{ volley: true }, mkFighter(fromInt(3 ** 27 - 1, 3), 3, { kind: "chorus" }, "none", 8)],
      [{ blood: true }, mkFighter(w(OMEGA), 10, { kind: "lin" }, "hydria")],
      [{ blood: true }, mkFighter(w(OMEGA), 10, { kind: "lin" })],
    ];
    for (const [rules, raw] of cases) {
      const f = prepare(rules, raw);
      const u = new Unfold();
      let b = initBattle(f);
      let last = tally(rules, f, b)!;
      const shapes = new Set<string>([toText(b.ord)]);
      let beats = 0;
      for (; beats < 240 && b.ord.length > 0 && !b.collapsed; beats++) {
        const level = Math.min(5, 1 + Math.floor(beats / 15)) as DuelLevel;
        b = u.step(b, rules, f, level);
        shapes.add(toText(b.ord));
        const now = tally(rules, f, b)!;
        expect(now).not.toBeNull();
        expect(cmpStrength(last, now)).toBeLessThanOrEqual(0);
        last = now;
      }
      expect(b.ord.length === 0 || Boolean(b.collapsed)).toBe(true);
      expect(shapes.size).toBeGreaterThanOrEqual(4);
      if (b.ord.length === 0) expect(strengthText(last)).toBe(strengthText(evaluate(rules, f)));
    }
  });

  it("eases down on the final five bare heads", () => {
    const small = prepare({}, mkFighter(w(ONE), 20, { kind: "const", c: 20 }));
    let sb = initBattle(small);
    const u = new Unfold();
    sb = u.step(sb, {}, small, 1);
    expect(sb.ord).toEqual([{ exp: [], coef: 20 }]);
    expect(windingDown(sb, {}, small)).toBe(false);
    sb = u.step(sb, {}, small, 2);
    expect(sb.ord).toEqual([{ exp: [], coef: 5 }]);
    expect(windingDown(sb, {}, small)).toBe(true);
    for (let left = 4; left >= 0; left--) {
      sb = u.step(sb, {}, small, 2);
      expect(sb.ord.length ? sb.ord[0].coef : 0).toBe(left);
    }
  });

  it("reaches every Arena tier goal by single cuts and whole runs without a drop in the count", () => {
    const probes: [Regrowth, AspectId[], number, number][] = [
      [{ kind: "const", c: 2 }, [], 0, 0],
      [{ kind: "const", c: 3 }, [], 0, 0],
      [{ kind: "const", c: 5 }, ["spire"], 0, 0],
      [{ kind: "const", c: 10 }, ["spire"], 0, 0],
      [{ kind: "lin" }, [], 0, 0],
      [{ kind: "lin" }, ["hydria"], 8, 0],
      [{ kind: "lin" }, ["spire"], 0, 4],
      [{ kind: "chorus" }, ["aegis"], 0, 8],
    ];
    let worst = 0;
    for (const o of OPPONENTS) {
      for (const t of o.tiers) {
        const rules = tierRules(o.id, t);
        const goal = goalStrength(t.goal);
        const ord = classLimit(t.cls);
        const base = CLASSES[t.cls].base;
        const winProbe = probes.find(([reg, asp, rage, brood]) => cmpStrength(battle(rules, mkFighter(ord, base + rage, reg, asp, brood)), goal) >= 0)!;
        const [reg, asp, rage, brood] = winProbe;
        const f = prepare(rules, mkFighter(ord, base + rage, reg, asp, brood));
        const u = new Unfold();
        const stride = new Stride();
        let b = initBattle(f);
        let last = tally(rules, f, b)!;
        let beats = 0;
        let reached = false;
        while (b.ord.length > 0 && !b.collapsed && beats < 400) {
          const top = f.canopy && b.canopy ? b.canopy[0] : b.ord[f.canopy ? 0 : b.ord.length - 1];
          const count = typeof top.coef === "number" ? top.coef : top.coef.toNumber();
          b = beats > 40 ? u.step(b, rules, f, 5, goal) : stride.whole(top.exp, count, f.canopy, false) ? u.sweep(b, rules, f, goal) : u.step(b, rules, f, 1, goal);
          beats++;
          const now = tally(rules, f, b)!;
          expect(cmpStrength(last, now)).toBeLessThanOrEqual(0);
          last = now;
          if (cmpStrength(now, goal) >= 0) {
            reached = true;
            break;
          }
        }
        worst = Math.max(worst, beats);
        expect(reached).toBe(true);
      }
    }
    expect(worst).toBeLessThan(160);
  });

  it("plays a run in full once, briefly once, then whole", () => {
    const stride = new Stride();
    const heads: Ord = [];
    const neck: Ord = [{ exp: [], coef: 1 }];
    expect(stride.whole(heads, 3, false, false)).toBe(false);
    expect(stride.whole(neck, 9, false, false)).toBe(false);
    expect(stride.whole(heads, 9, false, false)).toBe(true);
    expect(stride.whole(neck, 8, false, false)).toBe(false);
    expect(stride.whole(heads, 18, false, false)).toBe(true);
    expect(stride.whole(neck, 7, false, false)).toBe(true);
    expect(stride.chain).toBe(0);
    expect(new Stride().whole(neck, 9, false, true)).toBe(true);
  });

  it("drops a whole run to the count that single cuts reach", () => {
    for (const regrowth of [{ kind: "const", c: 3 }, { kind: "lin" }] as Regrowth[]) {
      for (const rules of [{}, { volley: true }, { torch: true }] as Rules[]) {
        const f = prepare(rules, mkFighter(fromInt(232, 10), 3, regrowth));
        let whole = initBattle(f);
        const u = new Unfold();
        for (let i = 0; i < 64 && whole.ord.length > 0; i++) whole = u.sweep(whole, rules, f);
        expect(whole.ord.length).toBe(0);
        expect(shown(whole, rules, f.n0).toNumber()).toBe((evaluate(rules, f) as { mag: { toNumber(): number } }).mag.toNumber());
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

describe("Buchholz duels", () => {
  const { big, psi, nat: bnat } = Bu;
  const eps0 = psi(0, big(1));
  const gamma0 = psi(0, psi(1, psi(1, big(1))));
  const lin: Regrowth = { kind: "lin" };
  const chorus: Regrowth = { kind: "chorus" };
  const play = (term: Bu.B, rules: Rules, regrowth: Regrowth, n0: number): number => {
    const f = prepare(rules, mkTerm(term, n0, regrowth));
    let b: TermBattle = { term: f.term!, n: f.n0, regrew: 0, gain: 0, mark: null };
    for (let i = 0; i < 1e5 && b.term.length > 0 && !b.collapsed; i++) b = strikeTerm(b, rules, f, 1e9);
    expect(b.term.length === 0 || Boolean(b.collapsed)).toBe(true);
    return shownTerm(b, rules, f.n0);
  };

  it("cuts a hydra down to its root heads one layer at a time", () => {
    let term = Bu.add(psi(0, psi(0, bnat(2))), psi(0, Bu.ZERO));
    expect(termDepth(term)).toBe(3);
    term = shaveTerm(term, 3);
    expect(termDepth(term)).toBe(2);
    term = shaveTerm(term, termDepth(term));
    expect(term).toEqual([{ v: 0, a: Bu.ZERO, n: 2 }]);
  });

  it("counts n₀ + G_T(c) with constant regrowth in either cutting order", () => {
    const two: Regrowth = { kind: "const", c: 2 };
    expect(play(eps0, {}, two, 0)).toBe(slow(omegaPow(omegaPow(OMEGA)), 2).toNumber());
    for (const t of [eps0, psi(0, big(1)).concat(bnat(2)), psi(0, Bu.add(big(1), bnat(1)))]) expect(play(t, { volley: true }, two, 3)).toBe(play(t, {}, two, 3));
    const cnf = psi(0, psi(0, bnat(2)));
    expect(play(cnf, {}, { kind: "const", c: 3 }, 0)).toBe(slow(omegaPow(omegaPow(nat(2))), 3).toNumber());
  });

  it("solves all 8 super-opponents on the ψ scale with their distinct builds", () => {
    const bho = psiTerm(BHO);
    expect(battle({}, mkTerm(bho, 3, lin)).kind).toBe("term");
    expect(strengthText(battle({ lull: true }, mkTerm(bho, 9, lin)))).toBe("2");
    expect(battle({ lull: true }, mkTerm(bho, 3, chorus, "aegis", 4)).kind).toBe("term");
    expect(battle({ torch: true }, mkTerm(bho, 3, lin, "spire", 4)).kind).toBe("term");
    expect(battle({ blood: true }, mkTerm(bho, 40, lin)).kind).toBe("num");
    expect(battle({ blood: true }, mkTerm(bho, 10, lin, "hydria")).kind).toBe("term");
    expect(battle({ volley: true }, mkTerm(bho, 3, chorus, "none", 4)).kind).toBe("term");
    expect(battle({ hubris: true }, mkTerm(bho, 3, lin, "none", 8)).kind).toBe("term");
    expect(battle({ lull: true, hubris: true }, mkTerm(bho, 3, chorus, "aegis", 16)).kind).toBe("term");
    expect(battle({ blood: true, volley: true }, mkTerm(bho, 10, lin, "hydria")).kind).toBe("term");
    expect(battle({ blood: true, volley: true }, mkTerm(bho, 3, { kind: "const", c: 5 }, "hydria")).kind).toBe("term");
    expect(battle({ blood: true, volley: true }, mkTerm(bho, 3, { kind: "const", c: 10 }, "hydria")).kind).toBe("num");
    for (const t of [eps0, gamma0, bho]) expect(play(t, { lull: true }, lin, 1)).toBe(2);
  });

  it("ranks G one cardinal level lower past the BHO", () => {
    const h = battle({}, mkTerm(eps0, 3, lin));
    const gBho = (c: number) => battle({}, mkTerm(psiTerm(BHO), 3, { kind: "const", c }));
    expect([cmpStrength(gBho(1e10), h), cmpStrength(gBho(2), h)]).toEqual([1, -1]);
  });

  it("clears huge Buchholz sibling runs without stalling on one multiplier", () => {
    const f = prepare({}, mkTerm(psi(0, Bu.add(big(1), bnat(1))), 1000, { kind: "const", c: 1e6 }));
    let b: TermBattle = { term: f.term!, n: 1000, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    let changed = 0;
    let prev = Bu.termHtml(b.term);
    for (let i = 0; i < 10 && b.term.length > 0; i++) {
      b = u.step(b, {}, f, false);
      const now = Bu.termHtml(b.term);
      if (now !== prev) changed++;
      prev = now;
    }
    expect(changed).toBeGreaterThanOrEqual(4);
  });

  it("unfolds ε₀ without repeats, then calms down to the final bare heads", () => {
    const f = prepare({}, mkTerm(eps0, 10, lin));
    let b: TermBattle = { term: f.term!, n: 10, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      b = u.step(b, {}, f, i < 4);
      const sig = Bu.termHtml(b.term);
      expect(seen.has(sig)).toBe(false);
      seen.add(sig);
    }
    const heads: number[] = [];
    let calm = 0;
    for (; calm < 30 && b.term.length > 0; calm++) {
      b = u.step(b, {}, f, false, true);
      if (termDepth(b.term) === 1) heads.push(b.term[0].n);
    }
    expect(b.term.length).toBe(0);
    expect(calm).toBeLessThanOrEqual(16);
    expect(heads).toEqual([5, 4, 3, 2, 1]);
  });

  it("counts exact strikes only, then holds the count through shortcuts and the calm", () => {
    const f = prepare({}, mkTerm(Bu.add(eps0, bnat(3)), 10, lin));
    let b: TermBattle = { term: f.term!, n: 10, regrew: 0, gain: 0, mark: null };
    const u = new TermUnfold();
    const counts: number[] = [];
    for (let i = 0; i < 80 && b.term.length > 0; i++) {
      b = u.step(b, {}, f, i < 4, i >= 40);
      counts.push(shownTerm(b, {}, f.n0));
    }
    expect(b.term.length).toBe(0);
    expect(counts.slice(0, 3)).toEqual([11, 12, 13]);
    expect(new Set(counts.slice(3))).toEqual(new Set([13]));
  });

  it("unfolds deep Buchholz terms without cleaving loops or two-beat oscillations", () => {
    const cases: [Bu.B, Rules, Regrowth, number][] = [
      [psiTerm(3.5515531597201663e275), {}, lin, 35],
      [psiTerm(3.5515531597201663e275), { volley: true }, chorus, 35],
      [psiTerm(BHO), { blood: true }, lin, 35],
    ];
    for (const [term, rules, regrowth, n0] of cases) {
      const f = prepare(rules, mkTerm(term, n0, regrowth, rules.blood ? "hydria" : "none"));
      let b: TermBattle = { term: f.term!, n: f.n0, regrew: 0, gain: 0, mark: null };
      const u = new TermUnfold();
      const seen = new Set<string>();
      const depths: number[] = [];
      for (let i = 0; i < 40 && b.term.length > 0 && !b.collapsed; i++) {
        b = u.step(b, rules, f, i < 4);
        const sig = Bu.termHtml(b.term);
        expect(seen.has(sig)).toBe(false);
        seen.add(sig);
        depths.push(termDepth(b.term));
      }
      expect(new Set(depths.slice(4)).size).toBeGreaterThanOrEqual(3);
    }
  });
});
