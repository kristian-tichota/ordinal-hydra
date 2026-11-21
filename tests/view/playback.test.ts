import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { BLOWS, FINISH, HOLD, Playback } from "../../src/view/playback";

function blowLength(play: Playback): number {
  let ms = 0;
  while (!play.blowOver()) {
    play.advance(0.001);
    ms++;
  }
  return ms;
}

describe("duel playback", () => {
  it("lands each blow once, past half of its gap", () => {
    const play = new Playback();
    play.start(20000, false);
    play.advance((VIEW.duelStepMs * 0.5) / 1000);
    expect(play.strikes()).toBe(false);
    play.advance((VIEW.duelStepMs * 0.1) / 1000);
    expect(play.strikes()).toBe(true);
    expect(play.strikes()).toBe(false);
    expect(play.winding).toBe(false);
  });

  it("speeds blows up down to the minimum gap", () => {
    const play = new Playback();
    play.start(1e9, false);
    const first = blowLength(play);
    const second = blowLength(play);
    expect(second).toBeLessThan(first);
    for (let i = 0; i < 60; i++) blowLength(play);
    expect(blowLength(play)).toBeLessThanOrEqual(VIEW.duelMinMs + 1);
  });

  it("hurries by capping the budget and raising the batch", () => {
    const play = new Playback();
    play.start(1e9, false);
    play.advance(1);
    play.hurry();
    expect(play.batch).toBeGreaterThanOrEqual(4);
    play.advance(VIEW.duelHurryMs / 1000);
    expect(play.outOfTime).toBe(true);
  });

  it("skips the finish for a killed hydra and holds the result", () => {
    const play = new Playback();
    play.start(1000, false);
    play.finish(true);
    expect(play.phase).toBe(FINISH);
    expect(play.clock).toBe(VIEW.duelFinishMs);
    play.hold();
    expect(play.phase).toBe(HOLD);
    expect(play.held).toBe(false);
    play.endHold();
    expect(play.held).toBe(true);
    play.start(1000, true);
    expect(play.phase).toBe(FINISH);
    play.start(1000, false);
    expect(play.phase).toBe(BLOWS);
  });
});
