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
});
