import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enterOracle } from "../../src/game/oracle";
import { fresh } from "../../src/game/state";
import { OracleShow } from "../../src/view/oracle";

const DT = 1 / 60;
let prevDocument: typeof globalThis.document | undefined;

beforeAll(() => {
  prevDocument = globalThis.document;
  if (!globalThis.document) {
    const ctx = {
      font: "",
      fillStyle: "",
      textBaseline: "alphabetic",
      setTransform() {},
      clearRect() {},
      fillText() {},
      measureText: (t: string) => ({ width: Math.max(8, t.length * 7) }),
      save() {},
      restore() {},
    };
    const fakeDoc = {
      createElement: () => ({
        width: 0,
        height: 0,
        style: { cursor: "" },
        getContext: () => ctx,
      }),
    };
    Object.defineProperty(globalThis, "document", { value: fakeDoc, configurable: true, writable: true });
  }
});

afterAll(() => {
  if (prevDocument === undefined) {
    Reflect.deleteProperty(globalThis, "document");
  } else {
    Object.defineProperty(globalThis, "document", { value: prevDocument, configurable: true, writable: true });
  }
});

function makeShow(w = 800, h = 700, x = 0, y = 60): OracleShow {
  const canvas = { style: { cursor: "" } } as unknown as HTMLCanvasElement;
  const show = new OracleShow(canvas);
  show.setShown(true);
  show.setViewport({ x, y, w, h });
  return show;
}

describe("oracle stage layout", () => {
  it("keeps the machine left of the hydra, clear of the edges, across viewports", () => {
    for (const v of [
      { x: 0, y: 60, w: 1280, h: 800 },
      { x: 0, y: 100, w: 820, h: 700 },
      { x: 0, y: 100, w: 438, h: 550 },
      { x: 0, y: 100, w: 480, h: 330 },
      { x: 0, y: 60, w: 420, h: 560 },
    ]) {
      const show = makeShow(v.w, v.h, v.x, v.y);
      show.stepBounds(DT);
      expect(show.coreX - show.bezelRadius - 20).toBeGreaterThanOrEqual(v.x);
      expect(show.coreY - show.bezelRadius - 42).toBeGreaterThanOrEqual(v.y + 42);
      expect(show.outPortX).toBeLessThan(show.fromHydraX(v.x + v.w * 0.5));
      expect(show.hydraScale).toBeGreaterThan(0);
      expect(show.hydraScale).toBeLessThan(1);
    }
  });

  it("holds still while the bounds stay and moves finitely to new bounds", () => {
    const show = makeShow(960, 720, 12, 54);
    const at = [show.coreX, show.hydraOffsetX];
    for (let i = 0; i < 60; i++) show.stepBounds(DT);
    expect([show.coreX, show.hydraOffsetX]).toEqual(at);
    show.setViewport({ x: 12, y: 54, w: 1300, h: 720 });
    for (let i = 0; i < 240; i++) {
      show.stepBounds(DT);
      expect(Number.isFinite(show.coreX) && Number.isFinite(show.hydraOffsetX) && Number.isFinite(show.hydraScale)).toBe(true);
    }
    expect(show.coreX).toBeGreaterThan(at[0]);
  });

  it("round-trips screen and Hydra local coordinates", () => {
    const show = makeShow(960, 720, 12, 54);
    for (const [x, y] of [
      [120, 180],
      [480, 400],
      [810, 690],
    ]) {
      expect(show.fromHydraX(show.toHydraX(x))).toBeCloseTo(x, 9);
      expect(show.fromHydraY(show.toHydraY(y))).toBeCloseTo(y, 9);
    }
  });

  it("hit-tests the rings and the core", () => {
    for (const [w, h] of [
      [800, 700],
      [420, 560],
    ]) {
      const show = makeShow(w, h);
      expect(show.coreAt(show.coreX, show.coreY)).toBe(true);
      expect(show.ringAt(show.coreX + show.outerRadius, show.coreY)).toBe(3);
    }
  });

  it("updates the machine visuals across viewports", () => {
    const s = fresh();
    s.verse.active = true;
    s.verse.shifts = 10;
    enterOracle(s);
    for (const [w, h] of [
      [1280, 800],
      [800, 700],
      [420, 560],
    ]) {
      const show = makeShow(w, h, 0, 60);
      show.stepBounds(DT);
      show.update(s.oracle, DT, show.coreX, show.coreY, w * 0.5, 60 + h - 42);
      expect(Number.isFinite(show.coreX) && Number.isFinite(show.coreY)).toBe(true);
    }
  });
});
