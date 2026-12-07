import { describe, expect, it } from "vitest";
import { ANGRY, Moods, SCARED } from "../../src/view/mood";
import { Slots } from "../../src/view/slots";
import { TreeBuf, buildNumber } from "../../src/view/tree";

const DT = 1 / 60;

function rest(): { slots: Slots; moods: Moods; head: number } {
  const buf = new TreeBuf();
  buildNumber(buf, 1234, 0, 10);
  const slots = new Slots();
  slots.match(buf);
  let head = -1;
  for (let i = 1; i < buf.count; i++) {
    const s = slots.slotOf[i];
    const p = slots.parent[s];
    slots.x[s] = slots.restX[s];
    slots.y[s] = slots.restY[s];
    slots.radius[s] = slots.restRadius[s];
    slots.turn[s] = slots.restSeg[s];
    slots.tangentX[s] = Math.sin(slots.restSeg[s]);
    slots.tangentY[s] = -Math.cos(slots.restSeg[s]);
    if (slots.leaf[s] && slots.parent[p] < 0 && head < 0) head = s;
  }
  const moods = new Moods();
  moods.dress(slots);
  return { slots, moods, head };
}

describe("head moods", () => {
  it("turns continuously while the pointer passes behind a head", () => {
    const { slots, moods, head } = rest();
    const bx = slots.x[head] - slots.tangentX[head] * 25;
    const by = slots.y[head] - slots.tangentY[head] * 25;
    const nx = -slots.tangentY[head];
    const ny = slots.tangentX[head];
    let last = NaN;
    let jump = 0;
    for (let i = 0; i <= 180; i++) {
      const u = i / 180 - 0.5;
      moods.step(slots, DT, 5 + i * DT, 0, 0, 1, bx + nx * u * 120, by + ny * u * 120);
      if (!Number.isNaN(last)) jump = Math.max(jump, Math.abs(moods.face[head] - last));
      last = moods.face[head];
    }
    expect(jump).toBeLessThan(0.03);
  });

  it("meets a threat with anger when bold and fear when timid", () => {
    for (const [bold, feel] of [[1, ANGRY], [0, SCARED]] as const) {
      const { slots, moods, head } = rest();
      moods.bold[head] = bold;
      for (let i = 0; i < 90; i++) {
        moods.threaten(slots.x[head], slots.y[head] - 40, head);
        moods.step(slots, DT, 5 + i * DT, 0, 0, 1, 1e4, 1e4);
      }
      expect(moods.feel[head]).toBe(feel);
    }
  });

  it("caps repeated poke velocity and keeps droop continuous across angle zero", () => {
    const { slots, moods, head } = rest();
    for (let i = 0; i < 20; i++) moods.prod(slots, slots.x[head], slots.y[head]);
    let maxReach = 0;
    for (let i = 0; i < 60; i++) {
      moods.step(slots, DT, 5 + i * DT, 0, 0, 1, 1e4, 1e4);
      maxReach = Math.max(maxReach, moods.reach[head]);
    }
    expect(maxReach).toBeLessThan(0.35);

    slots.angle[head] = -0.001;
    moods.feel[head] = 7;
    moods.stepPose(slots, DT, 40, 0, 0, 1, 1e4, 1e4);
    const leftLean = moods.lean[head];
    slots.angle[head] = 0.001;
    moods.stepPose(slots, DT, 40 + DT, 0, 0, 1, 1e4, 1e4);
    expect(Math.abs(moods.lean[head] - leftLean)).toBeLessThan(0.05);
  });

  it("slows idle sway under Challenge time dilation and eases strain when ready", () => {
    const a = rest();
    const b = rest();
    a.moods.setStrain(true);
    b.moods.setStrain(true);
    b.moods.setChallengeMood(0, 0, 1, 0.04);
    for (let i = 0; i < 90; i++) {
      a.moods.step(a.slots, DT, 1 + i * DT, 0, 0, 1, 1e4, 1e4);
      b.moods.step(b.slots, DT, 1 + i * DT, 0, 0, 1, 1e4, 1e4);
    }
    expect(Math.abs(b.moods.bob[b.head])).toBeLessThanOrEqual(Math.abs(a.moods.bob[a.head]) + 1e-4);
    expect(b.moods.feel[b.head]).not.toBe(ANGRY);
  });

  it("glances curiously toward an active far-left neighbor and stops once disabled", () => {
    const { slots, moods, head } = rest();
    slots.x[head] = 0;
    slots.y[head] = -40;
    slots.turn[head] = 0;
    slots.angle[head] = 0;
    slots.tangentX[head] = 0;
    slots.tangentY[head] = -1;
    moods.setNeighbor(-700, 0, true);
    moods.glanceNeighbor(slots, 32);
    for (let i = 0; i < 45; i++) moods.step(slots, DT, 1 + i * DT, 0, 0, 1, 1e4, 1e4);
    expect(moods.eyeX[head]).toBeLessThan(-0.4);

    moods.setNeighbor(0, 0, false);
    for (let i = 0; i < 45; i++) moods.step(slots, DT, 2 + i * DT, 0, 0, 1, 1e4, 1e4);
    expect(Math.abs(moods.eyeX[head])).toBeLessThan(0.25);

    moods.setNeighbor(-700, 0, true);
    let sawIdleLeft = false;
    for (let i = 0; i < 420; i++) {
      moods.step(slots, DT, 3 + i * DT, 0, 0, 1, 1e4, 1e4);
      for (let n = 0; n < slots.orderCount; n++) {
        const s = slots.order[n];
        if (slots.leaf[s] && slots.parent[s] >= 0 && moods.eyeX[s] < -0.55) sawIdleLeft = true;
      }
    }
    expect(sawIdleLeft).toBe(true);
  });
});
