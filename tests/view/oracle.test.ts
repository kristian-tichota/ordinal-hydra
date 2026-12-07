import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enterOracle } from "../../src/game/oracle";
import { fresh } from "../../src/game/state";
import { OracleShow, type OracleStation } from "../../src/view/oracle";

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

function settle(show: OracleShow, station: OracleStation, steps = 180): void {
  show.setStation(station);
  for (let i = 0; i < steps; i++) show.stepPan(DT);
}

describe("oracle three-view camera", () => {
  it("converges smoothly across all three views without NaN or overshoot", () => {
    const show = makeShow(800, 700);

    show.setStation(2);
    let prevPan = show.cameraPan;
    let prevOver = show.cameraOver;
    for (let i = 0; i < 180; i++) {
      show.stepPan(DT);
      expect(Number.isFinite(show.cameraPan)).toBe(true);
      expect(Number.isFinite(show.cameraOver)).toBe(true);
      expect(show.cameraPan).toBeGreaterThanOrEqual(prevPan - 1e-12);
      expect(show.cameraPan).toBeLessThanOrEqual(0.5);
      expect(show.cameraOver).toBeGreaterThanOrEqual(prevOver - 1e-12);
      expect(show.cameraOver).toBeLessThanOrEqual(1);
      prevPan = show.cameraPan;
      prevOver = show.cameraOver;
    }
    expect(show.cameraPan).toBe(0.5);
    expect(show.cameraOver).toBe(1);

    show.setStation(1);
    prevPan = show.cameraPan;
    prevOver = show.cameraOver;
    for (let i = 0; i < 180; i++) {
      show.stepPan(DT);
      expect(show.cameraPan).toBeGreaterThanOrEqual(prevPan - 1e-12);
      expect(show.cameraPan).toBeLessThanOrEqual(1);
      expect(show.cameraOver).toBeLessThanOrEqual(prevOver + 1e-12);
      expect(show.cameraOver).toBeGreaterThanOrEqual(0);
      prevPan = show.cameraPan;
      prevOver = show.cameraOver;
    }
    expect(show.cameraPan).toBe(1);
    expect(show.cameraOver).toBe(0);

    show.setStation(0);
    prevPan = show.cameraPan;
    for (let i = 0; i < 180; i++) {
      show.stepPan(DT);
      expect(show.cameraPan).toBeLessThanOrEqual(prevPan + 1e-12);
      expect(show.cameraPan).toBeGreaterThanOrEqual(0);
      expect(show.cameraOver).toBe(0);
      prevPan = show.cameraPan;
    }
    expect(show.cameraPan).toBe(0);
    expect(show.cameraOver).toBe(0);
  });

  it("handles mid-transition reversals cleanly without overshoot or non-finite values", () => {
    const show = makeShow(1000, 720);

    show.setStation(1);
    for (let i = 0; i < 15; i++) show.stepPan(DT);
    expect(show.cameraPan).toBeGreaterThan(0);
    expect(show.cameraPan).toBeLessThan(1);

    show.setStation(2);
    for (let i = 0; i < 12; i++) {
      show.stepPan(DT);
      expect(show.cameraPan).toBeGreaterThanOrEqual(0);
      expect(show.cameraPan).toBeLessThanOrEqual(1);
      expect(show.cameraOver).toBeGreaterThanOrEqual(0);
      expect(show.cameraOver).toBeLessThanOrEqual(1);
    }

    show.setStation(0);
    for (let i = 0; i < 180; i++) {
      show.stepPan(DT);
      expect(Number.isFinite(show.cameraPan)).toBe(true);
      expect(Number.isFinite(show.cameraOver)).toBe(true);
      expect(Number.isFinite(show.hydraScale)).toBe(true);
      expect(Number.isFinite(show.hydraOffsetX)).toBe(true);
      expect(Number.isFinite(show.hydraOffsetY)).toBe(true);
      expect(show.cameraPan).toBeGreaterThanOrEqual(0);
      expect(show.cameraOver).toBeGreaterThanOrEqual(0);
    }
    expect(show.cameraPan).toBe(0);
    expect(show.cameraOver).toBe(0);
  });

  it("keeps Both and Oracle layouts clear of edges, dial ticks, and camera pill across viewports", () => {
    const viewports = [
      { x: 0, y: 60, w: 1280, h: 800 },
      { x: 0, y: 100, w: 820, h: 700 },
      { x: 0, y: 100, w: 438, h: 550 },
      { x: 0, y: 100, w: 480, h: 330 },
      { x: 0, y: 60, w: 420, h: 560 },
    ];
    for (const v of viewports) {
      const show = makeShow(v.w, v.h, v.x, v.y);
      settle(show, 2);
      const hydraCenterX = show.fromHydraX(v.x + v.w * 0.5);
      expect(show.coreX - show.bezelRadius - 20).toBeGreaterThanOrEqual(v.x);
      expect(show.coreY - show.bezelRadius - 42).toBeGreaterThanOrEqual(v.y + 42);
      expect(show.outPortX).toBeLessThan(hydraCenterX);
      expect(show.hydraScale).toBeGreaterThan(0);
      expect(show.hydraScale).toBeLessThan(1);
      expect(show.hydraVisible).toBe(true);

      settle(show, 1);
      expect(show.coreX - show.bezelRadius - 20).toBeGreaterThanOrEqual(v.x);
      expect(show.coreY - show.bezelRadius - 42).toBeGreaterThanOrEqual(v.y + 42);
    }
  });

  it("round-trips screen and Hydra local coordinates across all views and mid-transition", () => {
    const show = makeShow(960, 720, 12, 54);
    const points = [
      [120, 180],
      [480, 400],
      [810, 690],
    ];
    const check = (): void => {
      for (const [x, y] of points) {
        expect(show.fromHydraX(show.toHydraX(x))).toBeCloseTo(x, 9);
        expect(show.fromHydraY(show.toHydraY(y))).toBeCloseTo(y, 9);
        expect(show.toHydraX(show.fromHydraX(x))).toBeCloseTo(x, 9);
        expect(show.toHydraY(show.fromHydraY(y))).toBeCloseTo(y, 9);
      }
    };

    check();
    show.setStation(2);
    for (let i = 0; i < 12; i++) show.stepPan(DT);
    check();
    settle(show, 2);
    check();
    show.setStation(1);
    for (let i = 0; i < 12; i++) show.stepPan(DT);
    check();
    settle(show, 1);
    check();
  });

  it("hit-tests rings and core in Oracle and Both views and rejects them in Hydra view", () => {
    for (const [w, h] of [
      [800, 700],
      [420, 560],
    ]) {
      const show = makeShow(w, h);
      expect(show.coreAt(show.coreX, show.coreY)).toBe(false);
      expect(show.ringAt(show.coreX + show.outerRadius, show.coreY)).toBe(0);

      settle(show, 1);
      expect(show.coreAt(show.coreX, show.coreY)).toBe(true);
      expect(show.ringAt(show.coreX + show.outerRadius, show.coreY)).toBe(3);
      expect(show.hydraVisible).toBe(false);

      settle(show, 2);
      expect(show.coreAt(show.coreX, show.coreY)).toBe(true);
      expect(show.ringAt(show.coreX + show.outerRadius, show.coreY)).toBe(3);
      expect(show.hydraVisible).toBe(true);
    }
  });

  it("updates Oracle visuals cleanly across all three views and viewports", () => {
    const s = fresh();
    s.verse.active = true;
    s.verse.shifts = 10;
    enterOracle(s);
    const o = s.oracle;
    for (const [w, h] of [
      [1280, 800],
      [800, 700],
      [420, 560],
    ]) {
      const show = makeShow(w, h, 0, 60);
      for (const station of [0, 2, 1] as const) {
        settle(show, station);
        show.update(o, DT, show.coreX, show.coreY, w * 0.5, 60 + h - 42);
        expect(Number.isFinite(show.coreX)).toBe(true);
        expect(Number.isFinite(show.coreY)).toBe(true);
      }
    }
  });

  it("restores default Hydra camera state on reset and cycles stations on toggle", () => {
    const show = makeShow(900, 700);
    expect(show.targetStation).toBe(0);
    show.toggleStation();
    expect(show.targetStation).toBe(2);
    show.toggleStation();
    expect(show.targetStation).toBe(1);
    show.toggleStation();
    expect(show.targetStation).toBe(0);

    settle(show, 2);
    expect(show.cameraOver).toBe(1);
    expect(show.hydraScale).toBeLessThan(1);

    show.reset();
    expect(show.targetStation).toBe(0);
    expect(show.cameraPan).toBe(0);
    expect(show.cameraOver).toBe(0);
    expect(show.hydraScale).toBe(1);
    expect(show.hydraOffsetX).toBe(0);
    expect(show.hydraOffsetY).toBe(0);
  });
});
