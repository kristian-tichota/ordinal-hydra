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
});
