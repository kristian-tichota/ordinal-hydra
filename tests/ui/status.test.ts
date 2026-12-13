import Decimal from "break_eternity.js";
import { describe, expect, it } from "vitest";
import { CORE, OMEGA } from "../../src/config";
import { slowCounterOpen } from "../../src/game/playground";
import { boostCost, challengeGoal } from "../../src/game/rules";
import { type State, deserialize, fresh, serialize } from "../../src/game/state";
import { OmegaNum } from "../../src/math/hyper";
import { bigText, setNotation } from "../../src/math/magnitude";
import { BHO, MARKS, PSI_START, PSI_UNIT, markValue, psiTerm } from "../../src/math/psi";
import { slowTerm } from "../../src/math/slow";
import { diagHtml } from "../../src/ui/controls";
import { duration } from "../../src/ui/format";
import { texHtml } from "../../src/ui/tex";
import { awayText, begun, boostStages, counterHtml, decrementyHint, eta, holdings, incrementyReady, liveShown, nextGoal, progress, slowCounter, targetHtml } from "../../src/ui/status";

function state(patch: Partial<State>): State {
  return Object.assign(fresh(), patch);
}

describe("next goal", () => {
  it("prefers the Challenge goal, then Factor Shift, then Factor Boost", () => {
    const c = state({ challenge: 3, upgrades: [4] });
    expect(nextGoal(c)).toEqual({ name: "Challenge 3", cost: challengeGoal(c) });
    expect(nextGoal(fresh())).toEqual({ name: "Factor Shift", cost: 200 });
    const b = state({ boostUnlocked: true, shifts: 7 });
    expect(nextGoal(b)).toEqual({ name: "Factor Boost", cost: boostCost(b) });
  });

  it("counts the bulk Factor Boost marks met and aims at the next one", () => {
    const b = (boosts: number, op: number, bulk = true): State => {
      const s = state({ boostUnlocked: true, shifts: 7, boosts, op });
      s.settings.bulkBoost = bulk;
      return s;
    };
    const two = b(4, markValue(8) * 1.5);
    expect(nextGoal(two)).toEqual({ name: "Factor Boost", cost: markValue(9), start: markValue(8), met: 2 });
    expect(progress(two, markValue(9), markValue(8))).toBeCloseTo(Math.log(1.5) / Math.log(markValue(9) / markValue(8)), 9);
    expect(nextGoal(b(4, markValue(8) * 1.5, false))).toEqual({ name: "Factor Boost", cost: boostCost(two) });
    expect(boostStages({ ...two, challenge: 2 })).toBe(0);
    expect(nextGoal({ ...two, omega: { ...two.omega, active: OMEGA.pairChallenge } })).toEqual({ name: "Factor Boost", cost: boostCost(two) });
    expect(nextGoal(b(23, markValue(26)))).toEqual({ name: "Factor Boost", cost: BHO, start: markValue(26), met: 1 });
    expect(nextGoal(b(22, BHO))).toEqual({ name: "Factor Boost", cost: BHO, met: 3 });
    expect(nextGoal(b(30, Infinity))).toEqual({ name: "Factor Boost", cost: boostCost(b(30, 0)) });
  });

  it("counts bulk Challenge goals met once bulk completion opens", () => {
    const c = (op: number, least: number): State => {
      const s = state({ challenge: 3, upgrades: [4], op });
      s.collapse.least = least;
      return s;
    };
    const [g1, g2, g3] = CORE.challengeGoals[2];
    expect(nextGoal(c(g2, 15))).toEqual({ name: "Challenge 3", cost: g3, start: g2, met: 2 });
    expect(nextGoal(c(g3, 15))).toEqual({ name: "Challenge 3", cost: g3, met: 3 });
    expect(nextGoal(c(g2, 16))).toEqual({ name: "Challenge 3", cost: g1 });
  });

  it("is absent when no shift is left and boosts are locked, or in Challenge 9", () => {
    expect(nextGoal(state({ shifts: 8 }))).toBeNull();
    expect(nextGoal(state({ challenge: 9 }))).toBeNull();
  });
});

describe("goal metrics", () => {
  it("names the ordinal whose Markup reaches the goal", () => {
    expect(targetHtml(fresh(), 200)).toBe("ω<sup>2</sup>2");
    expect(targetHtml(state({ op: 300 }), 200)).toBe("✓");
  });

  it("measures progress on a logarithmic scale", () => {
    expect(progress(fresh(), 200)).toBe(0);
    expect(progress(state({ op: 1e4 }), 1e8)).toBeCloseTo(0.5, 4);
    expect(progress(state({ op: 300 }), 200)).toBe(1);
  });

  it("estimates real time from passive OP through the game clock", () => {
    expect(eta(fresh(), 200)).toBe(Infinity);
    expect(eta(state({ upgrades: [7] }), 2e4)).toBe(5000);
    expect(eta(state({ op: 300 }), 200)).toBe(0);
    const psi = state({ shifts: 7, factors: [...CORE.factorMax], ord: PSI_START });
    const idleEta = eta(psi, CORE.shiftCosts[7]);
    expect(idleEta).toBeGreaterThan(0);
    expect(Number.isFinite(idleEta)).toBe(true);
    expect(eta({ ...psi, upgrades: [2, 3] }, CORE.shiftCosts[7])).toBeLessThan(idleEta);
  });
});

describe("reveals", () => {
  it("lists only active decrementy modifiers after purchases and refunds", () => {
    const s = state({ challenge: 8 });
    expect(decrementyHint(s)).not.toMatch(/Dark Upgrade|Function/);
    s.dark.ups[1] = 1;
    s.sing.bought = [11, 22];
    expect(decrementyHint(s)).toContain("Dark Upgrade 2, Function 22");
    s.sing.bought = [];
    expect(decrementyHint(s)).not.toMatch(/Function/);
  });

  it("starts after the first milestone", () => {
    expect(begun(fresh())).toBe(false);
    expect(begun(state({ shifts: 1 }))).toBe(true);
    expect(begun(state({ markupUnlocked: true }))).toBe(true);
  });

  it("flags Incrementy only once it can buy something", () => {
    expect(incrementyReady(fresh())).toBe(false);
    expect(incrementyReady(state({ upgrades: [8] }))).toBe(false);
    expect(incrementyReady(state({ upgrades: [8], incrementy: new Decimal(1e3) }))).toBe(true);
  });
});

describe("ψ Markup text", () => {
  it("names the next ordinal only early in the ψ stage and only while Markup is pressed by hand", () => {
    const hand = state({ shifts: 7, factors: [...CORE.factorMax], ord: PSI_START, op: PSI_START, upgrades: [2, 3], autoMax: false, autoMarkup: false });
    expect(diagHtml(hand, Infinity)).toMatch(/^→ /);
    expect(diagHtml({ ...hand, autoMarkup: true }, Infinity)).toBe("");
    for (const units of [36, 72, 1e4, 1e9]) expect(diagHtml({ ...hand, ord: units * PSI_UNIT, op: units * PSI_UNIT }, Infinity)).toBe("");
  });
});

describe("header counter", () => {
  const passed = (patch: Partial<State> = {}, on = true): State => {
    const s = state(patch);
    s.playground.milestones.push("kirby-paris");
    s.settings.slowCounter = on;
    return s;
  };
  const psi = (ord: number, on = true): State => passed({ shifts: 7, ord }, on);
  const verse = (ord: number, on = true): State => {
    const s = passed({ shifts: 7 }, on);
    s.verse.active = true;
    s.verse.ord = new OmegaNum(ord);
    return s;
  };
  const full = (s: State, shown = liveShown(s)): string => counterHtml(s, shown)[0];
  const eq = (count: string): string => ` <span class="eq">= ${count}</span>`;

  it("opens once the hydra passes ψ(Ω) and stays open after resets", () => {
    expect(slowCounterOpen(fresh())).toBe(false);
    const s = passed({}, true);
    expect([slowCounterOpen(s), slowCounter(s)]).toEqual([true, true]);
    const locked = state({});
    locked.settings.slowCounter = true;
    expect(slowCounter(locked)).toBe(false);
    expect(full(locked)).toBe(full(fresh()));
  });

  it("keeps the Hardy expression while the switch is off", () => {
    expect(full(fresh())).toBe(`H<sub>0</sub>(10)${eq("10")}`);
    expect(full(state({ ord: 100 }))).toBe(`H<sub>ω<sup>2</sup></sub>(10)${eq("10,240")}`);
    expect(full(passed({ ord: 100 }, false))).toBe(full(state({ ord: 100 })));
    expect(full(psi(PSI_START, false))).toBe("H<sub>ψ(Ω)</sub>(3)");
    expect(full(verse(0, false))).toBe("H<sub>1</sub>(3)");
  });

  it("reads G of a plain hydra as its value in base b", () => {
    expect(full(passed())).toBe(`G<sub>0</sub>(10)${eq("0")}`);
    expect(full(passed({ ord: 100 }))).toBe(`G<sub>ω<sup>2</sup></sub>(10)${eq("100")}`);
    expect(full(passed({ ord: 27, shifts: 7 }))).toBe(`G<sub>ω<sup>ω</sup></sub>(3)${eq("27")}`);
    expect(full(passed({ ord: 27, over: 5, shifts: 7 }))).toBe(`G<sub>ω<sup>ω</sup>+5</sub>(3)${eq("32")}`);
    for (const [ord, shifts] of [[123456, 0], [987654321, 3], [3 ** 26 + 7, 7], [2 ** 40 + 1, 8 - 3]] as const) {
      expect(full(passed({ ord, shifts }))).toContain(eq(ord.toLocaleString("en-US")));
    }
    expect(full(passed({ ord: 1e200 }))).toContain(eq(bigText(new Decimal(1e200), true)));
  });

  it("reads G on the ψ scale while it is in reach and drops the number past it", () => {
    expect(full(psi(PSI_START))).toBe(`G<sub>ψ(Ω)</sub>(3)${eq("10<sup>10<sup>12.6</sup></sup>")}`);
    expect(full(psi(1e262))).toBe(full(psi(PSI_START)));
    expect(full(psi(PSI_START * 1.26))).toBe(`G<sub>ψ(Ω·ω)</sub>(3)${eq(bigText(slowTerm(psiTerm(PSI_START * 1.26), 3)!, true))}`);
    expect(full(psi(BHO))).toBe("G<sub>BHO</sub>(3)");
    expect(full(psi(PSI_START * 3 ** 3))).toBe("G<sub>ψ(Ω<sup>Ω</sup>)</sub>(3)");
  });

  it("reads G of the Incrementyverse ordinal, without a number once it is Ω", () => {
    expect(full(verse(0))).toBe(`G<sub>1</sub>(3)${eq("1")}`);
    expect(full(verse(4))).toBe(`G<sub>ω</sub>(3)${eq("3")}`);
    expect(full(verse(8))).toBe(`G<sub>ω<sup>2</sup></sub>(3)${eq("9")}`);
    expect(full(verse(12))).toBe(`G<sub>ψ(Ω)</sub>(3)${eq("10<sup>10<sup>12.6</sup></sup>")}`);
    expect(full(verse(Infinity))).toBe("G<sub>Ω</sub>(3)");
  });

  it("writes well-formed text in every stage, the number equal in both forms", () => {
    const states: State[] = [];
    for (const shifts of [0, 3, 5, 7]) for (let e = 0; e < 300; e += 7) states.push(passed({ shifts, ord: 10 ** e * 1.7, over: e % 3 }));
    for (let k = 0; k < MARKS.length; k++) for (const f of [1, 1.3, 2.1]) states.push(psi(PSI_START * 3 ** k * f));
    for (let k = 0; k < 80; k++) states.push(psi(BHO * (1 + k / 4)));
    for (let e = 0; e < 60; e += 0.5) states.push(verse(10 ** e));
    for (const s of states) {
      for (const on of [true, false]) {
        s.settings.slowCounter = on;
        const [a, b] = counterHtml(s, liveShown(s));
        for (const html of [a, b]) {
          expect(html.startsWith(on ? "G<sub>" : "H<sub>")).toBe(true);
          expect(html).not.toMatch(/NaN|undefined|null|Infinity|∞|\[object/);
          for (const tag of ["sub", "sup", "span"]) expect(html.split(`<${tag}`).length).toBe(html.split(`</${tag}>`).length);
          if (on) expect(html).not.toContain("≈");
        }
        expect(b.length).toBeLessThanOrEqual(a.length);
        expect(a.slice(a.indexOf(" <span"))).toBe(b.slice(b.indexOf(" <span")));
      }
    }
  });

  it("follows the number notation", () => {
    const s = passed({ ord: 1e18 });
    setNotation(1);
    const sci = full(s);
    setNotation(0);
    expect(sci).toContain(eq("1.00×10<sup>18</sup>"));
    expect(full(passed({ ord: 1e12 }))).toContain(eq("1,000,000,000,000"));
  });

  it("typesets Hardy results with scientific and engineering tower heights", () => {
    const s = state({ ord: 3110 });
    try {
      for (const notation of [1, 2]) {
        setNotation(notation);
        for (const html of counterHtml(s, liveShown(s))) {
          const result = html.match(/<span class="eq">(= H.*?)<\/span>$/)![1];
          expect(texHtml(result, false)).toContain('class="katex"');
        }
      }
    } finally {
      setNotation(0);
    }
  });

  it("starts off in older saves, opens from their milestones or achievements, and round-trips", () => {
    const old = deserialize(JSON.stringify({ ord: 5, settings: { confirmResets: false }, playground: { milestones: ["exponential"] } }));
    expect([old.settings.slowCounter, slowCounterOpen(old), old.settings.confirmResets]).toEqual([false, false, false]);
    expect(slowCounterOpen(deserialize(JSON.stringify({ playground: { milestones: ["kirby-paris"] } })))).toBe(true);
    expect(slowCounterOpen(deserialize(JSON.stringify({ records: { achievements: [1, 2, 3, 4, 5] } })))).toBe(true);
    const s = passed({ ord: 100 });
    const t = deserialize(serialize(s));
    expect([t.settings.slowCounter, slowCounterOpen(t), full(t)]).toEqual([true, true, full(s)]);
  });
});

describe("time away", () => {
  it("names the time, then gains, then totals", () => {
    const s = fresh();
    const before = holdings(s);
    expect(awayText(3600e3, before, s)).toBe(`Offline · ${duration(3600)}`);
    s.boosts = 5;
    s.op = 100;
    expect(awayText(3600e3, before, s, "Skip")).toBe(`Skip · ${duration(3600)} · +5 Factor Boosts · OP 100`);
  });
});
