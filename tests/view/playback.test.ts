import { describe, expect, it } from "vitest";
import { VIEW } from "../../src/config";
import { BLOWS, FINISH, HOLD, Playback } from "../../src/view/playback";

describe("duel playback", () => {
  it("lands each blow once, past half of its beat", () => {
    const play = new Playback();
    play.start(false);
    play.pace(1000);
    play.advance(0.5);
    expect(play.strikes()).toBe(false);
    play.advance(0.1);
    expect(play.strikes()).toBe(true);
    expect(play.strikes()).toBe(false);
    expect(play.blowOver()).toBe(false);
    play.advance(0.4);
    expect(play.blowOver()).toBe(true);
    expect(play.clock).toBe(0);
  });

  it("holds the blows while stalled, notes a hurry, and stops at duelMaxMs", () => {
    const play = new Playback();
    play.start(false);
    play.stalled = true;
    play.advance(2);
    expect(play.strikes()).toBe(false);
    play.stalled = false;
    play.advance((VIEW.duelCutMs * 0.6) / 1000);
    expect(play.strikes()).toBe(true);
    expect(play.hurried).toBe(false);
    play.hurry();
    expect(play.hurried).toBe(true);
    expect(play.spent).toBe(false);
    play.advance(VIEW.duelMaxMs / 1000);
    expect(play.spent).toBe(true);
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
