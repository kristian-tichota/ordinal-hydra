import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import type { Regrowth, Rules } from "../../../src/math/battle/core";
import { battle } from "../../../src/math/battle/evaluate";
import { cmpStrength, strengthText } from "../../../src/math/battle/strength";
import { OMEGA, ONE, type Ord, add, evalAt, fromInt, mulNat as mulOrd, nat } from "../../../src/math/ordinal";
import { type Worn, chorus, exactSim, lin, mkFighter, w } from "./fighters";

describe("composable rules and aspects", () => {
  const hydra = fromInt(1234, 10);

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
});

describe("exactness and limits", () => {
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
