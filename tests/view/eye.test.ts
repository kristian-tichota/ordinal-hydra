import { describe, expect, it } from "vitest";
import { EyeBrain, EyeDraw, type EyeInput, type Pen, Pose, REACH } from "../../src/view/eye";
import type { Act } from "../../src/view/eye/acts";
import { OUTLINE, RIM, fit, glowPad, outline } from "../../src/view/eye/pose";

const DT = 1 / 60;
const ACTS: Act[] = ["arrive", "write", "buy", "wake", "peek", "track", "ponder", "survey"];

function input(): EyeInput {
  return {
    cx: 0,
    cy: 0,
    L: 24,
    asleep: false,
    anticipation: 0,
    spin: 0,
    pointerX: 1e4,
    pointerY: 1e4,
    reach: 200,
    hoverRing: false,
    bead: false,
    beadX: 0,
    beadY: 0,
    topX: 60,
    topY: -120,
    eastX: 200,
    eastY: 0,
    points: new Float64Array([60, 0, 0, -90, -90, 60, 60, -120]),
    count: 4,
  };
}

describe("oracle lens eye", () => {
  it("keeps every outline vertex finite and inside the screen margin across all acts", () => {
    const buf = new Float64Array(OUTLINE);
    for (const act of ACTS) {
      const b = new EyeBrain();
      const f = input();
      if (act === "peek" || act === "wake") {
        f.asleep = true;
        for (let i = 0; i < 60; i++) b.update(f, DT);
      }
      if (act === "wake") f.asleep = false;
      b.play(act);
      for (let i = 0; i < 200; i++) {
        const p = b.update(f, DT);
        expect(Math.abs(p.hop) + Math.max(p.sx, p.sy)).toBeLessThanOrEqual(REACH + 1e-3);
        const m = Math.hypot(p.gx, p.gy);
        const k = m > 1e-6 ? Math.min(1, fit(p, p.gx / m, p.gy / m) / m) : 1;
        const gx = p.gx * k;
        const gy = p.gy * k;
        outline(p, 1, 1, glowPad(p, 1), buf);
        for (let j = 0; j < OUTLINE; j += 2) {
          const x = gx + buf[j];
          const y = gy + buf[j + 1];
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(Math.hypot(x, y)).toBeLessThanOrEqual(RIM + 1e-3);
        }
      }
    }
  });

  it("keeps the bent outline smooth and non-crossing across the smile range", () => {
    const p = new Pose();
    const buf = new Float64Array(OUTLINE);
    const half = OUTLINE / 2;
    for (const smile of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) {
      p.smile = smile;
      p.w = 1.1;
      p.h = smile < 0 ? 0.7 : 1.05;
      outline(p, 1, 1, 0, buf);
      let area = 0;
      for (let i = 0; i < OUTLINE; i += 2) {
        const j = (i + 2) % OUTLINE;
        area += buf[i] * buf[j + 1] - buf[j] * buf[i + 1];
      }
      expect(Math.abs(area)).toBeGreaterThan(0.01);
      for (let i = 2; i < half - 2; i += 2) {
        const topY = buf[i + 1];
        const botY = buf[OUTLINE - i - 1];
        expect(botY).toBeGreaterThan(topY);
      }
    }
  });

  it("renders every frame without invalid geometry across eager, hover, and sleep states", () => {
    const draw = new EyeDraw();
    const b = new EyeBrain();
    const f = input();
    const pen: Pen = {
      ellipse(x, y, rx, ry) {
        expect(Number.isFinite(x) && Number.isFinite(y) && rx >= 0 && ry >= 0).toBe(true);
      },
      poly(pts) {
        for (const v of pts) expect(Number.isFinite(v)).toBe(true);
      },
      moveTo(x, y) {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      },
      lineTo(x, y) {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      },
      fill(s) {
        expect(s.alpha === undefined || (s.alpha >= 0 && s.alpha <= 1)).toBe(true);
      },
      stroke(s) {
        expect(s.alpha === undefined || (s.alpha >= 0 && s.alpha <= 1)).toBe(true);
      },
    };
    f.anticipation = 1;
    for (let i = 0; i < 60; i++) draw.draw(pen, b.update(f, DT), 0, 0, 24, false);
    for (let i = 0; i < 15; i++) draw.draw(pen, b.update(f, DT), 0, 0, 10, true);
    f.anticipation = 0;
    f.pointerX = 40;
    f.pointerY = -30;
    f.hoverRing = true;
    for (let i = 0; i < 60; i++) draw.draw(pen, b.update(f, DT), 0, 0, 24, true);
    f.hoverRing = false;
    f.asleep = true;
    for (let i = 0; i < 90; i++) draw.draw(pen, b.update(f, DT), 0, 0, 24, false);
  });

  it("keeps the halo clear of the outer reticle ticks during eager and startled poses", () => {
    const draw = new EyeDraw();
    const check = (setup: (b: EyeBrain, f: EyeInput) => void, L: number): void => {
      const b = new EyeBrain();
      const f = input();
      f.L = L;
      setup(b, f);
      let sawHalo = false;
      let oy = 0;
      let path: number[] = [];
      let inHalo = false;
      let strokes = 0;
      let maxR = 0;
      let strokeW = 0;
      const pen: Pen = {
        ellipse() {
          path = [];
        },
        poly() {
          inHalo = false;
          path = [];
        },
        moveTo(x, y) {
          path.push(x, y);
        },
        lineTo(x, y) {
          path.push(x, y);
        },
        fill() {
          path = [];
        },
        stroke(s) {
          strokes += 1;
          if (strokes === 17) inHalo = true;
          if (inHalo) {
            sawHalo = true;
            strokeW = Math.max(strokeW, s.width);
            for (let i = 0; i < path.length; i += 2) maxR = Math.max(maxR, Math.hypot(path[i], path[i + 1] - oy));
          }
          path = [];
        },
      };
      for (let i = 0; i < 60; i++) {
        strokes = 0;
        inHalo = false;
        maxR = 0;
        strokeW = 0;
        const p = b.update(f, DT);
        oy = p.hop * L;
        draw.draw(pen, p, 0, 0, L, false);
        if (maxR > 0) expect(maxR + strokeW * 0.5).toBeLessThanOrEqual(0.82 * L * Math.max(p.sx, p.sy) + 0.05);
      }
      expect(sawHalo).toBe(true);
    };
    check((_b, f) => {
      f.anticipation = 1;
    }, 24);
    check((_b, f) => {
      f.anticipation = 1;
    }, 10);
    check((b) => b.event("buy"), 24);
  });

  it("holds still without dial spin, screen stretch, hop, shiver, or track under reduced motion", () => {
    const prev = globalThis.matchMedia;
    globalThis.matchMedia = (() => ({ matches: true })) as unknown as typeof matchMedia;
    try {
      const b = new EyeBrain();
      const f = input();
      f.anticipation = 1;
      f.spin = 1;
      b.play("write");
      for (let i = 0; i < 120; i++) {
        const p = b.update(f, DT);
        expect(p.clock).toBe(0);
        expect(p.sx).toBe(1);
        expect(p.sy).toBe(1);
        expect(p.hop).toBe(0);
      }
      b.play("track");
      b.update(f, DT);
      expect(b.mood).not.toBe("mesmerized by the spinning ring");
    } finally {
      globalThis.matchMedia = prev;
    }
  });

  it("ignores stationary startup pointer and cleanly resets pose across eager-to-write and sleep-wake transitions", () => {
    const b = new EyeBrain();
    const f = input();
    f.pointerX = 40;
    f.pointerY = -20;
    b.update(f, DT);
    expect(b.mood).toBe("looking around");

    f.pointerX = 1e4;
    f.pointerY = 1e4;
    f.anticipation = 1;
    for (let i = 0; i < 40; i++) b.update(f, DT);
    expect(b.pose.ring).toBeGreaterThan(0.3);
    f.anticipation = 0;
    b.event("write");
    for (let i = 0; i < 35; i++) b.update(f, DT);
    expect(b.pose.ring).toBeLessThan(0.12);

    f.asleep = true;
    for (let i = 0; i < 1200; i++) b.update(f, DT);
    f.asleep = false;
    for (let i = 0; i < 100; i++) b.update(f, DT);
    expect(b.mood).toBe("looking around");
  });

  it("completes survey cleanly with curious tilt and keeps awake acts free of positive squints", () => {
    const b = new EyeBrain();
    const f = input();
    b.play("survey");
    for (let i = 0; i < 60; i++) b.update(f, DT);
    f.count = 1;
    let sawTilt = false;
    for (let i = 0; i < 120; i++) {
      const p = b.update(f, DT);
      if (Math.abs(p.tilt) > 0.1) sawTilt = true;
      expect(p.smile).toBeLessThanOrEqual(0.01);
      expect(Number.isFinite(p.gx) && Number.isFinite(p.gy)).toBe(true);
    }
    expect(sawTilt).toBe(true);

    for (const act of ["arrive", "write", "buy", "track", "ponder"] as Act[]) {
      const a = new EyeBrain();
      const g = input();
      a.play(act);
      let maxTilt = 0;
      for (let i = 0; i < 180; i++) {
        const p = a.update(g, DT);
        expect(p.smile).toBeLessThanOrEqual(0.01);
        maxTilt = Math.max(maxTilt, Math.abs(p.tilt));
      }
      expect(maxTilt).toBeGreaterThan(0.1);
    }
  });

  it("keeps optical shutter hoods strictly inside the lens bezel and drives blinks, sleep, peek, eager, and warm poses", () => {
    const draw = new EyeDraw();
    const checkHoods = (p: Pose, L: number): void => {
      const oy = p.hop * L;
      const ax = L * p.sx;
      const ay = L * p.sy;
      let polyCount = 0;
      let sawHoods = 0;
      let sawBezel = false;
      let path: number[] = [];
      const pen: Pen = {
        ellipse(x, y, rx, ry) {
          path = [];
          if (polyCount >= 3 && Math.abs(x) < 1e-6 && Math.abs(y - oy) < 1e-6 && Math.abs(rx - ax) < 1e-6 && Math.abs(ry - ay) < 1e-6) sawBezel = true;
        },
        poly(pts) {
          polyCount += 1;
          path = [];
          if (!sawBezel && pts.length === 60) {
            sawHoods += 1;
            for (let i = 0; i < pts.length; i += 2) {
              const u = pts[i] / ax;
              const v = (pts[i + 1] - oy) / ay;
              expect(Number.isFinite(u) && Number.isFinite(v)).toBe(true);
              expect(u * u + v * v).toBeLessThanOrEqual(1 + 1e-4);
            }
          }
        },
        moveTo(x, y) {
          path.push(x, y);
        },
        lineTo(x, y) {
          path.push(x, y);
        },
        fill() {
          path = [];
        },
        stroke() {
          if (!sawBezel && sawHoods > 0) {
            for (let i = 0; i < path.length; i += 2) {
              const u = path[i] / ax;
              const v = (path[i + 1] - oy) / ay;
              expect(Number.isFinite(u) && Number.isFinite(v)).toBe(true);
              expect(u * u + v * v).toBeLessThanOrEqual(1 + 1e-4);
            }
          }
          path = [];
        },
      };
      draw.draw(pen, p, 0, 0, L, true);
      expect(sawBezel).toBe(true);
      const expectedHoods = (p.lidTop > 0.005 ? 1 : 0) + (p.lidBot > 0.005 ? 1 : 0);
      expect(sawHoods).toBe(expectedHoods);
    };

    const extreme = new Pose();
    for (const lidTop of [0, 0.18, 0.56, 1]) {
      for (const lidBot of [0, 0.28, 0.48, 1]) {
        for (const lidTilt of [-0.45, 0, 0.45]) {
          extreme.lidTop = lidTop;
          extreme.lidBot = lidBot;
          extreme.lidTilt = lidTilt;
          checkHoods(extreme, 24);
          checkHoods(extreme, 10);
          checkHoods(extreme, 8);
        }
      }
    }

    const b = new EyeBrain();
    const f = input();
    f.anticipation = 1;
    for (let i = 0; i < 60; i++) b.update(f, DT);
    expect(b.pose.lidTop).toBeLessThan(0.02);
    expect(b.pose.lidBot).toBeLessThan(0.02);

    f.anticipation = 0;
    b.blinkNow();
    let maxBlinkSum = 0;
    let minBlinkH = 1;
    for (let i = 0; i < 20; i++) {
      const p = b.update(f, DT);
      maxBlinkSum = Math.max(maxBlinkSum, p.lidTop + p.lidBot);
      minBlinkH = Math.min(minBlinkH, p.h);
      checkHoods(p, 24);
    }
    expect(maxBlinkSum).toBeGreaterThanOrEqual(0.96);
    expect(minBlinkH).toBeGreaterThan(0.8);

    f.asleep = true;
    for (let i = 0; i < 120; i++) b.update(f, DT);
    expect(b.pose.lidTop + b.pose.lidBot).toBeGreaterThanOrEqual(0.96);
    expect(b.pose.smile).toBe(0);
    expect(b.pose.finL).toBeLessThan(-0.9);
    expect(b.pose.finR).toBeLessThan(-0.9);
    checkHoods(b.pose, 24);

    b.play("peek");
    let peekSawOpen = false;
    let maxPeekFinDiff = 0;
    for (let i = 0; i < 120; i++) {
      const p = b.update(f, DT);
      if (p.lidTop < 0.28 && p.lidBot > 0.18 && Math.abs(p.lidTilt) > 0.15) peekSawOpen = true;
      maxPeekFinDiff = Math.max(maxPeekFinDiff, Math.abs(p.finL - p.finR));
      checkHoods(p, 24);
    }
    expect(peekSawOpen).toBe(true);
    expect(maxPeekFinDiff).toBeGreaterThan(0.6);

    const w = new EyeBrain();
    const wf = input();
    w.play("write");
    let sawWarm = false;
    let maxSplay = 0;
    for (let i = 0; i < 110; i++) {
      const p = w.update(wf, DT);
      if (p.lidBot > 0.22 && p.lidTop < 0.05) sawWarm = true;
      maxSplay = Math.max(maxSplay, p.finSplay);
      expect(p.smile).toBe(0);
    }
    expect(sawWarm).toBe(true);
    expect(maxSplay).toBeGreaterThan(0.5);
  });

  it("keeps articulated sensor fins strictly inside the collar band and clear of cardinal struts at L=8, L=10, and L=24", () => {
    const draw = new EyeDraw();
    const verifyFins = (p: Pose, L: number, coreR: number, firstInner: number): void => {
      const rLo = coreR + 0.3;
      const rHi = Math.min(Math.max(coreR + 2.5, firstInner - 2.0), coreR + L * 0.95) + 1e-3;
      let sawFins = 0;
      const checkPt = (x: number, y: number): void => {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
        const r = Math.hypot(x, y);
        expect(r).toBeGreaterThanOrEqual(rLo);
        expect(r).toBeLessThanOrEqual(rHi);
        expect(y).toBeLessThan(0);
        const a = Math.atan2(y, x);
        expect(Math.abs(a + Math.PI * 0.5)).toBeGreaterThanOrEqual(0.14);
        expect(Math.abs(a)).toBeGreaterThanOrEqual(0.14);
        expect(Math.abs(a + Math.PI)).toBeGreaterThanOrEqual(0.14);
      };
      const pen: Pen = {
        ellipse() {},
        poly(pts) {
          if (pts.length === 26) {
            sawFins += 1;
            for (let i = 0; i < pts.length; i += 2) checkPt(pts[i], pts[i + 1]);
          }
        },
        moveTo() {},
        lineTo() {},
        fill() {},
        stroke() {},
      };
      draw.draw(pen, p, 0, 0, L, true, coreR, firstInner);
      expect(sawFins).toBe(2);
    };

    const configs = [
      { L: 8, coreR: 15.84, firstInner: 36 },
      { L: 10, coreR: 16.1, firstInner: 36 },
      { L: 10, coreR: 16.1, firstInner: 20.6 },
      { L: 24, coreR: 38.7, firstInner: 61 },
    ];
    for (const act of ACTS) {
      const b = new EyeBrain();
      const f = input();
      if (act === "peek" || act === "wake") {
        f.asleep = true;
        for (let i = 0; i < 60; i++) b.update(f, DT);
      }
      if (act === "wake") f.asleep = false;
      b.play(act);
      for (let i = 0; i < 150; i += 5) {
        for (let k = 0; k < 5; k++) b.update(f, DT);
        for (const c of configs) verifyFins(b.pose, c.L, c.coreR, c.firstInner);
      }
    }

    const pb = new EyeBrain();
    const pf = input();
    pb.play("ponder");
    let minDiff = 0;
    let maxDiff = 0;
    for (let i = 0; i < 150; i++) {
      const p = pb.update(pf, DT);
      minDiff = Math.min(minDiff, p.finL - p.finR);
      maxDiff = Math.max(maxDiff, p.finL - p.finR);
    }
    expect(minDiff).toBeLessThan(-0.5);
    expect(maxDiff).toBeGreaterThan(0.5);

    const eb = new EyeBrain();
    const ef = input();
    ef.anticipation = 1;
    for (let i = 0; i < 80; i++) eb.update(ef, DT);
    expect(eb.pose.finL).toBeGreaterThan(0.8);
    expect(eb.pose.finR).toBeGreaterThan(0.8);
    expect(eb.pose.finSplay).toBeLessThan(-0.4);
  });

  it("holds fins steady without rapid shiver or write bob under reduced motion", () => {
    const prev = globalThis.matchMedia;
    globalThis.matchMedia = (() => ({ matches: true })) as unknown as typeof matchMedia;
    try {
      const b = new EyeBrain();
      const f = input();
      f.anticipation = 1;
      for (let i = 0; i < 150; i++) b.update(f, DT);
      const refL = b.pose.finL;
      const refR = b.pose.finR;
      for (let i = 0; i < 40; i++) {
        b.update(f, DT);
        expect(Math.abs(b.pose.finL - refL)).toBeLessThan(0.005);
        expect(Math.abs(b.pose.finR - refR)).toBeLessThan(0.005);
      }
    } finally {
      globalThis.matchMedia = prev;
    }
  });

  it("opens cleanly before wake blink, avoids eager-to-write fin dips, and guards non-finite step", () => {
    const wb = new EyeBrain();
    const wf = input();
    wf.asleep = true;
    for (let i = 0; i < 120; i++) wb.update(wf, DT);
    wf.asleep = false;
    let minOpenBeforeBlink = Infinity;
    let sawWakeBlink = false;
    let minFinDuringHold = Infinity;
    for (let i = 0; i < 72; i++) {
      const p = wb.update(wf, DT);
      const t = (i + 1) * DT;
      const sum = p.lidTop + p.lidBot;
      if (t < 0.55) minOpenBeforeBlink = Math.min(minOpenBeforeBlink, sum);
      if (t >= 0.55 && sum >= 0.96) sawWakeBlink = true;
      if (t >= 0.45 && t <= 1.05) minFinDuringHold = Math.min(minFinDuringHold, p.finL, p.finR);
    }
    expect(minOpenBeforeBlink).toBeLessThan(0.25);
    expect(sawWakeBlink).toBe(true);
    expect(minFinDuringHold).toBeGreaterThan(0.3);

    const eb = new EyeBrain();
    const ef = input();
    ef.anticipation = 1;
    for (let i = 0; i < 90; i++) eb.update(ef, DT);
    ef.anticipation = 0;
    eb.event("write");
    for (let i = 0; i < 14; i++) {
      const p = eb.update(ef, DT);
      expect(p.finL).toBeGreaterThan(0.75);
      expect(p.finR).toBeGreaterThan(0.75);
    }

    const gb = new EyeBrain();
    const gf = input();
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const p = gb.update(gf, bad);
      for (const v of [p.gx, p.gy, p.w, p.h, p.tilt, p.lidTop, p.lidBot, p.lidTilt, p.finL, p.finR, p.finSplay, p.glow]) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });
});
