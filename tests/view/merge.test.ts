import { describe, expect, it } from "vitest";
import { Motion } from "../../src/view/motion";
import { DYING, FREE, LIVE, SLOTS, Slots } from "../../src/view/slots";
import { TreeBuf, buildNumber } from "../../src/view/tree";

describe("fold merges", () => {
  type Node = [parent: number, key: number, x: number, y: number, times?: number, twin?: number, stub?: number, queue?: number, mirror?: number];
  const SPLIT: Node[] = [
    [0, 11, 0, -100],
    [1, 21, -60, -200],
    [1, 22, 60, -200, 1, 2],
    [2, 31, -90, -290],
    [2, 32, -30, -290],
    [3, 41, 30, -290],
    [3, 42, 90, -290],
    [1, 50, 160, -170],
  ];
  const FOLDED: Node[] = [
    [0, 11, 0, -100],
    [1, 21, 0, -200, 2],
    [2, 31, -30, -290],
    [2, 32, 30, -290],
  ];

  function fill(buf: TreeBuf, nodes: Node[]): void {
    buf.reset();
    for (const [p, key, x, y, times = 1, twin = -1, stub = 0, queue = 0, mirror = -1] of nodes) {
      const i = buf.push(p, 0, key);
      buf.kids[p]++;
      buf.times[i] = times;
      buf.twin[i] = twin;
      buf.stub[i] = stub;
      buf.queue[i] = queue;
      buf.mirror[i] = mirror;
      buf.x[i] = x;
      buf.y[i] = y;
    }
    const place = new Uint8Array(buf.count);
    for (let i = 0; i < buf.count; i++) {
      place[i] = buf.queue[i] > 0 ? buf.queue[i] : buf.mirror[i] >= 0 ? place[buf.parent[i]] : 0;
      buf.radius[i] = (i === 0 ? 20 : buf.kids[i] > 0 ? 5 : 15) * 0.76 ** place[i];
      buf.thick[i] = 6 * 0.76 ** place[i];
    }
  }

  function setup(first: Node[], fuse = true) {
    const buf = new TreeBuf();
    const slots = new Slots();
    const motion = new Motion();
    const lean = new Float64Array(SLOTS);
    const reach = new Float32Array(SLOTS);
    let time = 0;
    const step = (frames: number, each?: () => void) => {
      for (let f = 0; f < frames; f++, time += 1 / 60) {
        motion.step(slots, 1 / 60, time, lean, reach);
        each?.();
      }
    };
    const slot = (key: number, state = LIVE) => {
      for (let s = 0; s < SLOTS; s++) if (slots.state[s] === state && slots.key[s] === key) return s;
      return -1;
    };
    fill(buf, first);
    slots.match(buf, fuse);
    step(90);
    return { buf, slots, step, slot };
  }

  it("slides a folding copy onto the copy that stays, joint by joint, and releases it there", () => {
    const { buf, slots, step, slot } = setup(SPLIT);
    fill(buf, FOLDED);
    slots.match(buf, true);
    const leaving = [22, 41, 42].map((k) => slot(k, DYING));
    const partners = [21, 31, 32].map((k) => slot(k));
    expect(leaving.every((s) => s >= 0)).toBe(true);
    leaving.forEach((s, k) => expect(slots.into[s]).toBe(partners[k]));
    expect(slots.into[slot(50, DYING)]).toBe(-1);
    const startY = leaving.map((s) => slots.y[s]);
    const gap = leaving.map(() => Infinity);
    step(66, () =>
      leaving.forEach((s, k) => {
        if (slots.state[s] !== DYING) return;
        const t = partners[k];
        expect(slots.y[s]).toBeGreaterThanOrEqual(Math.min(startY[k], slots.y[t]) - 4);
        gap[k] = Math.hypot(slots.x[s] - slots.x[t], slots.y[s] - slots.y[t]);
      }),
    );
    for (const s of leaving) expect(slots.state[s]).toBe(FREE);
    for (const g of gap) expect(g).toBeLessThan(6);
  });

  it("starts a split copy on the copy it splits from, then springs it out", () => {
    const { buf, slots, step, slot } = setup(FOLDED);
    fill(buf, SPLIT);
    slots.match(buf, true);
    const pairs = [
      [22, 21],
      [41, 31],
      [42, 32],
    ].map(([c, t]) => [slot(c), slot(t)]);
    for (const [c, t] of pairs) {
      for (const f of ["x", "y", "turn", "bend", "len", "radius"] as const) expect(slots[f][c]).toBeCloseTo(slots[f][t], 6);
    }
    step(120);
    expect(Math.hypot(slots.x[pairs[0][0]] - 60, slots.y[pairs[0][0]] + 200)).toBeLessThan(10);
    expect(Math.hypot(slots.x[pairs[1][0]] - 30, slots.y[pairs[1][0]] + 290)).toBeLessThan(12);
  });

  it("keeps folds and splits plain without fusing", () => {
    const { buf, slots, slot } = setup(SPLIT, false);
    fill(buf, FOLDED);
    slots.match(buf, false);
    for (const k of [22, 41, 42]) expect(slots.into[slot(k, DYING)]).toBe(-1);
    fill(buf, SPLIT);
    slots.match(buf, false);
    const c = slot(22);
    expect([slots.x[c], slots.y[c]]).toEqual([slots.x[slot(11)], slots.y[slot(11)]]);
  });

  it("keeps a copy on its partner while the partner dies, then lets it retract", () => {
    const { buf, slots, step, slot } = setup(SPLIT);
    fill(buf, FOLDED);
    slots.match(buf, true);
    step(10);
    const copy = slot(22, DYING);
    const partner = slot(21);
    const gap = () => Math.hypot(slots.x[copy] - slots.x[partner], slots.y[copy] - slots.y[partner]);
    let last = gap();
    fill(buf, [[0, 11, 0, -100]]);
    slots.match(buf, true);
    let attached = 0;
    step(90, () => {
      if (slots.state[partner] === FREE || slots.state[copy] === FREE) return;
      attached++;
      expect(slots.into[copy]).toBe(partner);
      expect(gap()).toBeLessThanOrEqual(last + 1e-3);
      last = gap();
    });
    expect(attached).toBeGreaterThan(5);
    expect(slots.state[copy]).toBe(FREE);
  });

  it("retracts a branch into the stub it folds into, and a stub does not draw growth", () => {
    const BRANCH: Node[] = [
      [0, 11, 0, -100],
      [1, 21, -60, -200],
      [2, 31, -90, -290],
      [2, 32, -30, -290],
      [1, 50, 80, -180],
    ];
    for (const grown of [true, false]) {
      const { buf, slots, step, slot } = setup(BRANCH);
      const kids = [31, 32].map((k) => slot(k));
      const stub: Node = [1, 21, -60, -200, 2, -1, 1];
      fill(buf, grown ? [[0, 11, 0, -100], stub, [1, 60, 60, -200], [3, 61, 60, -290]] : [[0, 11, 0, -100], stub]);
      slots.match(buf, true);
      for (const s of kids) expect(slots.into[s]).toBe(-1);
      if (!grown) expect(slots.into[slot(50, DYING)]).toBe(-1);
      const b = slot(21);
      step(40, () => kids.forEach((s) => slots.state[s] === DYING && expect(Math.hypot(slots.x[s] - slots.x[b], slots.y[s] - slots.y[b])).toBeLessThan(100)));
      for (const s of kids) expect(slots.state[s]).toBe(FREE);
    }
  });

  const PAIR: Node[] = [
    [0, 11, 0, -100],
    [1, 21, -60, -200],
    [1, 22, 60, -200, 1, 2],
    [2, 31, -60, -290],
    [3, 41, 60, -290],
  ];
  const QUEUED: Node[] = [
    [0, 11, 0, -100],
    [1, 21, -10, -200],
    [1, 22, 25, -186, 1, 2, 0, 1, 2],
    [2, 31, -10, -290],
    [3, 41, 30, -255, 1, -1, 0, 0, 4],
  ];
  const ONE: Node[] = [
    [0, 11, 0, -100],
    [1, 21, -10, -200, 2],
    [2, 31, -10, -290],
  ];

  it("springs a copy between its split and queued places without a birth, death, or jump", () => {
    const { buf, slots, step, slot } = setup(PAIR);
    const copy = [22, 41].map((k) => slot(k));
    for (const [nodes, place] of [
      [QUEUED, 1],
      [PAIR, 0],
    ] as const) {
      fill(buf, nodes);
      slots.match(buf, true);
      expect([22, 41].map((k) => slot(k))).toEqual(copy);
      for (let s = 0; s < SLOTS; s++) expect(slots.state[s]).not.toBe(DYING);
      expect(Array.from(copy, (s) => slots.recede[s])).toEqual([place, place]);
      expect(slots.fronted[slot(21)]).toBe(place);
      if (place) expect(slots.mirrorOf[copy[1]]).toBe(slot(31));
      const last = copy.map((s) => [slots.x[s], slots.y[s], slots.radius[s], slots.width[s]]);
      step(90, () =>
        copy.forEach((s, k) => {
          const now = [slots.x[s], slots.y[s], slots.radius[s], slots.width[s]];
          expect(Math.hypot(now[0] - last[k][0], now[1] - last[k][1])).toBeLessThan(6);
          expect(Math.abs(now[2] - last[k][2]) + Math.abs(now[3] - last[k][3])).toBeLessThan(0.5);
          last[k] = now;
        }),
      );
      const rest = nodes[4];
      expect(Math.hypot(slots.x[copy[1]] - rest[2], slots.y[copy[1]] - rest[3])).toBeLessThan(12);
    }
  });

  it("lets a receding copy sway on its own springs, trailing the front", () => {
    const { buf, slots, step, slot } = setup(PAIR);
    fill(buf, QUEUED);
    slots.match(buf, true);
    step(120);
    const [front, copy] = [slot(21), slot(22)];
    const off = (s: number) => slots.turn[s] - slots.restSeg[s];
    let sway = 0;
    let apart = 0;
    const first = off(copy);
    step(180, () => {
      sway = Math.max(sway, Math.abs(off(copy) - first));
      apart = Math.max(apart, Math.abs(off(copy) - off(front) - (first - off(front))));
    });
    expect(sway).toBeGreaterThan(0.005);
    expect(apart).toBeGreaterThan(0.002);
  });

  it("retracts a copy leaving the queue, and grows a new one from the joint", () => {
    const { buf, slots, step, slot } = setup(PAIR);
    fill(buf, QUEUED);
    slots.match(buf, true);
    step(90);
    fill(buf, ONE);
    slots.match(buf, true);
    expect(slots.into[slot(22, DYING)]).toBe(-1);
    step(90);
    fill(buf, QUEUED);
    slots.match(buf, true);
    const [c, joint] = [slot(22), slot(11)];
    expect([slots.x[c], slots.y[c], slots.len[c]]).toEqual([slots.x[joint], slots.y[joint], 0]);
  });

  it("adds a nested queue place to the place of the copy it sits in", () => {
    const { slots, slot } = setup([
      [0, 11, 0, -100],
      [1, 21, -40, -200],
      [2, 31, -40, -290],
      [2, 32, -30, -270, 1, 3, 0, 1, 3],
      [1, 22, -10, -185, 1, 2, 0, 1, 2],
      [5, 41, -10, -265, 1, -1, 0, 0, 3],
      [5, 42, -5, -250, 1, -1, 0, 1, 4],
    ]);
    expect([21, 31, 32, 22, 41, 42].map((k) => slots.recede[slot(k)])).toEqual([0, 0, 1, 1, 1, 2]);
  });

  const queue = (times: number, back: boolean): Node[] => [
    [0, 11, 0, -100],
    [1, 21, -40, -200, times],
    [2, 31, -40, -290],
    [1, 22, -10, -185, 1, 2, 0, 1, 2],
    [4, 41, -5, -255, 1, -1, 0, 0, 3],
    ...(back
      ? ([
          [1, 23, 10, -175, 1, 2, 0, 2, 2],
          [6, 43, 15, -235, 1, -1, 0, 0, 3],
        ] as Node[])
      : []),
  ];
  const HEADS: Node[] = [
    [1, 50, 80, -170],
    [1, 51, 110, -160],
  ];

  it("fuses heads a carry removes into a grown queue front, which swells once", () => {
    const { buf, slots, step, slot } = setup([...queue(1, false), ...HEADS]);
    fill(buf, queue(2, false));
    slots.match(buf, true);
    const [front, tip, copy] = [slot(21), slot(31), slot(22)];
    for (const k of [50, 51]) expect(slots.into[slot(k, DYING)]).toBe(tip);
    expect(slots.growth[front]).toBeGreaterThan(1);
    expect(slots.growth[tip]).toBeGreaterThan(1);
    expect(Math.abs(slots.growth[copy])).toBeLessThan(1);
    let peak = 0;
    step(30, () => (peak = Math.max(peak, slots.radius[tip] / slots.restRadius[tip])));
    expect(peak).toBeGreaterThan(1.05);
    expect(peak).toBeLessThan(1.15);
    expect(slots.radius[tip] / slots.restRadius[tip]).toBeLessThan(1.05);
  });

  it("lets the front stand for a copy the queue gains, which grows out from the joint", () => {
    const { buf, slots, slot } = setup([...queue(1, false), ...HEADS]);
    fill(buf, queue(1, true));
    slots.match(buf, true);
    const [added, joint] = [slot(23), slot(11)];
    for (const k of [50, 51]) expect(slots.into[slot(k, DYING)]).toBe(slot(31));
    expect(slots.growth[slot(21)]).toBeGreaterThan(1);
    expect([slots.x[added], slots.y[added], slots.len[added]]).toEqual([slots.x[joint], slots.y[joint], 0]);
  });

  it("retracts a receding copy that leaves the queue toward its joint instead of the front", () => {
    const { buf, slots, step, slot } = setup(queue(1, true));
    fill(buf, queue(2, false));
    slots.match(buf, true);
    const copy = slot(23, DYING);
    const [joint, front] = [slot(11), slot(21)];
    expect([slots.into[copy], slots.fusing[copy]]).toEqual([-1, 0]);
    const gap = (a: number, b: number) => Math.hypot(slots.x[a] - slots.x[b], slots.y[a] - slots.y[b]);
    const reach = gap(copy, joint);
    const apart = gap(copy, front);
    let least = Infinity;
    step(60, () => {
      if (slots.state[copy] !== DYING) return;
      expect(gap(copy, joint)).toBeLessThanOrEqual(reach + 1);
      least = Math.min(least, gap(copy, front));
    });
    expect(least).toBeGreaterThan(apart * 0.5);
    expect(slots.state[copy]).toBe(FREE);
  });

  it("counts the receding copies each front stands before, so its label gives the whole run", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    const slots = new Slots();
    buildNumber(buf, 98769, 0, 10);
    slots.match(buf, true);
    const totals: number[] = [];
    for (let s = 0; s < SLOTS; s++) if (slots.state[s] === LIVE && slots.fronted[s] > 0 && slots.depth[s] === 1) totals.push(slots.copies[s] + slots.fronted[s]);
    expect(totals.length).toBeGreaterThan(0);
    for (const n of totals) expect([6, 7, 8, 9]).toContain(n);
  });

  it("caps fusing depth so dying branches do not shoot out to deep tips", () => {
    const DEEP_BEFORE: Node[] = [
      [0, 10, -80, -100, 2],
      [1, 11, -80, -200],
      [2, 12, -80, -300],
      [3, 13, -80, -400],
      [0, 20, 80, -100],
      [5, 21, 80, -190],
    ];
    const DEEP_AFTER: Node[] = [
      [0, 10, -80, -100, 3],
      [1, 11, -80, -200],
      [2, 12, -80, -300],
      [3, 13, -80, -400],
    ];
    const { buf, slots, step, slot } = setup(DEEP_BEFORE);
    fill(buf, DEEP_AFTER);
    slots.match(buf, true);
    const dyingKnot = slot(20, DYING);
    expect(slots.into[dyingKnot]).toBe(slot(10));
    let maxLen = 0;
    step(40, () => {
      if (slots.state[dyingKnot] === DYING) maxLen = Math.max(maxLen, slots.len[dyingKnot]);
    });
    expect(maxLen).toBeLessThan(200);
  });

  it("keeps merging children attached in joint space when a front swings and shrinks", () => {
    const WIDE: Node[] = [
      [0, 10, 150, -80],
      [1, 11, 270, -140],
      [1, 12, 230, -190],
      [0, 20, -150, -80, 1, 1],
      [4, 21, -270, -140],
      [4, 22, -230, -190],
    ];
    const CENTERED: Node[] = [
      [0, 10, 0, -90, 2],
      [1, 11, -30, -170],
      [1, 12, 30, -170],
    ];
    const { buf, slots, step, slot } = setup(WIDE);
    fill(buf, CENTERED);
    slots.match(buf, true);
    const leaving = [20, 21, 22].map((k) => slot(k, DYING));
    let maxChildLen = 0;
    let parentVanishedEarly = false;
    step(66, () => {
      if (slots.state[leaving[0]] === DYING && slots.radius[leaving[0]] < 0.5 && slots.state[leaving[1]] === DYING && slots.radius[leaving[1]] > 4) {
        parentVanishedEarly = true;
      }
      for (const c of [leaving[1], leaving[2]]) {
        if (slots.state[c] === DYING) maxChildLen = Math.max(maxChildLen, Math.hypot(slots.x[c] - slots.x[leaving[0]], slots.y[c] - slots.y[leaving[0]]));
      }
    });
    expect(parentVanishedEarly).toBe(false);
    expect(maxChildLen).toBeLessThan(150);
    for (const s of leaving) expect(slots.state[s]).toBe(FREE);
  });

  it("fuses carried receding copies into a new or grown head instead of retracting them", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    const slots = new Slots();
    const motion = new Motion();
    const lean = new Float64Array(SLOTS);
    const reach = new Float32Array(SLOTS);
    const step = (frames: number) => {
      for (let f = 0; f < frames; f++) motion.step(slots, 1 / 60, f / 60, lean, reach);
    };
    buildNumber(buf, 90, 0, 10, 1);
    slots.match(buf, true);
    step(30);
    let recedingBefore = 0;
    for (let s = 0; s < SLOTS; s++) if (slots.state[s] === LIVE && slots.recede[s] > 0) recedingBefore++;
    expect(recedingBefore).toBeGreaterThan(0);
    buildNumber(buf, 100, 0, 10, 1);
    slots.match(buf, true);
    let fusedRec = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (slots.state[s] === DYING && slots.recede[s] > 0) {
        expect(slots.fusing[s]).toBe(1);
        expect(slots.into[s]).toBeGreaterThanOrEqual(0);
        fusedRec++;
      }
    }
    expect(fusedRec).toBe(recedingBefore);
    buildNumber(buf, 190, 0, 10, 1);
    slots.match(buf, true);
    step(30);
    buildNumber(buf, 210, 0, 10, 1);
    slots.match(buf, true);
    let remainderFused = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (slots.state[s] === DYING && slots.recede[s] > 0 && slots.parent[s] >= 0 && slots.state[slots.parent[s]] === LIVE) {
        expect(slots.fusing[s]).toBe(1);
        expect(slots.into[s]).toBeGreaterThanOrEqual(0);
        remainderFused++;
      }
    }
    expect(remainderFused).toBeGreaterThan(0);
  });

  it("keeps a run that both folds and gains copies as a fuse target for carried heads", () => {
    const FOLDED_GROWN: Node[] = [
      [0, 11, 0, -100],
      [1, 21, 0, -200, 3],
      [2, 31, -30, -290],
      [2, 32, 30, -290],
    ];
    const { buf, slots, slot } = setup(SPLIT);
    fill(buf, FOLDED_GROWN);
    slots.match(buf, true);
    expect(slots.into[slot(22, DYING)]).toBe(slot(21));
    expect(slots.fusing[slot(50, DYING)]).toBe(1);
    expect(slots.into[slot(50, DYING)]).toBeGreaterThanOrEqual(0);
  });

  it("walks a deep new candidate up to the dying node's depth cap instead of aiming at a deep leaf", () => {
    const BEFORE: Node[] = [
      [0, 10, -80, -100],
      [1, 11, -80, -200],
      [2, 12, -80, -300],
      [3, 13, -80, -400],
      [0, 20, 80, -100],
      [5, 21, 80, -190],
    ];
    const AFTER: Node[] = [
      [0, 10, -80, -100],
      [1, 11, -80, -200],
      [2, 12, -80, -300],
      [3, 13, -80, -400],
      [4, 14, -80, -500],
    ];
    const { buf, slots, step, slot } = setup(BEFORE);
    fill(buf, AFTER);
    slots.match(buf, true);
    const dyingKnot = slot(20, DYING);
    expect(slots.into[dyingKnot]).toBe(slot(10));
    expect(slots.depth[slots.into[dyingKnot]]).toBeLessThanOrEqual(slots.depth[dyingKnot]);
    let maxLen = 0;
    step(40, () => {
      if (slots.state[dyingKnot] === DYING) maxLen = Math.max(maxLen, slots.len[dyingKnot]);
    });
    expect(maxLen).toBeLessThan(200);
  });

  it("does not teleport a merging child when its partner hops mid-merge", () => {
    const START: Node[] = [
      [0, 10, -80, -100],
      [1, 11, -110, -200],
      [1, 12, -50, -200, 1, 1],
      [0, 20, 80, -100, 1, 1],
      [4, 21, 50, -200],
      [4, 22, 110, -200],
    ];
    const MERGE_OUTER: Node[] = [
      [0, 10, -40, -100, 2],
      [1, 11, -70, -200],
      [1, 12, -10, -200, 1, 2],
    ];
    const MERGE_INNER: Node[] = [
      [0, 10, -40, -100, 2],
      [1, 11, -40, -200, 2],
    ];
    const { buf, slots, step, slot } = setup(START);
    fill(buf, MERGE_OUTER);
    slots.match(buf, true);
    step(12);
    const child = slot(22, DYING);
    expect(slots.into[child]).toBe(slot(12));
    let px = slots.x[child];
    let py = slots.y[child];
    fill(buf, MERGE_INNER);
    slots.match(buf, true);
    let maxJump = 0;
    step(60, () => {
      if (slots.state[child] !== DYING) return;
      maxJump = Math.max(maxJump, Math.hypot(slots.x[child] - px, slots.y[child] - py));
      px = slots.x[child];
      py = slots.y[child];
    });
    expect(maxJump).toBeLessThan(15);
    expect(slots.state[child]).toBe(FREE);
  });

  it("merges dying child heads upward into target heads instead of retracting them into knots", () => {
    const BEFORE: Node[] = [
      [0, 10, -80, -100],
      [1, 11, -110, -190],
      [1, 12, -50, -190],
      [0, 20, 80, -100],
      [4, 21, 50, -190],
      [4, 22, 110, -190],
    ];
    const AFTER: Node[] = [
      [0, 30, 0, -100],
      [1, 31, -40, -190],
      [1, 32, 0, -190],
      [1, 33, 40, -190],
    ];
    const { buf, slots, step, slot } = setup(BEFORE);
    fill(buf, AFTER);
    slots.match(buf, true);
    const dyingHeads = [11, 12, 21, 22].map((k) => slot(k, DYING));
    const targetHeads = new Set([31, 32, 33].map((k) => slot(k)));
    for (const h of dyingHeads) expect(targetHeads.has(slots.into[h])).toBe(true);
    let minLen = Infinity;
    step(25, () => {
      for (const h of dyingHeads) if (slots.state[h] === DYING) minLen = Math.min(minLen, slots.len[h]);
    });
    expect(minLen).toBeGreaterThan(45);
  });

  it("keeps front copies at normal size regardless of copy count on a spread hydra", () => {
    const one = Object.assign(new TreeBuf(), { spread: true });
    const many = Object.assign(new TreeBuf(), { spread: true });
    buildNumber(one, 10, 0, 10);
    buildNumber(many, 90, 0, 10, 1);
    const frontHead = (b: TreeBuf) => {
      for (let i = 1; i < b.count; i++) if (b.mirror[i] < 0 && b.kids[i] === 0) return [b.radius[i], b.thick[i]];
      return [0, 0];
    };
    const [r1, t1] = frontHead(one);
    const [rMany, tMany] = frontHead(many);
    expect(rMany).toBeCloseTo(r1, 4);
    expect(tMany).toBeCloseTo(t1, 4);
  });

  it("holds vacated right-side root space across quick carries so left branches do not seesaw", () => {
    const buf = Object.assign(new TreeBuf(), { spread: true });
    const slots = new Slots();
    const motion = new Motion();
    const lean = new Float64Array(SLOTS);
    const reach = new Float32Array(SLOTS);
    let time = 0;
    const step = (frames: number) => {
      for (let f = 0; f < frames; f++, time += 1 / 60) motion.step(slots, 1 / 60, time, lean, reach);
    };
    buildNumber(buf, 370, 0, 10, 1);
    slots.match(buf, true);
    step(90);
    const rightmost = (() => {
      let pick = -1;
      for (let i = 1; i < buf.count; i++) {
        if (buf.parent[i] === 0 && buf.mirror[i] < 0 && buf.kids[i] === 2) {
          const s = slots.slotOf[i];
          if (pick < 0 || slots.restSeg[s] > slots.restSeg[pick]) pick = s;
        }
      }
      return pick;
    })();
    expect(rightmost).toBeGreaterThanOrEqual(0);
    buildNumber(buf, 400, 0, 10, 1);
    slots.match(buf, true);
    expect(slots.rightReserve).toBeGreaterThan(0.2);
    let peakRight = slots.bend[rightmost];
    step(12);
    peakRight = Math.max(peakRight, slots.bend[rightmost]);
    buildNumber(buf, 430, 0, 10, 1);
    slots.match(buf, true);
    step(60);
    expect(peakRight - slots.bend[rightmost]).toBeLessThan(0.15);
    buildNumber(buf, 400, 0, 10, 1);
    slots.match(buf, true);
    step(180);
    expect(slots.rightReserve).toBe(0);
  });
});
