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
    play.start(false);
    play.advance((VIEW.duelStepMs * 0.5) / 1000);
    expect(play.strikes()).toBe(false);
    play.advance((VIEW.duelStepMs * 0.1) / 1000);
    expect(play.strikes()).toBe(true);
    expect(play.strikes()).toBe(false);
  });

  it("speeds blows up down to the minimum gap and eases back when winding down", () => {
    const play = new Playback();
    play.start(false);
    const first = blowLength(play);
    const second = blowLength(play);
    expect(second).toBeLessThan(first);
    for (let i = 0; i < 60; i++) blowLength(play);
    const fast = blowLength(play);
    expect(fast).toBeLessThanOrEqual(VIEW.duelMinMs + 1);
    while (!play.blowOver(true)) play.advance(0.001);
    expect(play.beatMs).toBeGreaterThan(fast);
    for (let i = 0; i < 12; i++) while (!play.blowOver(true)) play.advance(0.001);
    expect(play.beatMs).toBeCloseTo(VIEW.duelStepMs, 5);
  });

  it("keeps striking past the time that offers an early end", () => {
    const play = new Playback();
    play.start(false);
    play.advance(VIEW.duelEndMs / 1000 - 0.01);
    expect(play.long).toBe(false);
    play.advance(0.02);
    expect(play.long).toBe(true);
    expect(play.phase).toBe(BLOWS);
    play.advance(1);
    expect(play.strikes()).toBe(true);
  });

  it("turns brisk on a second hurry, calms after the crazy phase, and is spent at the time limit", () => {
    const play = new Playback();
    play.start(false);
    play.hurry();
    expect(play.brisk).toBe(false);
    play.hurry();
    expect(play.brisk).toBe(true);
    play.start(false);
    play.advance(VIEW.duelCrazyMs / 1000 - 0.01);
    expect(play.calm).toBe(false);
    play.advance(0.02);
    expect(play.calm).toBe(true);
    play.start(false);
    play.advance(VIEW.duelMaxMs / 1000 - 0.01);
    expect([play.brisk, play.spent]).toEqual([false, false]);
    play.advance(0.02);
    expect(play.spent).toBe(true);
  });

  it("opens with single blows unless hurried, and holds the blows while stalled", () => {
    const play = new Playback();
    play.start(false);
    for (let i = 0; i < VIEW.duelLiteralBeats; i++) {
      expect(play.literal).toBe(true);
      blowLength(play);
    }
    expect(play.literal).toBe(false);
    play.start(false);
    play.hurry();
    expect(play.literal).toBe(false);
    play.start(false);
    play.stalled = true;
    play.advance(1);
    expect(play.strikes()).toBe(false);
    play.stalled = false;
    play.advance((VIEW.duelStepMs * 0.6) / 1000);
    expect(play.strikes()).toBe(true);
  });

  it("skips the finish for a killed hydra and holds the result", () => {
    const play = new Playback();
    play.start(false);
    play.finish(true);
    expect(play.phase).toBe(FINISH);
    expect(play.clock).toBe(VIEW.duelFinishMs);
    play.hold();
    expect(play.phase).toBe(HOLD);
    expect(play.held).toBe(false);
    play.endHold();
    expect(play.held).toBe(true);
    play.start(true);
    expect(play.phase).toBe(FINISH);
    play.start(false);
    expect(play.phase).toBe(BLOWS);
  });
});
